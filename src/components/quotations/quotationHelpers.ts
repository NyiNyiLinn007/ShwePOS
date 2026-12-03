import { getMyanmarDateKey } from '@/lib/utils';
import type { CartItem, ProductUnit, QuotationDTO } from '@/types';

export interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  loyaltyPoints?: number;
  creditBalance?: number;
  creditLimit?: number | null;
}

export interface ProductOption {
  id: string;
  name: string;
  nameMm: string | null;
  sku: string;
  unit: string;
  categoryId: string;
  imageUrl: string | null;
  costPrice?: number;
  sellingPrice: number;
  stockQuantity: number;
  productUnits: ProductUnit[];
}

export interface DraftQuoteRow {
  productId: string;
  productUnitId: string;
  quantity: string;
  unitPrice: string;
  discount: string;
}

export interface QuotationCartBuildResult {
  cartItems: CartItem[];
  skippedInactive: string[];
  brokenUnits: string[];
  insufficientStock: string[];
  matchedCustomer: CustomerOption | null;
}

export function defaultValidDate(): string {
  return getMyanmarDateKey(new Date(Date.now() + 7 * 86400_000));
}

export function isQuotationExpired(q: QuotationDTO): boolean {
  return (
    q.status === 'EXPIRED' ||
    (q.status !== 'CONVERTED' &&
      q.status !== 'CANCELLED' &&
      new Date(q.validUntil).getTime() < Date.now())
  );
}

export function buildPosCartFromQuotation(
  quote: QuotationDTO,
  products: ProductOption[],
  customers: CustomerOption[]
): QuotationCartBuildResult {
  const cartItems: CartItem[] = [];
  const skippedInactive: string[] = [];
  const brokenUnits: string[] = [];
  const insufficientStock: string[] = [];
  const remainingBaseByProduct = new Map<string, number>();

  for (let idx = 0; idx < (quote.items ?? []).length; idx++) {
    const item = quote.items![idx];
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) {
      skippedInactive.push(item.product?.name || item.productId);
      continue;
    }
    const quotedFactor = item.unitFactor || 1;
    const isAltUnit =
      Boolean(item.unitName && item.unitName !== prod.unit) || quotedFactor > 1;
    const matchedUnit = item.unitName
      ? prod.productUnits.find(
          (u) =>
            u.unitName === item.unitName &&
            Math.abs(u.conversionFactor - quotedFactor) <= 1e-6
        ) ?? null
      : null;

    if (isAltUnit && !matchedUnit) {
      brokenUnits.push(`${prod.name} (${item.unitName || `x${quotedFactor}`})`);
      continue;
    }

    const activeFactor = matchedUnit ? matchedUnit.conversionFactor : 1;
    const neededBase = item.quantity * activeFactor;
    const availBase = remainingBaseByProduct.get(prod.id) ?? prod.stockQuantity;
    if (neededBase > availBase + 1e-6) {
      insufficientStock.push(prod.name);
      continue;
    }
    remainingBaseByProduct.set(prod.id, Math.max(0, availBase - neededBase));

    cartItems.push({
      lineKey: `${prod.id}:${matchedUnit?.id ?? 'base'}:q${idx}`,
      productId: prod.id,
      categoryId: prod.categoryId,
      name: prod.name,
      nameMm: prod.nameMm,
      sku: prod.sku,
      unitPrice: Math.round(item.unitPrice),
      originalUnitPrice: matchedUnit ? matchedUnit.sellingPrice : prod.sellingPrice,
      baseSellingPrice: prod.sellingPrice,
      costPrice: prod.costPrice,
      quantity: item.quantity,
      discount: Math.round(item.discount || 0),
      maxStock: prod.stockQuantity,
      unit: matchedUnit ? matchedUnit.unitName : prod.unit,
      baseUnit: prod.unit,
      productUnitId: matchedUnit?.id ?? null,
      unitFactor: activeFactor,
      availableUnits: prod.productUnits,
      imageUrl: prod.imageUrl,
    });
  }

  const matchedCustomer = quote.customerId
    ? customers.find((c) => c.id === quote.customerId) ?? null
    : null;

  return {
    cartItems,
    skippedInactive,
    brokenUnits,
    insufficientStock,
    matchedCustomer,
  };
}
