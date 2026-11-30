import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { updateProductSchema } from '@/lib/validations';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { assertPlanFeature, assertStoreQuota } from '@/lib/plans';
import { serializePrismaData, toNumber } from '@/lib/number';
import { isFractionalUnit, parseMyanmarDateBoundary } from '@/lib/utils';
import { logAudit } from '@/services/auditService';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const user = await requirePermission('products', 'view');

    const { id } = await params;
    const product = await prisma.product.findFirst({
      where: { id, storeId: user.storeId },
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

    if (!product) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404 }
      );
    }

    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const serialized = serializePrismaData(product);
    if (!canViewCost) {
      return NextResponse.json({ ...serialized, costPrice: 0 });
    }

    return NextResponse.json(serialized);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch product');
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('products', 'edit');

    const { id } = await params;
    const body = await request.json();
    const parsed = updateProductSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await prisma.product.findFirst({
      where: { id, storeId: user.storeId },
      select: {
        id: true,
        name: true,
        barcode: true,
        unit: true,
        stockQuantity: true,
        lowStockThreshold: true,
        isActive: true,
        costPrice: true,
        sellingPrice: true,
      },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    if (
      parsed.data.isActive === false &&
      existing.isActive === true &&
      !user.store.isOwner &&
      !user.store.permissions.modules.products.delete
    ) {
      return NextResponse.json(
        { error: 'Insufficient permissions to deactivate products' },
        { status: 403 }
      );
    }

    const effectiveUnit = parsed.data.unit ?? existing.unit;
    if (!isFractionalUnit(effectiveUnit)) {
      const currentStock = toNumber(existing.stockQuantity);
      if (!Number.isInteger(currentStock)) {
        return NextResponse.json(
          {
            error: `Cannot change unit to '${effectiveUnit}' while current stock (${currentStock}) is fractional. Adjust stock to a whole number first.`,
          },
          { status: 400 }
        );
      }
      const effectiveThreshold =
        parsed.data.lowStockThreshold !== undefined
          ? parsed.data.lowStockThreshold
          : toNumber(existing.lowStockThreshold);
      if (!Number.isInteger(effectiveThreshold)) {
        return NextResponse.json(
          { error: `Fractional low-stock threshold (${effectiveThreshold}) is not allowed for unit '${effectiveUnit}'` },
          { status: 400 }
        );
      }
      if (parsed.data.productUnits === undefined && effectiveUnit !== existing.unit) {
        const dbUnits = await prisma.productUnit.findMany({
          where: { storeId: user.storeId, productId: id },
          select: { unitName: true, conversionFactor: true },
        });
        const badDbUnit = dbUnits.find((u) => !Number.isInteger(toNumber(u.conversionFactor)));
        if (badDbUnit) {
          return NextResponse.json(
            {
              error: `Cannot change unit to '${effectiveUnit}' while packaging unit '${badDbUnit.unitName}' has a fractional conversion factor (${toNumber(badDbUnit.conversionFactor)}). Update packaging units first.`,
            },
            { status: 400 }
          );
        }
      }
    }

    if (parsed.data.sku) {
      const existingSku = await prisma.product.findFirst({
        where: {
          storeId: user.storeId,
          sku: { equals: parsed.data.sku, mode: 'insensitive' },
          id: { not: id },
        },
      });

      if (existingSku) {
        return NextResponse.json(
          { error: 'A product with this SKU already exists' },
          { status: 409 }
        );
      }
    }

    const normalizedBarcode =
      parsed.data.barcode !== undefined ? parsed.data.barcode?.trim() || null : undefined;
    const effectiveMainBarcode =
      normalizedBarcode !== undefined ? normalizedBarcode : existing.barcode;

    const cleanUnits =
      parsed.data.productUnits !== undefined
        ? parsed.data.productUnits
            .filter((u) => u.unitName.trim().length > 0 && u.conversionFactor > 0)
            .map((u) => ({
              id: u.id,
              unitName: u.unitName.trim(),
              nameMm: u.nameMm?.trim() || null,
              conversionFactor: u.conversionFactor,
              sellingPrice: u.sellingPrice,
              barcode: u.barcode?.trim() || null,
            }))
        : undefined;

    if (cleanUnits !== undefined && cleanUnits.length > 0 && !user.store.planFeatures.multiUnitPackaging) {
      const existingUnits = await prisma.productUnit.findMany({
        where: { storeId: user.storeId, productId: id },
        select: { unitName: true, nameMm: true, conversionFactor: true, sellingPrice: true, barcode: true },
        orderBy: { conversionFactor: 'asc' },
      });
      const existingSig = JSON.stringify(
        existingUnits.map((u) => ({
          unitName: u.unitName,
          nameMm: u.nameMm ?? null,
          conversionFactor: toNumber(u.conversionFactor),
          sellingPrice: toNumber(u.sellingPrice),
          barcode: u.barcode ?? null,
        }))
      );
      const incomingSig = JSON.stringify(
        [...cleanUnits]
          .sort((a, b) => a.conversionFactor - b.conversionFactor)
          .map((u) => ({
            unitName: u.unitName,
            nameMm: u.nameMm ?? null,
            conversionFactor: u.conversionFactor,
            sellingPrice: u.sellingPrice,
            barcode: u.barcode ?? null,
          }))
      );
      if (existingSig !== incomingSig) {
        assertPlanFeature(user.store.planFeatures, 'multiUnitPackaging');
      }
    }

    if (cleanUnits && !isFractionalUnit(effectiveUnit)) {
      const fractionalUnit = cleanUnits.find((u) => !Number.isInteger(u.conversionFactor));
      if (fractionalUnit) {
        return NextResponse.json(
          {
            error: `Fractional conversion factor (${fractionalUnit.conversionFactor}) on unit '${fractionalUnit.unitName}' is not allowed for non-fractional base unit '${effectiveUnit}'`,
          },
          { status: 400 }
        );
      }
    }

    const payloadBarcodes = new Map<string, string>();
    if (effectiveMainBarcode) payloadBarcodes.set(effectiveMainBarcode.toLowerCase(), effectiveMainBarcode);
    if (cleanUnits) {
      const unitNamesSeen = new Set<string>();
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
    }

    if (payloadBarcodes.size > 0) {
      const barcodeList = Array.from(payloadBarcodes.values());
      const ciBarcodeFilter = barcodeList.map((bc) => ({
        barcode: { equals: bc, mode: 'insensitive' as const },
      }));
      const [dupProd, dupUnit, dupOwnUnit] = await Promise.all([
        prisma.product.findFirst({
          where: { storeId: user.storeId, OR: ciBarcodeFilter, id: { not: id } },
          select: { barcode: true },
        }),
        prisma.productUnit.findFirst({
          where: { storeId: user.storeId, OR: ciBarcodeFilter, productId: { not: id } },
          select: { barcode: true },
        }),
        cleanUnits === undefined && effectiveMainBarcode
          ? prisma.productUnit.findFirst({
              where: {
                storeId: user.storeId,
                productId: id,
                barcode: { equals: effectiveMainBarcode, mode: 'insensitive' },
              },
              select: { barcode: true },
            })
          : Promise.resolve(null),
      ]);
      if (dupOwnUnit) {
        return NextResponse.json(
          {
            error: `Duplicate barcode '${dupOwnUnit.barcode}' within product and packaging units`,
          },
          { status: 409 }
        );
      }
      if (dupProd || dupUnit) {
        return NextResponse.json(
          {
            error: `Barcode '${dupProd?.barcode || dupUnit?.barcode}' is already in use by another product or packaging unit`,
          },
          { status: 409 }
        );
      }
    }

    if (parsed.data.categoryId) {
      const category = await prisma.category.findFirst({
        where: { id: parsed.data.categoryId, storeId: user.storeId },
      });

      if (!category) {
        return NextResponse.json(
          { error: 'Selected category does not exist' },
          { status: 400 }
        );
      }
    }

    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const { productUnits: _ignoredUnits, ...restData } = parsed.data;
    const updateData: Record<string, unknown> = { ...restData };
    if (!canViewCost) {
      delete updateData.costPrice;
    }
    if (normalizedBarcode !== undefined) {
      updateData.barcode = normalizedBarcode;
    }
    if (parsed.data.expiryDate !== undefined) {
      updateData.expiryDate = parsed.data.expiryDate
        ? (parseMyanmarDateBoundary(parsed.data.expiryDate, true) ?? new Date(parsed.data.expiryDate))
        : null;
    }

    const product = await prisma.$transaction(async (tx) => {
      if (existing.isActive === false && parsed.data.isActive === true) {
        await assertStoreQuota({
          storeId: user.storeId,
          planQuotas: user.store.planQuotas,
          quota: 'products',
          tx,
          lockStore: true,
        });
      }

      let prevUnitsPricingSig = '';
      if (cleanUnits !== undefined) {
        const existingUnits = await tx.productUnit.findMany({
          where: { storeId: user.storeId, productId: id },
          select: { id: true, unitName: true, conversionFactor: true, sellingPrice: true },
          orderBy: { conversionFactor: 'asc' },
        });
        prevUnitsPricingSig = JSON.stringify(
          existingUnits.map((u) => ({
            unitName: u.unitName,
            conversionFactor: toNumber(u.conversionFactor),
            sellingPrice: toNumber(u.sellingPrice),
          }))
        );
        const existingById = new Map(existingUnits.map((u) => [u.id, u]));
        const existingByName = new Map(existingUnits.map((u) => [u.unitName.toLowerCase(), u]));
        const keptIds = new Set<string>();

        const pass1 = cleanUnits.map((u) => {
          const byId = u.id ? (existingById.get(u.id) ?? null) : null;
          if (byId) keptIds.add(byId.id);
          return { ...u, existingId: byId?.id ?? null };
        });
        const incomingResolved = pass1.map((u) => {
          if (u.existingId) return u;
          const byName = existingByName.get(u.unitName.toLowerCase()) ?? null;
          if (byName && !keptIds.has(byName.id)) {
            keptIds.add(byName.id);
            return { ...u, existingId: byName.id };
          }
          return u;
        });

        const idsToDelete = existingUnits.map((u) => u.id).filter((uid) => !keptIds.has(uid));
        if (idsToDelete.length > 0) {
          await tx.productUnit.deleteMany({
            where: { storeId: user.storeId, id: { in: idsToDelete } },
          });
        }

        if (keptIds.size > 0) {
          await tx.productUnit.updateMany({
            where: { storeId: user.storeId, id: { in: Array.from(keptIds) } },
            data: { barcode: null },
          });
          for (const u of incomingResolved) {
            if (!u.existingId) continue;
            const prev = existingById.get(u.existingId);
            if (prev && prev.unitName !== u.unitName) {
              await tx.productUnit.update({
                where: { id: u.existingId },
                data: { unitName: `__tmp_${u.existingId}` },
              });
            }
          }
        }

        for (const u of incomingResolved) {
          if (u.existingId) {
            await tx.productUnit.update({
              where: { id: u.existingId },
              data: {
                unitName: u.unitName,
                nameMm: u.nameMm,
                conversionFactor: u.conversionFactor,
                sellingPrice: u.sellingPrice,
                barcode: u.barcode,
              },
            });
          } else {
            await tx.productUnit.create({
              data: {
                storeId: user.storeId,
                productId: id,
                unitName: u.unitName,
                nameMm: u.nameMm,
                conversionFactor: u.conversionFactor,
                sellingPrice: u.sellingPrice,
                barcode: u.barcode,
              },
            });
          }
        }
      }

      const updated = await tx.product.update({
        where: { id: existing.id },
        data: updateData,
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

      const oldCost = toNumber(existing.costPrice);
      const oldSell = toNumber(existing.sellingPrice);
      const newCost = toNumber(updated.costPrice);
      const newSell = toNumber(updated.sellingPrice);
      const nextUnitsPricingSig =
        cleanUnits !== undefined
          ? JSON.stringify(
              updated.productUnits.map((u) => ({
                unitName: u.unitName,
                conversionFactor: toNumber(u.conversionFactor),
                sellingPrice: toNumber(u.sellingPrice),
              }))
            )
          : prevUnitsPricingSig;
      const unitsPricingChanged =
        cleanUnits !== undefined && prevUnitsPricingSig !== nextUnitsPricingSig;

      if (oldCost !== newCost || oldSell !== newSell || unitsPricingChanged) {
        await logAudit(
          {
            storeId: user.storeId,
            userId: user.id,
            action: 'PRODUCT_PRICE_CHANGE',
            entityType: 'PRODUCT',
            entityId: id,
            summary: `Updated pricing for ${updated.name} (Cost: ${oldCost} -> ${newCost} K, Selling: ${oldSell} -> ${newSell} K${unitsPricingChanged ? ', Packaging units updated' : ''})`,
            metadata: {
              productName: updated.name,
              oldCost,
              newCost,
              oldSell,
              newSell,
              ...(unitsPricingChanged ? { unitsUpdated: true } : {}),
            },
          },
          tx
        );
      }

      return updated;
    });

    const serialized = serializePrismaData(product);
    if (!canViewCost) {
      return NextResponse.json({ ...serialized, costPrice: 0 });
    }

    return NextResponse.json(serialized);
  } catch (error) {
    return handleApiError(error, 'Failed to update product');
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('products', 'delete');

    const { id } = await params;

    const existing = await prisma.product.findFirst({
      where: { id, storeId: user.storeId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const product = await prisma.product.update({
      where: { id: existing.id },
      data: { isActive: false },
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

    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const serialized = serializePrismaData(product);
    return NextResponse.json({
      message: 'Product deactivated successfully',
      product: canViewCost ? serialized : { ...serialized, costPrice: 0 },
    });
  } catch (error) {
    return handleApiError(error, 'Failed to delete product');
  }
}
