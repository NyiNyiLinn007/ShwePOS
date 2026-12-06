import prisma from '@/lib/prisma';
import { ApiError, AuthUser } from '@/lib/apiAuth';
import { canOverrideOtherShifts, canViewAllStoreSales, hasCapability } from '@/lib/permissions';
import { assertPlanFeature, assertStoreQuota } from '@/lib/plans';
import { CreateSaleInput, UpdateSaleStatusInput } from '@/lib/validations';
import { roundMoney, serializePrismaData, toNumber } from '@/lib/number';
import {
  calculateLineAmounts,
  calculateOrderTotals,
  computeRefundSettlement,
  roundMmk,
} from '@/lib/saleCalculator';
import { summarizeShiftCash } from '@/lib/shiftUtils';
import { logAudit } from '@/services/auditService';
import { evaluateBestPromotion, type EvaluablePromotion } from '@/lib/promotionEngine';
import {
  getMyanmarDateCompact,
  isFractionalUnit,
  parseMyanmarDateBoundary,
  roundQuantity,
} from '@/lib/utils';

const MAX_INVOICE_RETRIES = 3;

const saleResponseInclude = {
  items: {
    include: {
      product: { select: { name: true, nameMm: true, sku: true, unit: true } },
    },
  },
  payments: true,
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      loyaltyPoints: true,
      creditBalance: true,
    },
  },
  user: { select: { id: true, name: true } },
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    !!error &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

function findExistingSaleByClientSaleId(storeId: string, clientSaleId: string) {
  return prisma.sale.findUnique({
    where: { storeId_clientSaleId: { storeId, clientSaleId } },
    include: saleResponseInclude,
  });
}

export interface ListSalesFilters {
  startDate?: string | null;
  endDate?: string | null;
  status?: string | null;
  paymentMethod?: string | null;
  search?: string | null;
  page?: number;
  limit?: number;
}

function stripSaleCostFields<T>(data: T, canViewCost: boolean): T {
  if (canViewCost || !data || typeof data !== 'object') return data;
  if (Array.isArray(data)) {
    return data.map((entry) => stripSaleCostFields(entry, canViewCost)) as unknown as T;
  }
  const obj = { ...(data as Record<string, unknown>) };
  if (Array.isArray(obj.items)) {
    obj.items = obj.items.map((item) => {
      if (item && typeof item === 'object') {
        const { costPrice: _omit, ...rest } = item as Record<string, unknown>;
        return rest;
      }
      return item;
    });
  }
  return obj as T;
}

export async function listSales(filters: ListSalesFilters, user: AuthUser) {
  const safePage = Number.isFinite(filters.page) ? Number(filters.page) : 1;
  const safeLimit = Number.isFinite(filters.limit) ? Number(filters.limit) : 50;
  const page = Math.max(1, Math.floor(safePage));
  const limit = Math.min(500, Math.max(1, Math.floor(safeLimit)));

  const canSeeAll = canViewAllStoreSales(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );

  const where: Record<string, unknown> = {
    storeId: user.storeId,
  };
  if (!canSeeAll) {
    where.userId = user.id;
  }

  if (filters.startDate || filters.endDate) {
    where.createdAt = {};
    if (filters.startDate) {
      const start = parseMyanmarDateBoundary(filters.startDate, false);
      if (!start) throw new ApiError('Invalid startDate', 400);
      (where.createdAt as Record<string, unknown>).gte = start;
    }
    if (filters.endDate) {
      const end = parseMyanmarDateBoundary(filters.endDate, true);
      if (!end) throw new ApiError('Invalid endDate', 400);
      (where.createdAt as Record<string, unknown>).lte = end;
    }
  }

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.paymentMethod) {
    where.paymentMethod = filters.paymentMethod;
  }

  const trimmedSearch = filters.search?.trim();
  if (trimmedSearch) {
    where.OR = [
      { invoiceNumber: { contains: trimmedSearch, mode: 'insensitive' } },
      { paymentReference: { contains: trimmedSearch, mode: 'insensitive' } },
      { payments: { some: { reference: { contains: trimmedSearch, mode: 'insensitive' } } } },
      { customer: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
      { customer: { phone: { contains: trimmedSearch, mode: 'insensitive' } } },
    ];
  }

  const [sales, total] = await Promise.all([
    prisma.sale.findMany({
      where,
      include: {
        items: {
          include: {
            product: {
              select: { name: true, nameMm: true, sku: true, unit: true },
            },
          },
        },
        payments: true,
        customer: {
          select: { id: true, name: true, phone: true },
        },
        user: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.sale.count({ where }),
  ]);

  return {
    sales: stripSaleCostFields(serializePrismaData(sales), canViewCost),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getSaleById(id: string, user: AuthUser) {
  const canSeeAll = canViewAllStoreSales(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );
  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );

  const sale = await prisma.sale.findFirst({
    where: { id, storeId: user.storeId },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              nameMm: true,
              sku: true,
              barcode: true,
              unit: true,
            },
          },
        },
      },
      payments: true,
      adjustments: {
        include: {
          approver: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      customer: {
        select: { id: true, name: true, phone: true, email: true },
      },
      user: {
        select: { id: true, name: true },
      },
    },
  });

  if (!sale || (!canSeeAll && sale.userId !== user.id)) {
    throw new ApiError('Sale not found', 404);
  }

  return stripSaleCostFields(serializePrismaData(sale), canViewCost);
}

export async function createSale(
  input: CreateSaleInput,
  user: AuthUser
): Promise<{ sale: unknown; created: boolean }> {
  const {
    items,
    customerId,
    paymentMethod,
    paidAmount,
    payments: inputPayments,
    pointsRedeemed,
    cartDiscount,
    promotionCode,
    skipAutoPromotions,
    quotationId,
    expectedStoreId,
    clientSaleId,
    paymentReference,
    notes,
  } = input;

  if (expectedStoreId && expectedStoreId !== user.storeId) {
    throw new ApiError(
      'Active store changed since this offline sale was queued. Switch back to the original store to sync.',
      409,
      'STORE_MISMATCH'
    );
  }

  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  const canOverridePrice = hasCapability(
    user.store.permissions,
    'posPriceOverride',
    user.store.isOwner
  );

  const cleanPaymentReference = paymentReference?.trim() || null;

  if (clientSaleId) {
    const existingSale = await findExistingSaleByClientSaleId(user.storeId, clientSaleId);
    if (existingSale) {
      if (existingSale.userId !== user.id) {
        throw new ApiError(
          'Idempotency key belongs to another staff member',
          409,
          'CLIENT_SALE_ID_CONFLICT'
        );
      }
      return { sale: stripSaleCostFields(serializePrismaData(existingSale), canViewCost), created: false };
    }
  }

  // Enforce plan feature flags before opening transaction
  if (clientSaleId && input.offlineSoldAt) {
    assertPlanFeature(user.store.planFeatures, 'offlineQueue');
  }
  if (items.some((i) => Boolean(i.productUnitId))) {
    assertPlanFeature(user.store.planFeatures, 'multiUnitPackaging');
  }
  if (quotationId) {
    assertPlanFeature(user.store.planFeatures, 'quotations');
  }
  if (promotionCode && promotionCode.trim().length > 0) {
    assertPlanFeature(user.store.planFeatures, 'promotions');
  }
  if (pointsRedeemed > 0) {
    assertPlanFeature(user.store.planFeatures, 'loyaltyPoints');
  }
  if (
    paymentMethod === 'CREDIT' ||
    (paymentMethod === 'SPLIT' && inputPayments?.some((leg) => leg.method === 'CREDIT' && leg.amount > 0))
  ) {
    assertPlanFeature(user.store.planFeatures, 'creditLedger');
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < MAX_INVOICE_RETRIES; attempt++) {
    try {
      const sale = await prisma.$transaction(
        async (tx) => {
          // Enforce monthly sales quota atomically inside transaction with Store lock (H-14)
          await assertStoreQuota({
            storeId: user.storeId,
            planQuotas: user.store.planQuotas,
            quota: 'monthlySales',
            tx,
            lockStore: true,
          });

          const dateStr = getMyanmarDateCompact();

          const counter = await tx.invoiceCounter.upsert({
            where: { storeId_date: { storeId: user.storeId, date: dateStr } },
            create: { storeId: user.storeId, date: dateStr, counter: 1 },
            update: { counter: { increment: 1 } },
          });
          const invoiceNumber = `INV-${dateStr}-${counter.counter.toString().padStart(4, '0')}`;

          const productIds = items.map((i) => i.productId);
          const products = await tx.product.findMany({
            where: { storeId: user.storeId, id: { in: productIds } },
            select: {
              id: true,
              name: true,
              nameMm: true,
              sku: true,
              categoryId: true,
              unit: true,
              sellingPrice: true,
              costPrice: true,
              stockQuantity: true,
              isActive: true,
              productUnits: {
                select: {
                  id: true,
                  unitName: true,
                  conversionFactor: true,
                  sellingPrice: true,
                },
              },
            },
          });

          const productMap = new Map(products.map((p) => [p.id, p]));

          const settings = await tx.settings.findUnique({
            where: { storeId: user.storeId },
          });
          const taxRate = settings?.taxRate ?? 0;
          const loyaltyEnabled =
            (settings?.loyaltyEnabled ?? true) && user.store.planFeatures.loyaltyPoints;
          const loyaltyEarnRate = Math.max(1, toNumber(settings?.loyaltyEarnRate ?? 1000));
          const loyaltyRedeemRate = Math.max(0, toNumber(settings?.loyaltyRedeemRate ?? 10));

          let customerRecord: {
            id: string;
            name: string;
            loyaltyPoints: number;
            creditBalance: number;
            creditLimit: number | null;
          } | null = null;

          if (customerId) {
            // Lock Customer row to prevent concurrent loyalty double-spend or credit limit breach
            await tx.$executeRaw`SELECT 1 FROM "Customer" WHERE "id" = ${customerId} AND "storeId" = ${user.storeId} FOR UPDATE`;
            const cust = await tx.customer.findFirst({
              where: { id: customerId, storeId: user.storeId },
              select: {
                id: true,
                name: true,
                loyaltyPoints: true,
                creditBalance: true,
                creditLimit: true,
              },
            });
            if (!cust) {
              throw new ApiError('Customer not found', 400);
            }
            customerRecord = {
              id: cust.id,
              name: cust.name,
              loyaltyPoints: cust.loyaltyPoints,
              creditBalance: toNumber(cust.creditBalance),
              creditLimit: cust.creditLimit !== null ? toNumber(cust.creditLimit) : null,
            };
          }

          if (pointsRedeemed > 0) {
            if (!customerRecord) {
              throw new ApiError('Customer is required to redeem loyalty points', 400);
            }
            if (!loyaltyEnabled) {
              throw new ApiError('Loyalty points program is currently disabled', 400);
            }
            if (pointsRedeemed > customerRecord.loyaltyPoints) {
              throw new ApiError(
                `Insufficient loyalty points. Available: ${customerRecord.loyaltyPoints}`,
                400
              );
            }
          }

          const nowTs = new Date();
          let effectiveEvalTs = nowTs;
          let offlineLagMinutes = 0;
          if (clientSaleId && input.offlineSoldAt) {
            const parsedOfflineTs = new Date(input.offlineSoldAt);
            if (!Number.isNaN(parsedOfflineTs.getTime())) {
              // Bound offline evaluation clock to at most 72 hours back (prevents 30-day expired promo resurrection, H-7)
              const minAllowed = nowTs.getTime() - 72 * 3_600_000;
              const maxAllowed = nowTs.getTime() + 5 * 60_000;
              const clampedMs = Math.min(
                maxAllowed,
                Math.max(minAllowed, parsedOfflineTs.getTime())
              );
              effectiveEvalTs = new Date(clampedMs);
              offlineLagMinutes = Math.round(
                Math.max(0, nowTs.getTime() - effectiveEvalTs.getTime()) / 60_000
              );
            }
          }

          interface QuotedLineBucket {
            origQty: number;
            remainingQty: number;
            unitPrice: number;
            lineDiscount: number;
          }
          let approvedQuotationBuckets: Map<string, QuotedLineBucket[]> | null = null;
          let rawQuoteOverallDiscount = 0;
          let origQuoteNetSubtotal = 0;

          if (quotationId) {
            const approvedQuote = await tx.quotation.findFirst({
              where: {
                id: quotationId,
                storeId: user.storeId,
                status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] },
                createdAt: { lte: effectiveEvalTs },
                validUntil: { gte: effectiveEvalTs },
              },
              select: {
                id: true,
                discountAmount: true,
                items: {
                  select: {
                    productId: true,
                    quantity: true,
                    unitFactor: true,
                    unitPrice: true,
                    discount: true,
                  },
                },
              },
            });
            if (!approvedQuote) {
              throw new ApiError(
                'Quotation is expired, cancelled, or already converted to a sale',
                409
              );
            }
            rawQuoteOverallDiscount = roundMmk(toNumber(approvedQuote.discountAmount));
            approvedQuotationBuckets = new Map<string, QuotedLineBucket[]>();
            for (const qItem of approvedQuote.items) {
              const qKey = `${qItem.productId}:${roundQuantity(toNumber(qItem.unitFactor))}`;
              const origQty = roundQuantity(toNumber(qItem.quantity));
              const qUnitPrice = roundMmk(toNumber(qItem.unitPrice));
              const qLineDiscount = roundMmk(toNumber(qItem.discount));
              origQuoteNetSubtotal += Math.max(
                0,
                roundMmk(qUnitPrice * origQty) - qLineDiscount
              );
              const list = approvedQuotationBuckets.get(qKey) ?? [];
              list.push({
                origQty,
                remainingQty: origQty,
                unitPrice: qUnitPrice,
                lineDiscount: qLineDiscount,
              });
              approvedQuotationBuckets.set(qKey, list);
            }
          }

          let subtotal = 0;
          let totalDiscount = 0;
          let matchedQuoteLines = 0;
          let matchedQuoteNetSubtotal = 0;
          const stockDeductions = new Map<string, number>();
          const priceOverrides: Array<{
            productId: string;
            productName: string;
            unit: string;
            catalogPrice: number;
            overridePrice: number;
            costPrice: number;
            belowCost: boolean;
          }> = [];
          const manualItemDiscounts: Array<{
            productId: string;
            productName: string;
            discount: number;
          }> = [];
          const saleItemsData: Array<{
            productId: string;
            quantity: number;
            unitName: string | null;
            unitFactor: number;
            unitPrice: number;
            costPrice: number;
            discount: number;
            total: number;
          }> = [];

          for (const item of items) {
            const product = productMap.get(item.productId);
            if (!product) {
              throw new ApiError(`Product not found: ${item.productId}`, 400);
            }
            if (!product.isActive) {
              throw new ApiError(`Product is inactive: ${product.name}`, 400);
            }

            let unitName: string | null = null;
            let unitFactor = 1;
            let catalogPrice = toNumber(product.sellingPrice);
            let effectiveCost = toNumber(product.costPrice);

            if (item.productUnitId) {
              const matchedUnit = product.productUnits.find((u) => u.id === item.productUnitId);
              if (!matchedUnit) {
                throw new ApiError(
                  `Invalid packaging unit selected for ${product.name}`,
                  400
                );
              }
              unitName = matchedUnit.unitName;
              unitFactor = roundQuantity(toNumber(matchedUnit.conversionFactor));
              catalogPrice = toNumber(matchedUnit.sellingPrice);
              effectiveCost = roundMoney(toNumber(product.costPrice) * unitFactor);
            }

            const activeUnitLabel = unitName ?? product.unit;
            const qty = roundQuantity(item.quantity);
            if (!isFractionalUnit(activeUnitLabel) && !Number.isInteger(qty)) {
              throw new ApiError(
                `Fractional quantity (${qty}) is not allowed for unit '${activeUnitLabel}' on ${product.name}`,
                400
              );
            }

            const sellingPrice =
              item.unitPrice !== undefined ? roundMmk(item.unitPrice) : roundMmk(catalogPrice);
            const quoteKey = `${product.id}:${roundQuantity(unitFactor)}`;
            let matchesApprovedQuotePrice = false;
            let allowedQuoteLineDisc = 0;
            const matchingBucket = approvedQuotationBuckets
              ?.get(quoteKey)
              ?.find((b) => b.unitPrice === sellingPrice && b.remainingQty >= qty - 1e-6);
            if (matchingBucket) {
              matchesApprovedQuotePrice = true;
              allowedQuoteLineDisc =
                matchingBucket.origQty > 0
                  ? roundMmk((matchingBucket.lineDiscount * qty) / matchingBucket.origQty)
                  : 0;
              matchingBucket.remainingQty = roundQuantity(
                Math.max(0, matchingBucket.remainingQty - qty)
              );
            }

            if (sellingPrice !== roundMmk(catalogPrice) && !matchesApprovedQuotePrice) {
              if (!canOverridePrice) {
                throw new ApiError(
                  'Your role does not permit custom POS unit price overrides',
                  403,
                  'CAPABILITY_DENIED'
                );
              }
              priceOverrides.push({
                productId: product.id,
                productName: product.name,
                unit: activeUnitLabel,
                catalogPrice: roundMmk(catalogPrice),
                overridePrice: sellingPrice,
                costPrice: effectiveCost,
                belowCost: effectiveCost > 0 && sellingPrice < effectiveCost,
              });
            }

            if ((item.discount || 0) < 0) {
              throw new ApiError('Discount cannot be negative', 400);
            }
            const requestedLineDisc = roundMmk(item.discount || 0);
            if (requestedLineDisc > allowedQuoteLineDisc && !canOverridePrice) {
              throw new ApiError(
                'Your role does not permit manual POS line-item discounts',
                403,
                'CAPABILITY_DENIED'
              );
            }
            const { gross: itemSubtotal, discount: itemDiscount, total: itemTotal } =
              calculateLineAmounts(sellingPrice, qty, item.discount || 0);
            if (matchesApprovedQuotePrice) {
              matchedQuoteLines += 1;
              matchedQuoteNetSubtotal += Math.max(
                0,
                itemSubtotal - Math.min(itemDiscount, allowedQuoteLineDisc)
              );
            }
            if (itemDiscount > allowedQuoteLineDisc) {
              manualItemDiscounts.push({
                productId: product.id,
                productName: product.name,
                discount: roundMmk(itemDiscount - allowedQuoteLineDisc),
              });
            }

            subtotal = roundMmk(subtotal + itemSubtotal);
            totalDiscount = roundMmk(totalDiscount + itemDiscount);

            saleItemsData.push({
              productId: item.productId,
              quantity: qty,
              unitName,
              unitFactor,
              unitPrice: sellingPrice,
              costPrice: effectiveCost,
              discount: itemDiscount,
              total: itemTotal,
            });
            const baseStockQty = roundQuantity(qty * unitFactor);
            stockDeductions.set(
              item.productId,
              roundQuantity((stockDeductions.get(item.productId) ?? 0) + baseStockQty)
            );
          }

          if (quotationId && matchedQuoteLines === 0) {
            throw new ApiError(
              'Cart does not contain any items matching the attached quotation',
              400,
              'QUOTATION_MISMATCH'
            );
          }
          const approvedQuotationDiscount =
            quotationId && origQuoteNetSubtotal > 0
              ? roundMmk(
                  rawQuoteOverallDiscount *
                    Math.min(1, matchedQuoteNetSubtotal / origQuoteNetSubtotal)
                )
              : 0;

          const totalItemDiscount = totalDiscount;
          const maxRemainingAfterItem = Math.max(0, subtotal - totalItemDiscount);
          const cartDiscountAmount = roundMmk(Math.min(cartDiscount || 0, maxRemainingAfterItem));
          if (cartDiscountAmount > approvedQuotationDiscount && !canOverridePrice) {
            throw new ApiError(
              'Your role does not permit manual POS cart discounts',
              403,
              'CAPABILITY_DENIED'
            );
          }
          const maxRemainingAfterCart = Math.max(0, maxRemainingAfterItem - cartDiscountAmount);

          // Server-side Best Single Promotion evaluation (integer MMK rounding)
          // Skip automatic store-wide promotions on proforma quotation conversions unless an explicit promo code is entered (M-12)
          const hasExplicitPromoCode = Boolean(promotionCode && promotionCode.trim().length > 0);
          const effectiveSkipPromos =
            Boolean(skipAutoPromotions) || (Boolean(quotationId) && !hasExplicitPromoCode);

          const activePromosRaw =
            effectiveSkipPromos || !user.store.planFeatures.promotions
              ? []
              : await tx.promotion.findMany({
                  where: {
                    storeId: user.storeId,
                    isActive: true,
                    startDate: { lte: effectiveEvalTs },
                    endDate: { gte: effectiveEvalTs },
                  },
                });
          const evaluablePromos: EvaluablePromotion[] = activePromosRaw.map((p) => ({
            id: p.id,
            name: p.name,
            nameMm: p.nameMm,
            code: p.code,
            type: p.type as EvaluablePromotion['type'],
            discountValue: toNumber(p.discountValue),
            minSpend: p.minSpend !== null ? toNumber(p.minSpend) : null,
            buyQty: p.buyQty,
            getQty: p.getQty,
            categoryId: p.categoryId,
            productId: p.productId,
            startDate: p.startDate,
            endDate: p.endDate,
            usageLimit: p.usageLimit,
            usedCount: p.usedCount,
            isActive: p.isActive,
          }));
          const promoLines = saleItemsData.map((si) => ({
            productId: si.productId,
            categoryId: productMap.get(si.productId)?.categoryId ?? null,
            quantity: si.quantity,
            unitPrice: si.unitPrice,
            lineTotal: si.total,
          }));
          const promoEval = effectiveSkipPromos
            ? { best: null, codeError: null }
            : evaluateBestPromotion(
                promoLines,
                evaluablePromos,
                promotionCode,
                effectiveEvalTs,
                cartDiscountAmount
              );
          const appliedPromoCandidate = promoEval.best?.promotion ?? null;
          const promotionDiscount = appliedPromoCandidate
            ? roundMmk(Math.min(promoEval.best!.discountAmount, maxRemainingAfterCart))
            : 0;
          const appliedPromo = promotionDiscount > 0 ? appliedPromoCandidate : null;

          const maxRemainingAfterPromo = Math.max(0, maxRemainingAfterCart - promotionDiscount);
          // Clamp redeemed points to what can actually produce discount so excess points are never burned
          const effectivePointsRedeemed =
            pointsRedeemed > 0 && loyaltyRedeemRate > 0
              ? Math.min(pointsRedeemed, Math.floor(maxRemainingAfterPromo / loyaltyRedeemRate))
              : 0;
          const rawLoyaltyDiscount =
            effectivePointsRedeemed > 0 ? roundMmk(effectivePointsRedeemed * loyaltyRedeemRate) : 0;

          const orderTotals = calculateOrderTotals({
            subtotal,
            itemDiscountTotal: totalItemDiscount,
            cartDiscount: cartDiscountAmount,
            promotionDiscount,
            loyaltyDiscount: rawLoyaltyDiscount,
            taxRate,
          });
          const effectiveDiscount = orderTotals.effectiveDiscount;
          const taxAmount = orderTotals.taxAmount;
          const totalAmount = orderTotals.totalAmount;

          if (
            input.expectedTotalAmount !== undefined &&
            Math.abs(roundMmk(input.expectedTotalAmount) - totalAmount) > 0
          ) {
            throw new ApiError(
              `Order total changed to ${totalAmount} K (submitted ${roundMmk(input.expectedTotalAmount)} K). Please verify total and retry.`,
              409,
              'ORDER_TOTAL_CHANGED'
            );
          }

          const normalizedLegs: Array<{
            method: 'CASH' | 'CARD' | 'MOBILE_BANKING' | 'CREDIT';
            amount: number;
            reference: string | null;
          }> = [];

          let finalPaid = 0;
          let dueAmount = 0;
          let changeAmount = 0;

          if (paymentMethod === 'SPLIT') {
            if (!inputPayments || inputPayments.length === 0) {
              throw new ApiError('Split payment requires payment legs', 400);
            }
            let nonCreditSum = 0;
            let creditSum = 0;
            let cashSum = 0;

            for (const leg of inputPayments) {
              const amt = roundMmk(leg.amount);
              const ref = leg.reference?.trim() || null;
              if ((leg.method === 'CARD' || leg.method === 'MOBILE_BANKING') && !ref) {
                throw new ApiError(`Payment reference is required for ${leg.method} leg`, 400);
              }
              if (leg.method === 'CREDIT') {
                creditSum = roundMmk(creditSum + amt);
              } else {
                nonCreditSum = roundMmk(nonCreditSum + amt);
                if (leg.method === 'CASH') {
                  cashSum = roundMmk(cashSum + amt);
                }
              }
              normalizedLegs.push({ method: leg.method, amount: amt, reference: ref });
            }

            const totalCovered = roundMmk(nonCreditSum + creditSum);
            if (totalCovered < totalAmount) {
              throw new ApiError(
                `Split payments (${totalCovered}) do not cover total (${totalAmount})`,
                400
              );
            }
            const excess = roundMmk(totalCovered - totalAmount);
            if (excess > cashSum) {
              throw new ApiError('Non-cash split payment legs cannot exceed the sale total', 400);
            }
            changeAmount = excess;
            finalPaid = nonCreditSum;
            dueAmount = creditSum;
          } else if (paymentMethod === 'CREDIT') {
            if (!customerRecord) {
              throw new ApiError('Customer is required for credit sales', 400);
            }
            const upfrontCash = roundMmk(Math.min(paidAmount || 0, totalAmount));
            finalPaid = upfrontCash;
            dueAmount = roundMmk(totalAmount - upfrontCash);
            changeAmount = 0;
            if (upfrontCash > 0) {
              normalizedLegs.push({ method: 'CASH', amount: upfrontCash, reference: null });
            }
            if (dueAmount > 0) {
              normalizedLegs.push({
                method: 'CREDIT',
                amount: dueAmount,
                reference: cleanPaymentReference,
              });
            }
          } else if (paymentMethod === 'CASH') {
            const tendered = roundMmk(paidAmount);
            if (tendered < totalAmount) {
              throw new ApiError(
                `Insufficient payment. Total: ${totalAmount}, Paid: ${tendered}`,
                400
              );
            }
            finalPaid = tendered;
            changeAmount = roundMmk(tendered - totalAmount);
            dueAmount = 0;
            normalizedLegs.push({ method: 'CASH', amount: totalAmount, reference: null });
          } else {
            if (!cleanPaymentReference) {
              throw new ApiError('Payment reference is required for non-cash payments', 400);
            }
            // Reject stale checkout totals (e.g., if a limited promotion expired mid-checkout)
            if (Math.abs(roundMmk(paidAmount) - totalAmount) > 0) {
              throw new ApiError(
                `Order total changed to ${totalAmount} K (submitted ${roundMmk(paidAmount)} K). Please verify total and retry.`,
                409
              );
            }
            finalPaid = totalAmount;
            changeAmount = 0;
            dueAmount = 0;
            normalizedLegs.push({
              method: paymentMethod,
              amount: totalAmount,
              reference: cleanPaymentReference,
            });
          }

          if (dueAmount > 0) {
            assertPlanFeature(user.store.planFeatures, 'creditLedger');
            if (!customerRecord) {
              throw new ApiError('Customer is required when recording credit balance', 400);
            }
            if (
              customerRecord.creditLimit !== null &&
              customerRecord.creditLimit > 0 &&
              roundMmk(customerRecord.creditBalance + dueAmount) > customerRecord.creditLimit
            ) {
              throw new ApiError(
                `Credit limit exceeded. Limit: ${customerRecord.creditLimit}, Current balance: ${customerRecord.creditBalance}, New credit: ${dueAmount}`,
                400
              );
            }
          }

          const grossCashLegs = normalizedLegs
            .filter((l) => l.method === 'CASH')
            .reduce((sum, l) => roundMmk(sum + l.amount), 0);
          const netCashCollected =
            paymentMethod === 'SPLIT'
              ? roundMmk(Math.max(0, grossCashLegs - changeAmount))
              : grossCashLegs;

          const openShift =
            netCashCollected > 0
              ? await tx.shift.findFirst({
                  where: { storeId: user.storeId, userId: user.id, status: 'OPEN' },
                  select: { id: true },
                  orderBy: { openedAt: 'desc' },
                })
              : null;

          if (netCashCollected > 0) {
            if (!openShift) {
              throw new ApiError('Open a cashier shift before recording a cash sale', 409);
            }
            const lockedShift = await tx.$queryRaw<Array<{ status: string }>>`
              SELECT "status" FROM "Shift" WHERE "id" = ${openShift.id} AND "storeId" = ${user.storeId} FOR UPDATE
            `;
            if (!lockedShift[0] || lockedShift[0].status !== 'OPEN') {
              throw new ApiError('Open a cashier shift before recording a cash sale', 409);
            }
          }

          const stockMovementsData: Array<{
            productId: string;
            quantity: number;
            previousStock: number;
            newStock: number;
          }> = [];

          // Update Products in deterministic sorted productId order to prevent AB-BA lock deadlocks
          const sortedDeductions = Array.from(stockDeductions.entries()).sort(([a], [b]) =>
            a.localeCompare(b)
          );
          for (const [productId, quantity] of sortedDeductions) {
            const result = await tx.product.updateMany({
              where: {
                id: productId,
                storeId: user.storeId,
                stockQuantity: { gte: quantity },
              },
              data: {
                stockQuantity: { decrement: quantity },
              },
            });
            if (result.count === 0) {
              const currentProduct =
                (await tx.product.findFirst({
                  where: { id: productId, storeId: user.storeId },
                  select: { name: true, stockQuantity: true },
                })) ?? productMap.get(productId);
              throw new ApiError(
                `Insufficient stock for ${currentProduct?.name ?? 'product'}. Available: ${toNumber(currentProduct?.stockQuantity)}`,
                409
              );
            }

            const updatedProduct = await tx.product.findFirst({
              where: { id: productId, storeId: user.storeId },
              select: { stockQuantity: true },
            });
            const newStock = roundQuantity(toNumber(updatedProduct?.stockQuantity));
            stockMovementsData.push({
              productId,
              quantity,
              previousStock: roundQuantity(newStock + quantity),
              newStock,
            });
          }

          // Atomic Promotion usageLimit claim inside transaction (prevents TOCTOU overshoot)
          if (appliedPromo) {
            if (appliedPromo.usageLimit !== null && appliedPromo.usageLimit !== undefined) {
              const claimed = await tx.promotion.updateMany({
                where: {
                  id: appliedPromo.id,
                  storeId: user.storeId,
                  isActive: true,
                  usedCount: { lt: appliedPromo.usageLimit },
                },
                data: { usedCount: { increment: 1 } },
              });
              if (claimed.count === 0) {
                throw new ApiError(
                  `Promotion "${appliedPromo.name}" has reached its usage limit. Please review total and retry.`,
                  409
                );
              }
            } else {
              await tx.promotion.updateMany({
                where: { id: appliedPromo.id, storeId: user.storeId },
                data: { usedCount: { increment: 1 } },
              });
            }
          }

          const pointsEarned =
            customerRecord && loyaltyEnabled
              ? Math.floor(Math.max(0, totalAmount - dueAmount) / loyaltyEarnRate)
              : 0;

          // Compute paymentStatus from NET paid (after change) rather than gross tendered
          const netPaidAtCheckout = roundMmk(Math.max(0, finalPaid - changeAmount));
          const paymentStatus =
            dueAmount > 0 ? (netPaidAtCheckout > 0 ? 'PARTIAL' : 'PENDING') : 'PAID';

          // Allocate change sequentially across CASH split legs so multiple CASH legs never double-subtract change
          let remainingSplitChange = paymentMethod === 'SPLIT' ? changeAmount : 0;
          const persistedPayments = normalizedLegs
            .map((leg) => {
              let netAmount = leg.amount;
              if (paymentMethod === 'SPLIT' && leg.method === 'CASH' && remainingSplitChange > 0) {
                const deducted = Math.min(leg.amount, remainingSplitChange);
                netAmount = roundMmk(leg.amount - deducted);
                remainingSplitChange = roundMmk(remainingSplitChange - deducted);
              }
              return {
                storeId: user.storeId,
                customerId: customerId || null,
                userId: user.id,
                shiftId: leg.method === 'CASH' ? openShift?.id ?? null : null,
                method: leg.method,
                amount: netAmount,
                reference: leg.reference,
                type: 'CHECKOUT' as const,
              };
            })
            .filter((leg) => leg.amount > 0);

          const newSale = await tx.sale.create({
            data: {
              storeId: user.storeId,
              invoiceNumber,
              clientSaleId: clientSaleId || null,
              customerId: customerId || null,
              userId: user.id,
              subtotal,
              discountAmount: effectiveDiscount,
              taxAmount,
              totalAmount,
              paidAmount: finalPaid,
              dueAmount,
              changeAmount,
              pointsEarned,
              pointsRedeemed: effectivePointsRedeemed,
              promotionId: appliedPromo?.id ?? null,
              promotionCode: appliedPromo?.code ?? null,
              promotionDiscount,
              paymentMethod,
              paymentStatus,
              paymentReference: cleanPaymentReference,
              paymentProviderResponse: null,
              notes: notes || null,
              status: 'COMPLETED',
              items: {
                create: saleItemsData.map((item) => ({
                  productId: item.productId,
                  quantity: item.quantity,
                  unitName: item.unitName,
                  unitFactor: item.unitFactor,
                  unitPrice: item.unitPrice,
                  costPrice: item.costPrice,
                  discount: item.discount,
                  total: item.total,
                })),
              },
              payments: {
                create: persistedPayments,
              },
            },
            include: saleResponseInclude,
          });

          for (const movement of stockMovementsData) {
            await tx.stockMovement.create({
              data: {
                storeId: user.storeId,
                productId: movement.productId,
                userId: user.id,
                saleId: newSale.id,
                quantity: movement.quantity,
                type: 'OUT',
                reason: `Sale: ${invoiceNumber}`,
                previousStock: movement.previousStock,
                newStock: movement.newStock,
              },
            });
          }

          if (customerRecord) {
            const netPointsDelta = pointsEarned - effectivePointsRedeemed;
            await tx.customer.update({
              where: { id: customerRecord.id },
              data: {
                totalPurchases: { increment: totalAmount },
                ...(dueAmount > 0 && { creditBalance: { increment: dueAmount } }),
                ...(netPointsDelta !== 0 && { loyaltyPoints: { increment: netPointsDelta } }),
              },
            });
          }

          if (netCashCollected > 0 && openShift) {
            await tx.cashDrawerMovement.create({
              data: {
                storeId: user.storeId,
                shiftId: openShift.id,
                saleId: newSale.id,
                userId: user.id,
                type: 'CASH_SALE',
                amount: netCashCollected,
                reason: `Sale: ${invoiceNumber}`,
              },
            });
          }

          if (quotationId) {
            const converted = await tx.quotation.updateMany({
              where: {
                id: quotationId,
                storeId: user.storeId,
                status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] },
                createdAt: { lte: effectiveEvalTs },
                validUntil: { gte: effectiveEvalTs },
              },
              data: { status: 'CONVERTED', convertedSaleId: newSale.id },
            });
            if (converted.count === 0) {
              throw new ApiError(
                'Quotation is expired, cancelled, or already converted to a sale',
                409
              );
            }
          }

          if (offlineLagMinutes > 15) {
            await logAudit(
              {
                storeId: user.storeId,
                userId: user.id,
                action: 'OFFLINE_SALE_SYNCED',
                entityType: 'SALE',
                entityId: newSale.id,
                summary: `Delayed offline sale synced (${offlineLagMinutes}m lag): ${invoiceNumber}`,
                metadata: {
                  invoiceNumber,
                  offlineSoldAt: effectiveEvalTs.toISOString(),
                  offlineLagMinutes,
                  totalAmount: newSale.totalAmount.toString(),
                },
              },
              tx
            );
          }

          const manualCartDiscount = Math.max(0, cartDiscountAmount - approvedQuotationDiscount);
          if (
            priceOverrides.length > 0 ||
            manualItemDiscounts.length > 0 ||
            manualCartDiscount > 0
          ) {
            await logAudit(
              {
                storeId: user.storeId,
                userId: user.id,
                action: 'PRICE_OVERRIDE',
                entityType: 'SALE',
                entityId: newSale.id,
                summary: `POS price/discount override on ${invoiceNumber} (${priceOverrides.length} price, ${manualItemDiscounts.length} item disc, ${manualCartDiscount} K cart disc)`,
                metadata: {
                  invoiceNumber,
                  overrides: priceOverrides,
                  manualItemDiscounts,
                  manualCartDiscount,
                },
              },
              tx
            );
          }

          return newSale;
        },
        { maxWait: 10000, timeout: 15000 }
      );

      return { sale: stripSaleCostFields(serializePrismaData(sale), canViewCost), created: true };
    } catch (e: unknown) {
      if (isUniqueConstraintError(e)) {
        if (clientSaleId) {
          const existingSale = await findExistingSaleByClientSaleId(user.storeId, clientSaleId);
          if (existingSale) {
            if (existingSale.userId !== user.id) {
              throw new ApiError(
                'Idempotency key belongs to another staff member',
                409,
                'CLIENT_SALE_ID_CONFLICT'
              );
            }
            return { sale: stripSaleCostFields(serializePrismaData(existingSale), canViewCost), created: false };
          }
        }
        lastError = e;
        continue;
      }
      throw e;
    }
  }

  console.error('Invoice generation failed after retries:', lastError);
  throw new ApiError('Failed to generate unique invoice number. Please try again.', 500);
}

export async function refundOrVoidSale(
  id: string,
  input: UpdateSaleStatusInput,
  user: AuthUser
) {
  const { status: requestedStatus, reason, refundMethod, items: requestedItems } = input;
  const canViewCost = hasCapability(
    user.store.permissions,
    'viewCostAndProfit',
    user.store.isOwner
  );
  const canOverrideShift = canOverrideOtherShifts(
    user.store.permissions,
    user.store.isOwner,
    user.store.roleSystemKey
  );

  if (
    requestedStatus === 'PARTIALLY_REFUNDED' &&
    (!Array.isArray(requestedItems) || requestedItems.length === 0)
  ) {
    throw new ApiError('Partial refund requires at least one item to refund', 400);
  }

  const updatedSale = await prisma.$transaction(
    async (tx) => {
      // Acquire Customer row lock BEFORE Sale/Product locks to match createSale & repayCustomerDebt
      // lock order (Customer -> Sale -> sorted Product IDs) and eliminate AB-BA deadlock hazards.
      const saleMeta = await tx.sale.findFirst({
        where: { id, storeId: user.storeId },
        select: { id: true, customerId: true },
      });
      if (!saleMeta) {
        throw new ApiError('Sale not found', 404);
      }
      if (saleMeta.customerId) {
        await tx.$executeRaw`SELECT 1 FROM "Customer" WHERE "id" = ${saleMeta.customerId} AND "storeId" = ${user.storeId} FOR UPDATE`;
      }
      // Lock the Sale row to serialize concurrent partial refunds / voids
      await tx.$executeRaw`SELECT 1 FROM "Sale" WHERE "id" = ${id} AND "storeId" = ${user.storeId} FOR UPDATE`;

      const existingSale = await tx.sale.findFirst({
        where: { id, storeId: user.storeId },
        include: {
          items: {
            include: {
              product: { select: { unit: true, name: true } },
            },
          },
          payments: true,
          adjustments: {
            select: { amount: true, paymentMethod: true },
          },
          cashDrawerMovements: {
            select: { shiftId: true, type: true, amount: true },
          },
        },
      });

      if (!existingSale) {
        throw new ApiError('Sale not found', 404);
      }

      if (existingSale.status === 'REFUNDED' || existingSale.status === 'VOIDED') {
        throw new ApiError(
          `Cannot ${requestedStatus.toLowerCase()} — sale is already ${existingSale.status}`,
          409
        );
      }
      if (requestedStatus === 'VOIDED' && existingSale.status !== 'COMPLETED') {
        throw new ApiError(
          `Cannot void sale — sale status is ${existingSale.status}. Use Refund for partially refunded sales.`,
          409
        );
      }

      const isPartialRequest =
        Array.isArray(requestedItems) &&
        requestedItems.length > 0 &&
        requestedStatus !== 'VOIDED';
      const refundLines: Array<{
        saleItem: (typeof existingSale.items)[number];
        refundQty: number;
        lineRefundAmount: number;
      }> = [];

      if (isPartialRequest) {
        const itemMap = new Map(existingSale.items.map((i) => [i.id, i]));
        // Aggregate duplicate saleItemId entries to prevent double-refund / phantom stock exploit
        const aggregatedReq = new Map<string, number>();
        for (const reqItem of requestedItems!) {
          const prev = aggregatedReq.get(reqItem.saleItemId) ?? 0;
          aggregatedReq.set(reqItem.saleItemId, roundQuantity(prev + roundQuantity(reqItem.quantity)));
        }

        for (const [saleItemId, reqQty] of aggregatedReq) {
          const saleItem = itemMap.get(saleItemId);
          if (!saleItem) {
            throw new ApiError(`Sale item not found: ${saleItemId}`, 400);
          }
          const activeUnitLabel = saleItem.unitName ?? saleItem.product.unit;
          if (!isFractionalUnit(activeUnitLabel) && !Number.isInteger(reqQty)) {
            throw new ApiError(
              `Fractional refund quantity (${reqQty}) is not allowed for unit '${activeUnitLabel}' on ${saleItem.product.name}`,
              400
            );
          }
          const origQty = toNumber(saleItem.quantity);
          const alreadyRefunded = toNumber(saleItem.refundedQuantity);
          const remainingQty = roundQuantity(origQty - alreadyRefunded);
          if (reqQty <= 0 || reqQty > remainingQty) {
            throw new ApiError(
              `Invalid refund quantity (${reqQty}) for item. Remaining refundable: ${remainingQty}`,
              400
            );
          }
          const unitEffective =
            origQty > 0 ? toNumber(saleItem.total) / origQty : toNumber(saleItem.unitPrice);
          const lineRefundAmount = roundMmk(unitEffective * reqQty);
          refundLines.push({ saleItem, refundQty: reqQty, lineRefundAmount });
        }
      } else {
        for (const saleItem of existingSale.items) {
          const origQty = toNumber(saleItem.quantity);
          const alreadyRefunded = toNumber(saleItem.refundedQuantity);
          const remainingQty = roundQuantity(origQty - alreadyRefunded);
          if (remainingQty > 0) {
            const unitEffective =
              origQty > 0 ? toNumber(saleItem.total) / origQty : toNumber(saleItem.unitPrice);
            const lineRefundAmount = roundMmk(unitEffective * remainingQty);
            refundLines.push({ saleItem, refundQty: remainingQty, lineRefundAmount });
          }
        }
      }

      if (refundLines.length === 0) {
        throw new ApiError('No refundable items remaining on this sale', 400);
      }

      const refundQtyByItemId = new Map(refundLines.map((l) => [l.saleItem.id, l.refundQty]));
      const allItemsFullyRefunded = existingSale.items.every((item) => {
        const nextRefunded = roundQuantity(
          toNumber(item.refundedQuantity) + (refundQtyByItemId.get(item.id) ?? 0)
        );
        return nextRefunded >= roundQuantity(toNumber(item.quantity));
      });

      const finalStatus =
        requestedStatus === 'VOIDED'
          ? 'VOIDED'
          : allItemsFullyRefunded
            ? 'REFUNDED'
            : 'PARTIALLY_REFUNDED';

      const currentSaleSubtotal = existingSale.items.reduce((sum, i) => {
        const rem = Math.max(0, toNumber(i.quantity) - toNumber(i.refundedQuantity));
        const orig = toNumber(i.quantity);
        return sum + (orig > 0 ? (toNumber(i.total) * rem) / orig : 0);
      }, 0);
      const rawLinesRefund = refundLines.reduce((sum, l) => sum + l.lineRefundAmount, 0);
      const saleTotalNumber = roundMmk(toNumber(existingSale.totalAmount));
      const refundAmount = allItemsFullyRefunded
        ? saleTotalNumber
        : currentSaleSubtotal > 0
          ? roundMmk(
              Math.min(saleTotalNumber, (rawLinesRefund / currentSaleSubtotal) * saleTotalNumber)
            )
          : roundMmk(Math.min(saleTotalNumber, rawLinesRefund));

      const currentDue = roundMmk(toNumber(existingSale.dueAmount));
      const priorCashDrawerRefunds = roundMmk(
        existingSale.cashDrawerMovements
          .filter((m) => m.type === 'REFUND' || m.type === 'VOID')
          .reduce((sum, m) => sum + Math.abs(toNumber(m.amount)), 0)
      );

      // Compute exact debt reduction, cash drawer outflow, and adjustment channel across
      // checkout tender legs AND sale-linked DEBT_REPAYMENT records.
      const settlement = computeRefundSettlement({
        salePaymentMethod: existingSale.paymentMethod,
        refundMethod,
        refundAmount,
        currentDue,
        payments: existingSale.payments.map((p) => ({
          method: p.method,
          amount: toNumber(p.amount),
          type: p.type,
        })),
        priorCashDrawerRefunds,
        priorAdjustments: existingSale.adjustments.map((a) => ({
          amount: toNumber(a.amount),
          paymentMethod: a.paymentMethod,
        })),
      });

      if (settlement.requiresExplicitRefundMethod) {
        throw new ApiError(
          `This credit sale has ${settlement.untrackedRepaidAmount} K already repaid without a linked payment channel. Select an explicit refund method (Cash, Mobile Banking, or Card) so the customer refund is recorded accurately.`,
          409,
          'REPAID_CREDIT_REFUND_METHOD_REQUIRED'
        );
      }

      const { debtReduction, cashRefundOut, adjustmentPaymentMethod } = settlement;

      let targetShiftId: string | null = null;
      if (cashRefundOut > 0) {
        const ownOpenShift = await tx.shift.findFirst({
          where: { storeId: user.storeId, userId: user.id, status: 'OPEN' },
          select: { id: true },
          orderBy: { openedAt: 'desc' },
        });
        const openShift =
          ownOpenShift ??
          (canOverrideShift
            ? (await tx.shift.findFirst({
                where: { storeId: user.storeId, userId: existingSale.userId, status: 'OPEN' },
                select: { id: true },
                orderBy: { openedAt: 'desc' },
              })) ??
              (await tx.shift.findFirst({
                where: { storeId: user.storeId, status: 'OPEN' },
                select: { id: true },
                orderBy: { openedAt: 'desc' },
              }))
            : null);

        if (!openShift) {
          throw new ApiError(
            'Open your own cash drawer shift before processing a cash refund/void',
            409
          );
        }
        await tx.$executeRaw`
          SELECT 1 FROM "Shift" WHERE "id" = ${openShift.id} AND "storeId" = ${user.storeId} FOR UPDATE
        `;
        const shiftWithMovements = await tx.shift.findFirst({
          where: { id: openShift.id, storeId: user.storeId },
          include: {
            cashDrawerMovements: {
              select: { type: true, amount: true },
            },
          },
        });
        if (!shiftWithMovements || shiftWithMovements.status !== 'OPEN') {
          throw new ApiError(
            'Open your own cash drawer shift before processing a cash refund/void',
            409
          );
        }
        const drawerSummary = summarizeShiftCash(
          shiftWithMovements.openingCash,
          shiftWithMovements.cashDrawerMovements
        );
        if (cashRefundOut > drawerSummary.expectedCash) {
          throw new ApiError(
            `Cash refund (${cashRefundOut} K) exceeds available cash in drawer (${drawerSummary.expectedCash} K). Record a Paid-In first or use Original Payment Method.`,
            409,
            'INSUFFICIENT_DRAWER_CASH'
          );
        }
        targetShiftId = shiftWithMovements.id;
      }

      const updatedNotes = existingSale.notes
        ? `${existingSale.notes} | [${finalStatus} by ${user.name}] ${reason}`
        : `[${finalStatus} by ${user.name}] ${reason}`;

      const originalSaleTotal = roundMmk(
        Math.max(
          0,
          toNumber(existingSale.subtotal) -
            toNumber(existingSale.discountAmount) +
            toNumber(existingSale.taxAmount)
        )
      );
      const newTotalAmount =
        finalStatus === 'PARTIALLY_REFUNDED'
          ? roundMmk(Math.max(0, saleTotalNumber - refundAmount))
          : originalSaleTotal;
      const nextDue = roundMmk(Math.max(0, currentDue - debtReduction));

      // Compute proportional loyalty point reversals and decrement remaining reversible points on Sale
      const refundRatio =
        saleTotalNumber > 0
          ? Math.min(1, refundAmount / saleTotalNumber)
          : allItemsFullyRefunded
            ? 1
            : currentSaleSubtotal > 0
              ? Math.min(1, rawLinesRefund / currentSaleSubtotal)
              : 0;
      const pointsEarnedToReverse =
        existingSale.customerId && existingSale.pointsEarned > 0
          ? allItemsFullyRefunded || finalStatus === 'VOIDED'
            ? existingSale.pointsEarned
            : Math.min(existingSale.pointsEarned, Math.floor(existingSale.pointsEarned * refundRatio))
          : 0;
      const pointsRedeemedToRestore =
        existingSale.customerId && existingSale.pointsRedeemed > 0
          ? allItemsFullyRefunded || finalStatus === 'VOIDED'
            ? existingSale.pointsRedeemed
            : Math.min(
                existingSale.pointsRedeemed,
                Math.floor(existingSale.pointsRedeemed * refundRatio)
              )
          : 0;

      const nextPaymentStatus =
        finalStatus === 'REFUNDED' || finalStatus === 'VOIDED'
          ? 'REVERSED'
          : nextDue <= 0
            ? 'PAID'
            : existingSale.paymentStatus;

      await tx.sale.update({
        where: { id },
        data: {
          status: finalStatus,
          totalAmount: newTotalAmount,
          dueAmount: nextDue,
          paymentStatus: nextPaymentStatus,
          ...(pointsEarnedToReverse > 0 && {
            pointsEarned: Math.max(0, existingSale.pointsEarned - pointsEarnedToReverse),
          }),
          ...(pointsRedeemedToRestore > 0 && {
            pointsRedeemed: Math.max(0, existingSale.pointsRedeemed - pointsRedeemedToRestore),
          }),
          notes: updatedNotes.slice(0, 500),
        },
      });

      await tx.saleAdjustment.create({
        data: {
          storeId: user.storeId,
          saleId: existingSale.id,
          approverUserId: user.id,
          type:
            finalStatus === 'VOIDED'
              ? 'VOID'
              : finalStatus === 'PARTIALLY_REFUNDED'
                ? 'PARTIAL_REFUND'
                : 'REFUND',
          reason,
          amount: refundAmount,
          paymentMethod: adjustmentPaymentMethod,
          paymentReversalStatus: 'COMPLETED',
        },
      });

      // Update Products in deterministic sorted productId order to avoid AB-BA deadlocks
      const sortedRefundLines = [...refundLines].sort((a, b) =>
        a.saleItem.productId.localeCompare(b.saleItem.productId)
      );
      for (const { saleItem, refundQty } of sortedRefundLines) {
        const unitFactor = roundQuantity(toNumber(saleItem.unitFactor ?? 1)) || 1;
        const baseStockRestore = roundQuantity(refundQty * unitFactor);

        await tx.saleItem.update({
          where: { id: saleItem.id },
          data: {
            refundedQuantity: { increment: refundQty },
          },
        });

        await tx.product.update({
          where: { id: saleItem.productId },
          data: {
            stockQuantity: { increment: baseStockRestore },
          },
        });

        const product = await tx.product.findUnique({
          where: { id: saleItem.productId },
          select: { stockQuantity: true },
        });
        const newStock = roundQuantity(toNumber(product?.stockQuantity));

        await tx.stockMovement.create({
          data: {
            storeId: user.storeId,
            productId: saleItem.productId,
            userId: user.id,
            saleId: existingSale.id,
            quantity: baseStockRestore,
            type: 'RETURN',
            reason: `${finalStatus}: ${reason} (Invoice: ${existingSale.invoiceNumber})`,
            previousStock: roundQuantity(newStock - baseStockRestore),
            newStock,
          },
        });
      }

      if (existingSale.customerId) {
        // Customer row is already locked FOR UPDATE at transaction start
        const cust = await tx.customer.findUnique({
          where: { id: existingSale.customerId },
          select: { creditBalance: true, totalPurchases: true, loyaltyPoints: true },
        });
        if (cust) {
          const currentBalance = Math.max(0, toNumber(cust.creditBalance));
          const safeDebtDecrement = roundMmk(Math.min(currentBalance, debtReduction));
          const nextTotalPurchases = roundMmk(Math.max(0, toNumber(cust.totalPurchases) - refundAmount));
          const nextLoyaltyPoints = Math.max(
            0,
            cust.loyaltyPoints - pointsEarnedToReverse + pointsRedeemedToRestore
          );

          await tx.customer.update({
            where: { id: existingSale.customerId },
            data: {
              totalPurchases: nextTotalPurchases,
              creditBalance: roundMmk(Math.max(0, currentBalance - safeDebtDecrement)),
              loyaltyPoints: nextLoyaltyPoints,
            },
          });
        }
      }

      if (cashRefundOut > 0 && targetShiftId) {
        await tx.cashDrawerMovement.create({
          data: {
            storeId: user.storeId,
            shiftId: targetShiftId,
            saleId: existingSale.id,
            userId: user.id,
            type: finalStatus === 'VOIDED' ? 'VOID' : 'REFUND',
            amount: -cashRefundOut,
            reason: `${finalStatus}: ${reason} (Invoice: ${existingSale.invoiceNumber})`,
          },
        });
      }

      // Release Promotion usage slot when an entire sale is voided or fully refunded
      if (
        (finalStatus === 'VOIDED' || finalStatus === 'REFUNDED') &&
        existingSale.promotionId
      ) {
        await tx.promotion.updateMany({
          where: { id: existingSale.promotionId, storeId: user.storeId, usedCount: { gt: 0 } },
          data: { usedCount: { decrement: 1 } },
        });
      }

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action:
            finalStatus === 'VOIDED'
              ? 'SALE_VOID'
              : finalStatus === 'PARTIALLY_REFUNDED'
                ? 'SALE_PARTIAL_REFUND'
                : 'SALE_REFUND',
          entityType: 'SALE',
          entityId: existingSale.id,
          summary: `${finalStatus} ${existingSale.invoiceNumber} — ${refundAmount} K (${reason})`,
          metadata: {
            invoiceNumber: existingSale.invoiceNumber,
            finalStatus,
            refundAmount,
            refundMethod,
            reason,
          },
        },
        tx
      );

      const finalSale = await tx.sale.findUnique({
        where: { id },
        include: {
          items: {
            include: {
              product: {
                select: { id: true, name: true, nameMm: true, sku: true, unit: true },
              },
            },
          },
          payments: true,
          customer: {
            select: { id: true, name: true, phone: true },
          },
          user: {
            select: { id: true, name: true },
          },
        },
      });

      return finalSale;
    },
    { maxWait: 10000, timeout: 15000 }
  );

  return stripSaleCostFields(serializePrismaData(updatedSale), canViewCost);
}
