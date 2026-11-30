import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { createProductSchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { assertPlanFeature, assertStoreQuota } from '@/lib/plans';
import { serializePrismaData } from '@/lib/number';
import { isFractionalUnit, parseMyanmarDateBoundary } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('products', 'view');

    const searchParams = request.nextUrl.searchParams;
    const search = searchParams.get('search') || '';
    const categoryId = searchParams.get('categoryId') || '';
    const includeInactive = searchParams.get('includeInactive') === 'true';

    const where: Record<string, unknown> = {
      storeId: user.storeId,
    };

    if (!includeInactive) {
      where.isActive = true;
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { nameMm: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: {
          select: {
            id: true,
            name: true,
            nameMm: true,
          },
        },
        productUnits: {
          orderBy: { conversionFactor: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const serialized = serializePrismaData(products);
    if (!canViewCost) {
      return NextResponse.json(
        serialized.map((p) => ({
          ...p,
          costPrice: 0,
        }))
      );
    }

    return NextResponse.json(serialized);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch products');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('products', 'edit');

    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existingSku = await prisma.product.findFirst({
      where: {
        storeId: user.storeId,
        sku: { equals: parsed.data.sku, mode: 'insensitive' },
      },
    });

    if (existingSku) {
      return NextResponse.json(
        { error: 'A product with this SKU already exists' },
        { status: 409 }
      );
    }

    const normalizedBarcode = parsed.data.barcode?.trim() || null;

    if (!isFractionalUnit(parsed.data.unit)) {
      if (!Number.isInteger(parsed.data.stockQuantity)) {
        return NextResponse.json(
          { error: `Fractional stock quantity is not allowed for unit '${parsed.data.unit}'` },
          { status: 400 }
        );
      }
      if (!Number.isInteger(parsed.data.lowStockThreshold)) {
        return NextResponse.json(
          { error: `Fractional low-stock threshold is not allowed for unit '${parsed.data.unit}'` },
          { status: 400 }
        );
      }
    }

    const cleanUnits = (parsed.data.productUnits ?? [])
      .filter((u) => u.unitName.trim().length > 0 && u.conversionFactor > 0)
      .map((u) => ({
        storeId: user.storeId,
        unitName: u.unitName.trim(),
        nameMm: u.nameMm?.trim() || null,
        conversionFactor: u.conversionFactor,
        sellingPrice: u.sellingPrice,
        barcode: u.barcode?.trim() || null,
      }));

    if (cleanUnits.length > 0) {
      assertPlanFeature(user.store.planFeatures, 'multiUnitPackaging');
    }

    if (!isFractionalUnit(parsed.data.unit)) {
      const fractionalUnit = cleanUnits.find((u) => !Number.isInteger(u.conversionFactor));
      if (fractionalUnit) {
        return NextResponse.json(
          {
            error: `Fractional conversion factor (${fractionalUnit.conversionFactor}) on unit '${fractionalUnit.unitName}' is not allowed for non-fractional base unit '${parsed.data.unit}'`,
          },
          { status: 400 }
        );
      }
    }

    const unitNamesSeen = new Set<string>();
    const payloadBarcodes = new Map<string, string>();
    if (normalizedBarcode) payloadBarcodes.set(normalizedBarcode.toLowerCase(), normalizedBarcode);
    for (const u of cleanUnits) {
      const lowerName = u.unitName.toLowerCase();
      if (unitNamesSeen.has(lowerName)) {
        return NextResponse.json(
          { error: `Duplicate packaging unit name: '${u.unitName}'` },
          { status: 409 }
        );
      }
      unitNamesSeen.add(lowerName);
      if (u.barcode) {
        const lowerBc = u.barcode.toLowerCase();
        if (payloadBarcodes.has(lowerBc)) {
          return NextResponse.json(
            { error: `Duplicate barcode '${u.barcode}' within product and packaging units` },
            { status: 409 }
          );
        }
        payloadBarcodes.set(lowerBc, u.barcode);
      }
    }

    if (payloadBarcodes.size > 0) {
      const barcodeList = Array.from(payloadBarcodes.values());
      const ciBarcodeFilter = barcodeList.map((bc) => ({
        barcode: { equals: bc, mode: 'insensitive' as const },
      }));
      const [dupProd, dupUnit] = await Promise.all([
        prisma.product.findFirst({
          where: { storeId: user.storeId, OR: ciBarcodeFilter },
          select: { barcode: true },
        }),
        prisma.productUnit.findFirst({
          where: { storeId: user.storeId, OR: ciBarcodeFilter },
          select: { barcode: true },
        }),
      ]);
      if (dupProd || dupUnit) {
        return NextResponse.json(
          { error: `Barcode '${dupProd?.barcode || dupUnit?.barcode}' is already in use by another product or packaging unit` },
          { status: 409 }
        );
      }
    }

    const category = await prisma.category.findFirst({
      where: { id: parsed.data.categoryId, storeId: user.storeId },
    });

    if (!category) {
      return NextResponse.json(
        { error: 'Selected category does not exist' },
        { status: 400 }
      );
    }

    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const effectiveCostPrice = canViewCost ? parsed.data.costPrice : 0;

    const parsedExpiry = parsed.data.expiryDate
      ? (parseMyanmarDateBoundary(parsed.data.expiryDate, true) ?? new Date(parsed.data.expiryDate))
      : null;

    const product = await prisma.$transaction(async (tx) => {
      if (parsed.data.isActive !== false) {
        await assertStoreQuota({
          storeId: user.storeId,
          planQuotas: user.store.planQuotas,
          quota: 'products',
          tx,
          lockStore: true,
        });
      }

      const created = await tx.product.create({
        data: {
          storeId: user.storeId,
          name: parsed.data.name,
          nameMm: parsed.data.nameMm ?? null,
          sku: parsed.data.sku,
          barcode: normalizedBarcode,
          categoryId: parsed.data.categoryId,
          costPrice: effectiveCostPrice,
          sellingPrice: parsed.data.sellingPrice,
          stockQuantity: parsed.data.stockQuantity,
          lowStockThreshold: parsed.data.lowStockThreshold,
          unit: parsed.data.unit,
          imageUrl: parsed.data.imageUrl ?? null,
          batchNumber: parsed.data.batchNumber ?? null,
          expiryDate: parsedExpiry,
          isActive: parsed.data.isActive ?? true,
          ...(cleanUnits.length > 0
            ? {
                productUnits: {
                  create: cleanUnits,
                },
              }
            : {}),
        },
        include: {
          category: {
            select: {
              id: true,
              name: true,
              nameMm: true,
            },
          },
          productUnits: {
            orderBy: { conversionFactor: 'asc' },
          },
        },
      });

      if (parsed.data.stockQuantity > 0) {
        await tx.stockMovement.create({
          data: {
            storeId: user.storeId,
            productId: created.id,
            userId: user.id,
            quantity: parsed.data.stockQuantity,
            type: 'IN',
            reason: 'Initial stock on product creation',
            previousStock: 0,
            newStock: parsed.data.stockQuantity,
          },
        });
      }

      return created;
    });

    const serialized = serializePrismaData(product);
    return NextResponse.json(
      canViewCost ? serialized : { ...serialized, costPrice: 0 },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to create product');
  }
}
