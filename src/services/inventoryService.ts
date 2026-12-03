import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { serializePrismaData, toNumber } from '@/lib/number';
import { isFractionalUnit, parseMyanmarDateBoundary, roundQuantity } from '@/lib/utils';
import type { InventoryMovementInput, UpdateCategoryInput } from '@/lib/validations';
import { logAudit } from '@/services/auditService';

export async function listStockMovements(
  user: AuthUser,
  filters: {
    type?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    productId?: string | null;
    page?: number;
    limit?: number;
  }
) {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(500, Math.max(1, filters.limit || 50));

  const where: Record<string, unknown> = {
    storeId: user.storeId,
  };
  if (filters.type) where.type = filters.type;
  if (filters.productId) where.productId = filters.productId;

  if (filters.startDate || filters.endDate) {
    where.createdAt = {};
    if (filters.startDate) {
      const start = parseMyanmarDateBoundary(filters.startDate, false);
      if (!start) {
        throw new ApiError('Invalid startDate parameter (expected YYYY-MM-DD)', 400);
      }
      (where.createdAt as Record<string, unknown>).gte = start;
    }
    if (filters.endDate) {
      const end = parseMyanmarDateBoundary(filters.endDate, true);
      if (!end) {
        throw new ApiError('Invalid endDate parameter (expected YYYY-MM-DD)', 400);
      }
      (where.createdAt as Record<string, unknown>).lte = end;
    }
  }

  const [movements, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      include: {
        product: {
          select: { id: true, name: true, nameMm: true, sku: true, unit: true },
        },
        user: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.stockMovement.count({ where }),
  ]);

  return {
    movements: serializePrismaData(movements),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function createStockMovement(input: InventoryMovementInput, user: AuthUser) {
  const { productId, quantity: rawQuantity, type, reason } = input;
  const quantity = roundQuantity(rawQuantity);

  if ((type === 'IN' || type === 'OUT' || type === 'RETURN') && quantity <= 0) {
    throw new ApiError('Quantity must be greater than zero', 400);
  }

  const movement = await prisma.$transaction(async (tx) => {
    if (type === 'ADJUSTMENT') {
      await tx.$executeRaw`SELECT 1 FROM "Product" WHERE "id" = ${productId} AND "storeId" = ${user.storeId} FOR UPDATE`;
    }

    const product = await tx.product.findFirst({
      where: { id: productId, storeId: user.storeId },
    });
    if (!product) {
      throw new ApiError('Product not found', 404);
    }

    if (!isFractionalUnit(product.unit) && !Number.isInteger(quantity)) {
      throw new ApiError(
        `Fractional quantity (${quantity}) is not allowed for unit '${product.unit}' on ${product.name}`,
        400
      );
    }

    let previousStock = roundQuantity(toNumber(product.stockQuantity));
    let newStock: number;

    switch (type) {
      case 'IN':
      case 'RETURN': {
        const updated = await tx.product.update({
          where: { id: product.id },
          data: { stockQuantity: { increment: quantity } },
          select: { stockQuantity: true },
        });
        newStock = roundQuantity(toNumber(updated.stockQuantity));
        previousStock = roundQuantity(newStock - quantity);
        break;
      }
      case 'OUT': {
        const outResult = await tx.product.updateMany({
          where: { id: product.id, storeId: user.storeId, stockQuantity: { gte: quantity } },
          data: { stockQuantity: { decrement: quantity } },
        });
        if (outResult.count === 0) {
          throw new ApiError(
            `Insufficient stock. Current: ${previousStock}, Requested: ${quantity}`,
            409
          );
        }
        const updated = await tx.product.findUniqueOrThrow({
          where: { id: product.id },
          select: { stockQuantity: true },
        });
        newStock = roundQuantity(toNumber(updated.stockQuantity));
        previousStock = roundQuantity(newStock + quantity);
        break;
      }
      case 'ADJUSTMENT': {
        newStock = roundQuantity(quantity);
        await tx.product.update({
          where: { id: product.id },
          data: { stockQuantity: newStock },
        });
        break;
      }
      default:
        throw new ApiError('Invalid movement type', 400);
    }

    const created = await tx.stockMovement.create({
      data: {
        storeId: user.storeId,
        productId: product.id,
        userId: user.id,
        quantity,
        type,
        reason: reason || null,
        previousStock,
        newStock,
      },
      include: {
        product: {
          select: { id: true, name: true, nameMm: true, sku: true, unit: true },
        },
        user: {
          select: { id: true, name: true },
        },
      },
    });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'STOCK_ADJUSTMENT',
        entityType: 'INVENTORY',
        entityId: product.id,
        summary: `Stock ${type} for ${product.name}: ${previousStock} -> ${newStock} ${product.unit} (${reason})`,
        metadata: {
          productName: product.name,
          type,
          quantity,
          previousStock,
          newStock,
          reason,
        },
      },
      tx
    );

    return created;
  });

  return serializePrismaData(movement);
}

export async function getCategoryById(id: string, user: AuthUser) {
  const category = await prisma.category.findFirst({
    where: { id, storeId: user.storeId },
    include: { _count: { select: { products: true } } },
  });
  if (!category) {
    throw new ApiError('Category not found', 404);
  }
  return category;
}

export async function updateCategory(id: string, input: UpdateCategoryInput, user: AuthUser) {
  const target = await prisma.category.findFirst({
    where: { id, storeId: user.storeId },
    select: { id: true, isActive: true },
  });
  if (!target) {
    throw new ApiError('Category not found', 404);
  }

  if (
    input.isActive === false &&
    target.isActive === true &&
    !user.store.isOwner &&
    !user.store.permissions.modules.categories.delete
  ) {
    throw new ApiError('Insufficient permissions to deactivate categories', 403);
  }

  if (input.slug) {
    const existing = await prisma.category.findFirst({
      where: { storeId: user.storeId, slug: input.slug, id: { not: id } },
    });
    if (existing) {
      throw new ApiError('A category with this slug already exists', 409);
    }
  }

  return prisma.category.update({
    where: { id: target.id },
    data: input,
    include: { _count: { select: { products: true } } },
  });
}

export async function deleteCategory(id: string, user: AuthUser) {
  const target = await prisma.category.findFirst({
    where: { id, storeId: user.storeId },
    select: { id: true, name: true },
  });
  if (!target) {
    throw new ApiError('Category not found', 404);
  }

  await prisma.$transaction(async (tx) => {
    const productCount = await tx.product.count({
      where: { storeId: user.storeId, categoryId: target.id },
    });
    if (productCount > 0) {
      throw new ApiError(
        `Cannot delete category: ${productCount} product(s) are using this category. Reassign them first.`,
        409
      );
    }

    const deactivatedPromos = await tx.promotion.updateMany({
      where: { storeId: user.storeId, categoryId: target.id, isActive: true },
      data: { isActive: false },
    });

    await tx.category.delete({ where: { id: target.id } });

    if (deactivatedPromos.count > 0) {
      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'PROMOTION_UPDATED',
          entityType: 'PROMOTION',
          entityId: target.id,
          summary: `Deactivated ${deactivatedPromos.count} promotion(s) linked to deleted category "${target.name}"`,
          metadata: {
            deletedCategoryId: target.id,
            deletedCategoryName: target.name,
            deactivatedPromotions: deactivatedPromos.count,
          },
        },
        tx
      );
    }
  });

  return { message: 'Category deleted successfully' };
}
