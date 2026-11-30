import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { serializePrismaData } from '@/lib/number';
import { parseMyanmarDateBoundary } from '@/lib/utils';
import type { CreatePromotionInput, UpdatePromotionInput } from '@/lib/validations';
import type { PromotionDTO, PromotionType } from '@/types';
import { logAudit } from '@/services/auditService';

const promotionInclude = {
  category: { select: { id: true, name: true, nameMm: true } },
  product: { select: { id: true, name: true, nameMm: true, sku: true } },
};

function parsePromoBoundary(dateStr: string, endOfDay: boolean): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parsed = parseMyanmarDateBoundary(dateStr, endOfDay);
    if (parsed) return parsed;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) {
    throw new ApiError(`Invalid date: ${dateStr}`, 400);
  }
  return d;
}

export async function listPromotions(storeId: string): Promise<PromotionDTO[]> {
  const promos = await prisma.promotion.findMany({
    where: { storeId },
    include: promotionInclude,
    orderBy: [{ isActive: 'desc' }, { startDate: 'desc' }],
  });
  return serializePrismaData(promos).map((p) => ({
    ...p,
    type: p.type as PromotionType,
  }));
}

export async function listActivePromotions(
  storeId: string,
  now: Date = new Date()
): Promise<PromotionDTO[]> {
  const promos = await prisma.promotion.findMany({
    where: {
      storeId,
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
    },
    include: promotionInclude,
    orderBy: { createdAt: 'desc' },
  });
  return serializePrismaData(promos).map((p) => ({
    ...p,
    type: p.type as PromotionType,
  }));
}

function assertValidPromotionRule(params: {
  type: PromotionType;
  discountValue: number;
  minSpend?: number | null;
  buyQty?: number | null;
  getQty?: number | null;
}) {
  const { type, discountValue, minSpend, buyQty, getQty } = params;
  if (type === 'PERCENT_OFF' || type === 'MIN_SPEND_PERCENT') {
    if (discountValue <= 0 || discountValue > 100) {
      throw new ApiError('Percentage discount must be greater than 0% and at most 100%', 400);
    }
  } else if (type === 'FIXED_OFF' || type === 'MIN_SPEND_FIXED') {
    if (discountValue <= 0) {
      throw new ApiError('Fixed discount amount must be greater than 0 MMK', 400);
    }
  } else if (type === 'BUY_X_GET_Y') {
    if (!buyQty || buyQty < 1 || !getQty || getQty < 1) {
      throw new ApiError('Buy X Get Y promotion requires both buyQty and getQty >= 1', 400);
    }
  }
  if ((type === 'MIN_SPEND_PERCENT' || type === 'MIN_SPEND_FIXED') && (minSpend ?? 0) < 0) {
    throw new ApiError('Minimum spend cannot be negative', 400);
  }
}

export async function createPromotion(input: CreatePromotionInput, user: AuthUser) {
  const startDate = parsePromoBoundary(input.startDate, false);
  const endDate = parsePromoBoundary(input.endDate, true);
  if (endDate < startDate) {
    throw new ApiError('End date must be on or after start date', 400);
  }
  assertValidPromotionRule({
    type: input.type as PromotionType,
    discountValue: input.discountValue ?? 0,
    minSpend: input.minSpend ?? null,
    buyQty: input.buyQty ?? null,
    getQty: input.getQty ?? null,
  });

  const normalizedCode = input.code?.trim().toUpperCase() || null;
  if (normalizedCode) {
    const dup = await prisma.promotion.findUnique({
      where: { storeId_code: { storeId: user.storeId, code: normalizedCode } },
    });
    if (dup) {
      throw new ApiError(`Promo code "${normalizedCode}" already exists`, 409);
    }
  }

  if (input.categoryId) {
    const cat = await prisma.category.findFirst({
      where: { id: input.categoryId, storeId: user.storeId },
      select: { id: true },
    });
    if (!cat) throw new ApiError('Category not found', 404);
  }
  if (input.productId) {
    const prod = await prisma.product.findFirst({
      where: { id: input.productId, storeId: user.storeId },
      select: { id: true },
    });
    if (!prod) throw new ApiError('Product not found', 404);
  }

  const created = await prisma.promotion.create({
    data: {
      storeId: user.storeId,
      name: input.name.trim(),
      nameMm: input.nameMm?.trim() || null,
      code: normalizedCode,
      type: input.type,
      discountValue: input.discountValue ?? 0,
      minSpend: input.minSpend ?? null,
      buyQty: input.buyQty ?? null,
      getQty: input.getQty ?? null,
      categoryId: input.categoryId || null,
      productId: input.productId || null,
      startDate,
      endDate,
      usageLimit: input.usageLimit ?? null,
      isActive: input.isActive ?? true,
    },
    include: promotionInclude,
  });

  await logAudit({
    storeId: user.storeId,
    userId: user.id,
    action: 'PROMOTION_UPDATED',
    entityType: 'PROMOTION',
    entityId: created.id,
    summary: `Created promotion "${created.name}" (${created.type}${normalizedCode ? `, code: ${normalizedCode}` : ', auto'})`,
  });

  return serializePrismaData(created);
}

export async function updatePromotion(id: string, input: UpdatePromotionInput, user: AuthUser) {
  const existing = await prisma.promotion.findFirst({
    where: { id, storeId: user.storeId },
  });
  if (!existing) throw new ApiError('Promotion not found', 404);

  const startDate = input.startDate ? parsePromoBoundary(input.startDate, false) : existing.startDate;
  const endDate = input.endDate ? parsePromoBoundary(input.endDate, true) : existing.endDate;
  if (endDate < startDate) {
    throw new ApiError('End date must be on or after start date', 400);
  }
  const effectiveType = (input.type ?? existing.type) as PromotionType;
  const effectiveDiscountValue =
    input.discountValue !== undefined ? input.discountValue : Number(existing.discountValue);
  const effectiveMinSpend =
    input.minSpend !== undefined
      ? input.minSpend
      : existing.minSpend !== null
        ? Number(existing.minSpend)
        : null;
  const effectiveBuyQty = input.buyQty !== undefined ? input.buyQty : existing.buyQty;
  const effectiveGetQty = input.getQty !== undefined ? input.getQty : existing.getQty;
  assertValidPromotionRule({
    type: effectiveType,
    discountValue: effectiveDiscountValue,
    minSpend: effectiveMinSpend,
    buyQty: effectiveBuyQty,
    getQty: effectiveGetQty,
  });

  const normalizedCode =
    input.code !== undefined ? input.code?.trim().toUpperCase() || null : existing.code;
  if (normalizedCode && normalizedCode !== existing.code) {
    const dup = await prisma.promotion.findUnique({
      where: { storeId_code: { storeId: user.storeId, code: normalizedCode } },
    });
    if (dup) {
      throw new ApiError(`Promo code "${normalizedCode}" already exists`, 409);
    }
  }

  if (input.categoryId) {
    const cat = await prisma.category.findFirst({
      where: { id: input.categoryId, storeId: user.storeId },
      select: { id: true },
    });
    if (!cat) throw new ApiError('Category not found', 404);
  }
  if (input.productId) {
    const prod = await prisma.product.findFirst({
      where: { id: input.productId, storeId: user.storeId },
      select: { id: true },
    });
    if (!prod) throw new ApiError('Product not found', 404);
  }

  const updated = await prisma.promotion.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.nameMm !== undefined && { nameMm: input.nameMm?.trim() || null }),
      ...(input.code !== undefined && { code: normalizedCode }),
      ...(input.type !== undefined && { type: input.type }),
      ...(input.discountValue !== undefined && { discountValue: input.discountValue }),
      ...(input.minSpend !== undefined && { minSpend: input.minSpend }),
      ...(input.buyQty !== undefined && { buyQty: input.buyQty }),
      ...(input.getQty !== undefined && { getQty: input.getQty }),
      ...(input.categoryId !== undefined && { categoryId: input.categoryId || null }),
      ...(input.productId !== undefined && { productId: input.productId || null }),
      startDate,
      endDate,
      ...(input.usageLimit !== undefined && { usageLimit: input.usageLimit }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    },
    include: promotionInclude,
  });

  await logAudit({
    storeId: user.storeId,
    userId: user.id,
    action: 'PROMOTION_UPDATED',
    entityType: 'PROMOTION',
    entityId: updated.id,
    summary: `Updated promotion "${updated.name}" (active: ${updated.isActive})`,
  });

  return serializePrismaData(updated);
}

export async function deletePromotion(id: string, storeId: string) {
  const existing = await prisma.promotion.findFirst({
    where: { id, storeId },
    include: { _count: { select: { sales: true } } },
  });
  if (!existing) throw new ApiError('Promotion not found', 404);

  if (existing._count.sales > 0) {
    const deactivated = await prisma.promotion.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
    return { deactivated: true, promotion: serializePrismaData(deactivated) };
  }

  await prisma.promotion.delete({ where: { id: existing.id } });
  return { deleted: true };
}
