import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { canManageAllQuotations, hasCapability } from '@/lib/permissions';
import { serializePrismaData, toNumber } from '@/lib/number';
import { calculateLineAmounts, calculateOrderTotals, roundMmk } from '@/lib/saleCalculator';
import {
  getMyanmarDateCompact,
  isFractionalUnit,
  parseMyanmarDateBoundary,
  roundQuantity,
} from '@/lib/utils';
import type { CreateQuotationInput, UpdateQuotationInput } from '@/lib/validations';
import type { QuotationDTO, QuotationStatus } from '@/types';
import { logAudit } from '@/services/auditService';

const quotationInclude = {
  customer: { select: { id: true, name: true, phone: true } },
  user: { select: { id: true, name: true } },
  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          nameMm: true,
          sku: true,
          unit: true,
          sellingPrice: true,
          stockQuantity: true,
          categoryId: true,
          imageUrl: true,
          productUnits: {
            orderBy: { conversionFactor: 'asc' as const },
          },
        },
      },
    },
  },
};

function parseValidUntil(dateStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parsed = parseMyanmarDateBoundary(dateStr, true);
    if (parsed) return parsed;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) throw new ApiError('Invalid validUntil date', 400);
  return d;
}

export async function listQuotations(storeId: string): Promise<QuotationDTO[]> {
  const quotes = await prisma.quotation.findMany({
    where: { storeId },
    include: quotationInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return serializePrismaData(quotes).map((q) => ({
    ...q,
    status: q.status as QuotationStatus,
  }));
}

export async function createQuotation(input: CreateQuotationInput, user: AuthUser) {
  const canOverridePrice = hasCapability(
    user.store.permissions,
    'posPriceOverride',
    user.store.isOwner
  );
  if ((input.discountAmount || 0) > 0 && !canOverridePrice) {
    throw new ApiError(
      'Your role does not permit overall discounts on quotations',
      403,
      'CAPABILITY_DENIED'
    );
  }

  const created = await prisma.$transaction(
    async (tx) => {
      const settings = await tx.settings.findUnique({ where: { storeId: user.storeId } });
      const taxRate = input.taxRate !== undefined ? input.taxRate : settings?.taxRate ?? 0;

      let customerName = input.customerName?.trim() || null;
      let customerPhone = input.customerPhone?.trim() || null;
      if (input.customerId) {
        const cust = await tx.customer.findFirst({
          where: { id: input.customerId, storeId: user.storeId },
          select: { name: true, phone: true },
        });
        if (!cust) throw new ApiError('Customer not found', 404);
        customerName = cust.name;
        customerPhone = cust.phone;
      }

      const uniqueProductIds = [...new Set(input.items.map((i) => i.productId))];
      const dbProducts = await tx.product.findMany({
        where: { storeId: user.storeId, id: { in: uniqueProductIds } },
        select: {
          id: true,
          name: true,
          unit: true,
          sellingPrice: true,
          isActive: true,
          productUnits: {
            select: { unitName: true, conversionFactor: true, sellingPrice: true },
          },
        },
      });
      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      let subtotal = 0;
      const preparedItems = input.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product || !product.isActive) {
          throw new ApiError(`Product not found or inactive: ${item.productId}`, 400);
        }
        const qty = roundQuantity(item.quantity);
        const requestedFactor = roundQuantity(item.unitFactor || 1);
        const activeUnitLabel = item.unitName?.trim() || product.unit;
        if (!isFractionalUnit(activeUnitLabel) && !Number.isInteger(qty)) {
          throw new ApiError(
            `Fractional quantity (${qty}) is not allowed for unit '${activeUnitLabel}' on ${product.name}`,
            400
          );
        }

        let catalogUnitPrice = roundMmk(toNumber(product.sellingPrice));
        const isAltUnit =
          Boolean(item.unitName && item.unitName.trim() !== product.unit) ||
          requestedFactor !== 1;
        if (isAltUnit) {
          const matchedUnit = product.productUnits.find(
            (u) =>
              u.unitName === activeUnitLabel &&
              Math.abs(roundQuantity(toNumber(u.conversionFactor)) - requestedFactor) <= 1e-6
          );
          if (!matchedUnit) {
            throw new ApiError(
              `Invalid packaging unit '${activeUnitLabel}' selected for ${product.name}`,
              400
            );
          }
          catalogUnitPrice = roundMmk(toNumber(matchedUnit.sellingPrice));
        }

        const submittedUnitPrice = roundMmk(item.unitPrice);
        if (!canOverridePrice) {
          if (submittedUnitPrice !== catalogUnitPrice) {
            throw new ApiError(
              `Your role does not permit custom unit prices on quotations (${product.name})`,
              403,
              'CAPABILITY_DENIED'
            );
          }
          if ((item.discount || 0) > 0) {
            throw new ApiError(
              `Your role does not permit line-item discounts on quotations (${product.name})`,
              403,
              'CAPABILITY_DENIED'
            );
          }
        }

        const { gross, discount, total } = calculateLineAmounts(
          item.unitPrice,
          qty,
          item.discount || 0
        );
        subtotal += total;
        return {
          productId: item.productId,
          quantity: qty,
          unitName: item.unitName?.trim() || null,
          unitFactor: requestedFactor,
          unitPrice: gross > 0 && qty > 0 ? submittedUnitPrice : 0,
          discount,
          total,
        };
      });

      const orderTotals = calculateOrderTotals({
        subtotal,
        itemDiscountTotal: 0,
        cartDiscount: input.discountAmount || 0,
        promotionDiscount: 0,
        loyaltyDiscount: 0,
        taxRate,
      });
      const discountAmount = orderTotals.cartDiscountAmount;
      const taxAmount = orderTotals.taxAmount;
      const totalAmount = orderTotals.totalAmount;

      const dateStr = getMyanmarDateCompact();
      const counterKey = `QT-${dateStr}`;
      const counter = await tx.invoiceCounter.upsert({
        where: { storeId_date: { storeId: user.storeId, date: counterKey } },
        create: { storeId: user.storeId, date: counterKey, counter: 1 },
        update: { counter: { increment: 1 } },
      });
      const quoteNumber = `QT-${dateStr}-${counter.counter.toString().padStart(4, '0')}`;

      const quote = await tx.quotation.create({
        data: {
          storeId: user.storeId,
          quoteNumber,
          customerId: input.customerId || null,
          customerName,
          customerPhone,
          userId: user.id,
          subtotal,
          discountAmount,
          taxAmount,
          totalAmount,
          status: input.status || 'SENT',
          validUntil: parseValidUntil(input.validUntil),
          notes: input.notes?.trim() || null,
          items: { create: preparedItems },
        },
        include: quotationInclude,
      });

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'QUOTATION_CREATED',
          entityType: 'QUOTATION',
          entityId: quote.id,
          summary: `Created quotation ${quoteNumber} (${totalAmount} K) for ${customerName || 'Walk-in'}`,
          metadata: { quoteNumber, totalAmount, itemCount: preparedItems.length },
        },
        tx
      );

      return quote;
    },
    { maxWait: 10_000, timeout: 15_000 }
  );

  return serializePrismaData(created);
}

export async function updateQuotation(
  id: string,
  input: UpdateQuotationInput,
  user: AuthUser
) {
  const existing = await prisma.quotation.findFirst({
    where: { id, storeId: user.storeId },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              unit: true,
              sellingPrice: true,
              productUnits: {
                select: { unitName: true, conversionFactor: true, sellingPrice: true },
              },
            },
          },
        },
      },
    },
  });
  if (!existing) throw new ApiError('Quotation not found', 404);
  const canManageAll = canManageAllQuotations(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  if (!canManageAll && existing.userId !== user.id) {
    throw new ApiError('You can only modify your own quotations', 403);
  }
  if (existing.status === 'CONVERTED') {
    throw new ApiError('Converted quotations cannot be modified', 409);
  }
  if (existing.status === 'CANCELLED') {
    throw new ApiError('Cancelled quotations cannot be modified or reopened', 409);
  }

  const canOverridePrice = hasCapability(
    user.store.permissions,
    'posPriceOverride',
    user.store.isOwner
  );
  const nextValidUntil =
    input.validUntil !== undefined ? parseValidUntil(input.validUntil) : undefined;
  const now = new Date();
  const isExtendingValidity =
    nextValidUntil !== undefined && nextValidUntil.getTime() > existing.validUntil.getTime();
  const wasExpired = existing.validUntil.getTime() < now.getTime();

  if (!canOverridePrice && (isExtendingValidity || wasExpired)) {
    const hasOverallDiscount = roundMmk(toNumber(existing.discountAmount)) > 0;
    const hasCustomPriceOrDiscount =
      hasOverallDiscount ||
      existing.items.some((qItem) => {
        if (roundMmk(toNumber(qItem.discount)) > 0) return true;
        const factor = roundQuantity(toNumber(qItem.unitFactor));
        const activeLabel = qItem.unitName?.trim() || qItem.product.unit;
        const isAltUnit =
          Boolean(qItem.unitName && qItem.unitName.trim() !== qItem.product.unit) || factor !== 1;
        let catalogPrice = roundMmk(toNumber(qItem.product.sellingPrice));
        if (isAltUnit) {
          const matchedUnit = qItem.product.productUnits.find(
            (u) =>
              u.unitName === activeLabel &&
              Math.abs(roundQuantity(toNumber(u.conversionFactor)) - factor) <= 1e-6
          );
          if (!matchedUnit) return true;
          catalogPrice = roundMmk(toNumber(matchedUnit.sellingPrice));
        }
        return roundMmk(toNumber(qItem.unitPrice)) !== catalogPrice;
      });

    if (hasCustomPriceOrDiscount) {
      throw new ApiError(
        'Your role does not permit extending or reviving discounted/custom-priced quotations',
        403,
        'CAPABILITY_DENIED'
      );
    }
  }

  const updated = await prisma.quotation.update({
    where: { id: existing.id },
    data: {
      ...(input.status !== undefined && { status: input.status }),
      ...(nextValidUntil !== undefined && { validUntil: nextValidUntil }),
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
    },
    include: quotationInclude,
  });

  return serializePrismaData(updated);
}

export async function deleteQuotation(id: string, user: AuthUser) {
  const existing = await prisma.quotation.findFirst({
    where: { id, storeId: user.storeId },
  });
  if (!existing) throw new ApiError('Quotation not found', 404);
  const canManageAll = canManageAllQuotations(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  if (!canManageAll && existing.userId !== user.id) {
    throw new ApiError('You can only cancel your own quotations', 403);
  }
  if (existing.status === 'CONVERTED') {
    throw new ApiError('Converted quotations cannot be cancelled', 409);
  }
  const cancelled = await prisma.quotation.update({
    where: { id: existing.id },
    data: { status: 'CANCELLED' },
    include: quotationInclude,
  });
  return serializePrismaData(cancelled);
}
