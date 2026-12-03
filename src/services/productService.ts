import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { assertPlanFeature, assertStoreQuota } from '@/lib/plans';
import { serializePrismaData, toNumber } from '@/lib/number';
import { isFractionalUnit, parseMyanmarDateBoundary } from '@/lib/utils';
import type { CreateProductInput, UpdateProductInput } from '@/lib/validations';
import { logAudit } from '@/services/auditService';

const productDetailInclude = {
  category: {
    select: {
      id: true,
      name: true,
      nameMm: true,
    },
  },
  productUnits: {
    orderBy: { conversionFactor: 'asc' as const },
  },
};

interface CleanProductUnit {
  id?: string;
  unitName: string;
  nameMm: string | null;
  conversionFactor: number;
  sellingPrice: number;
  barcode: string | null;
}

function redactCostIfNeeded<T extends { costPrice: number }>(
  item: T,
  canViewCost: boolean
): T {
  return canViewCost ? item : { ...item, costPrice: 0 };
}

function collectAndValidatePayloadBarcodes(
  mainBarcode: string | null,
  cleanUnits?: CleanProductUnit[]
): Map<string, string> {
  const payloadBarcodes = new Map<string, string>();
  if (mainBarcode) {
    payloadBarcodes.set(mainBarcode.toLowerCase(), mainBarcode);
  }
  if (!cleanUnits) return payloadBarcodes;

  const unitNamesSeen = new Set<string>();
  for (const u of cleanUnits) {
    const lowerName = u.unitName.toLowerCase();
    if (unitNamesSeen.has(lowerName)) {
      throw new ApiError(`Duplicate packaging unit name: '${u.unitName}'`, 409);
    }
    unitNamesSeen.add(lowerName);
    if (u.barcode) {
      const lowerBc = u.barcode.toLowerCase();
      if (payloadBarcodes.has(lowerBc)) {
        throw new ApiError(
          `Duplicate barcode '${u.barcode}' within product and packaging units`,
          409
        );
      }
      payloadBarcodes.set(lowerBc, u.barcode);
    }
  }
  return payloadBarcodes;
}

async function assertUniqueBarcodesInStore(
  storeId: string,
  payloadBarcodes: Map<string, string>,
  options?: { excludeProductId?: string; checkOwnUnitsForMainBarcode?: string | null }
): Promise<void> {
  if (payloadBarcodes.size === 0) return;

  const barcodeList = Array.from(payloadBarcodes.values());
  const ciBarcodeFilter = barcodeList.map((bc) => ({
    barcode: { equals: bc, mode: 'insensitive' as const },
  }));
  const excludeId = options?.excludeProductId;

  const [dupProd, dupUnit, dupOwnUnit] = await Promise.all([
    prisma.product.findFirst({
      where: {
        storeId,
        OR: ciBarcodeFilter,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { barcode: true },
    }),
    prisma.productUnit.findFirst({
      where: {
        storeId,
        OR: ciBarcodeFilter,
        ...(excludeId ? { productId: { not: excludeId } } : {}),
      },
      select: { barcode: true },
    }),
    excludeId && options?.checkOwnUnitsForMainBarcode
      ? prisma.productUnit.findFirst({
          where: {
            storeId,
            productId: excludeId,
            barcode: { equals: options.checkOwnUnitsForMainBarcode, mode: 'insensitive' },
          },
          select: { barcode: true },
        })
      : Promise.resolve(null),
  ]);

  if (dupOwnUnit) {
    throw new ApiError(
      `Duplicate barcode '${dupOwnUnit.barcode}' within product and packaging units`,
      409
    );
  }
  if (dupProd || dupUnit) {
    throw new ApiError(
      `Barcode '${dupProd?.barcode || dupUnit?.barcode}' is already in use by another product or packaging unit`,
      409
    );
  }
}

export async function listProducts(
  user: AuthUser,
  filters: { search?: string; categoryId?: string; includeInactive?: boolean }
) {
  const where: Record<string, unknown> = {
    storeId: user.storeId,
  };

  if (!filters.includeInactive) {
    where.isActive = true;
  }
  if (filters.categoryId) {
    where.categoryId = filters.categoryId;
  }
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: 'insensitive' } },
      { nameMm: { contains: filters.search, mode: 'insensitive' } },
      { sku: { contains: filters.search, mode: 'insensitive' } },
      { barcode: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const products = await prisma.product.findMany({
    where,
    include: productDetailInclude,
    orderBy: { createdAt: 'desc' },
  });

  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  const serialized = serializePrismaData(products);
  return serialized.map((p) => redactCostIfNeeded(p, canViewCost));
}

export async function getProductById(id: string, user: AuthUser) {
  const product = await prisma.product.findFirst({
    where: { id, storeId: user.storeId },
    include: productDetailInclude,
  });

  if (!product) {
    throw new ApiError('Product not found', 404);
  }

  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  return redactCostIfNeeded(serializePrismaData(product), canViewCost);
}

export async function createProduct(input: CreateProductInput, user: AuthUser) {
  const existingSku = await prisma.product.findFirst({
    where: {
      storeId: user.storeId,
      sku: { equals: input.sku, mode: 'insensitive' },
    },
  });
  if (existingSku) {
    throw new ApiError('A product with this SKU already exists', 409);
  }

  const normalizedBarcode = input.barcode?.trim() || null;

  if (!isFractionalUnit(input.unit)) {
    if (!Number.isInteger(input.stockQuantity)) {
      throw new ApiError(`Fractional stock quantity is not allowed for unit '${input.unit}'`, 400);
    }
    if (!Number.isInteger(input.lowStockThreshold)) {
      throw new ApiError(
        `Fractional low-stock threshold is not allowed for unit '${input.unit}'`,
        400
      );
    }
  }

  const cleanUnits = (input.productUnits ?? [])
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

  if (!isFractionalUnit(input.unit)) {
    const fractionalUnit = cleanUnits.find((u) => !Number.isInteger(u.conversionFactor));
    if (fractionalUnit) {
      throw new ApiError(
        `Fractional conversion factor (${fractionalUnit.conversionFactor}) on unit '${fractionalUnit.unitName}' is not allowed for non-fractional base unit '${input.unit}'`,
        400
      );
    }
  }

  const payloadBarcodes = collectAndValidatePayloadBarcodes(normalizedBarcode, cleanUnits);
  await assertUniqueBarcodesInStore(user.storeId, payloadBarcodes);

  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, storeId: user.storeId },
  });
  if (!category) {
    throw new ApiError('Selected category does not exist', 400);
  }

  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  const effectiveCostPrice = canViewCost ? input.costPrice : 0;

  const parsedExpiry = input.expiryDate
    ? (parseMyanmarDateBoundary(input.expiryDate, true) ?? new Date(input.expiryDate))
    : null;

  const product = await prisma.$transaction(async (tx) => {
    if (input.isActive !== false) {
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
        name: input.name,
        nameMm: input.nameMm ?? null,
        sku: input.sku,
        barcode: normalizedBarcode,
        categoryId: input.categoryId,
        costPrice: effectiveCostPrice,
        sellingPrice: input.sellingPrice,
        stockQuantity: input.stockQuantity,
        lowStockThreshold: input.lowStockThreshold,
        unit: input.unit,
        imageUrl: input.imageUrl ?? null,
        batchNumber: input.batchNumber ?? null,
        expiryDate: parsedExpiry,
        isActive: input.isActive ?? true,
        ...(cleanUnits.length > 0
          ? { productUnits: { create: cleanUnits } }
          : {}),
      },
      include: productDetailInclude,
    });

    if (input.stockQuantity > 0) {
      await tx.stockMovement.create({
        data: {
          storeId: user.storeId,
          productId: created.id,
          userId: user.id,
          quantity: input.stockQuantity,
          type: 'IN',
          reason: 'Initial stock on product creation',
          previousStock: 0,
          newStock: input.stockQuantity,
        },
      });
    }

    return created;
  });

  return redactCostIfNeeded(serializePrismaData(product), canViewCost);
}

export async function updateProduct(id: string, input: UpdateProductInput, user: AuthUser) {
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
    throw new ApiError('Product not found', 404);
  }

  if (
    input.isActive === false &&
    existing.isActive === true &&
    !user.store.isOwner &&
    !user.store.permissions.modules.products.delete
  ) {
    throw new ApiError('Insufficient permissions to deactivate products', 403);
  }

  const effectiveUnit = input.unit ?? existing.unit;
  if (!isFractionalUnit(effectiveUnit)) {
    const currentStock = toNumber(existing.stockQuantity);
    if (!Number.isInteger(currentStock)) {
      throw new ApiError(
        `Cannot change unit to '${effectiveUnit}' while current stock (${currentStock}) is fractional. Adjust stock to a whole number first.`,
        400
      );
    }
    const effectiveThreshold =
      input.lowStockThreshold !== undefined
        ? input.lowStockThreshold
        : toNumber(existing.lowStockThreshold);
    if (!Number.isInteger(effectiveThreshold)) {
      throw new ApiError(
        `Fractional low-stock threshold (${effectiveThreshold}) is not allowed for unit '${effectiveUnit}'`,
        400
      );
    }
    if (input.productUnits === undefined && effectiveUnit !== existing.unit) {
      const dbUnits = await prisma.productUnit.findMany({
        where: { storeId: user.storeId, productId: id },
        select: { unitName: true, conversionFactor: true },
      });
      const badDbUnit = dbUnits.find((u) => !Number.isInteger(toNumber(u.conversionFactor)));
      if (badDbUnit) {
        throw new ApiError(
          `Cannot change unit to '${effectiveUnit}' while packaging unit '${badDbUnit.unitName}' has a fractional conversion factor (${toNumber(badDbUnit.conversionFactor)}). Update packaging units first.`,
          400
        );
      }
    }
  }

  if (input.sku) {
    const existingSku = await prisma.product.findFirst({
      where: {
        storeId: user.storeId,
        sku: { equals: input.sku, mode: 'insensitive' },
        id: { not: id },
      },
    });
    if (existingSku) {
      throw new ApiError('A product with this SKU already exists', 409);
    }
  }

  const normalizedBarcode =
    input.barcode !== undefined ? input.barcode?.trim() || null : undefined;
  const effectiveMainBarcode =
    normalizedBarcode !== undefined ? normalizedBarcode : existing.barcode;

  const cleanUnits: CleanProductUnit[] | undefined =
    input.productUnits !== undefined
      ? input.productUnits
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
      throw new ApiError(
        `Fractional conversion factor (${fractionalUnit.conversionFactor}) on unit '${fractionalUnit.unitName}' is not allowed for non-fractional base unit '${effectiveUnit}'`,
        400
      );
    }
  }

  const payloadBarcodes = collectAndValidatePayloadBarcodes(effectiveMainBarcode, cleanUnits);
  await assertUniqueBarcodesInStore(user.storeId, payloadBarcodes, {
    excludeProductId: id,
    checkOwnUnitsForMainBarcode: cleanUnits === undefined ? effectiveMainBarcode : null,
  });

  if (input.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: input.categoryId, storeId: user.storeId },
    });
    if (!category) {
      throw new ApiError('Selected category does not exist', 400);
    }
  }

  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  const { productUnits: _ignoredUnits, ...restData } = input;
  const updateData: Record<string, unknown> = { ...restData };
  if (!canViewCost) {
    delete updateData.costPrice;
  }
  if (normalizedBarcode !== undefined) {
    updateData.barcode = normalizedBarcode;
  }
  if (input.expiryDate !== undefined) {
    updateData.expiryDate = input.expiryDate
      ? (parseMyanmarDateBoundary(input.expiryDate, true) ?? new Date(input.expiryDate))
      : null;
  }

  const product = await prisma.$transaction(async (tx) => {
    if (existing.isActive === false && input.isActive === true) {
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
      include: productDetailInclude,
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

  return redactCostIfNeeded(serializePrismaData(product), canViewCost);
}

export async function deactivateProduct(id: string, user: AuthUser) {
  const existing = await prisma.product.findFirst({
    where: { id, storeId: user.storeId },
    select: { id: true },
  });
  if (!existing) {
    throw new ApiError('Product not found', 404);
  }

  const product = await prisma.product.update({
    where: { id: existing.id },
    data: { isActive: false },
    include: productDetailInclude,
  });

  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  return {
    message: 'Product deactivated successfully',
    product: redactCostIfNeeded(serializePrismaData(product), canViewCost),
  };
}
