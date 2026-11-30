import prisma from '@/lib/prisma';
import POSClient from '@/components/pos/POSClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability, hasModulePermission } from '@/lib/permissions';
import { toNumber } from '@/lib/number';
import { listActivePromotions } from '@/services/promotionService';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'POS Terminal - ShwePOS',
};

export default async function POSPage() {
  const session = await requirePagePermission('pos', 'view');
  const storeId = session.user.storeId;
  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );
  const canSell = hasModulePermission(
    session.user.store.permissions,
    'pos',
    'edit',
    session.user.store.isOwner
  );
  const canOverridePrice = hasCapability(
    session.user.store.permissions,
    'posPriceOverride',
    session.user.store.isOwner
  );

  const [products, categories, settings, activePromotions] = await Promise.all([
    prisma.product.findMany({
      where: { storeId, isActive: true },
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
      orderBy: [
        { category: { name: 'asc' } },
        { name: 'asc' },
      ],
    }),
    prisma.category.findMany({
      where: { storeId, isActive: true },
      orderBy: { name: 'asc' },
    }),
    prisma.settings.findUnique({
      where: { storeId },
    }),
    session.user.store.planFeatures.promotions
      ? listActivePromotions(storeId)
      : Promise.resolve([]),
  ]);

  const taxRate = settings?.taxRate ?? 0;
  const canUseMultiUnit = session.user.store.planFeatures.multiUnitPackaging;
  const loyaltySettings = settings
    ? {
        loyaltyEnabled: settings.loyaltyEnabled,
        loyaltyEarnRate: toNumber(settings.loyaltyEarnRate),
        loyaltyRedeemRate: toNumber(settings.loyaltyRedeemRate),
      }
    : undefined;

  const serializedProducts = products.map((p) => ({
    id: p.id,
    name: p.name,
    nameMm: p.nameMm,
    sku: p.sku,
    barcode: p.barcode,
    sellingPrice: toNumber(p.sellingPrice),
    ...(canViewCost ? { costPrice: toNumber(p.costPrice) } : {}),
    stockQuantity: toNumber(p.stockQuantity),
    unit: p.unit,
    imageUrl: p.imageUrl,
    category: p.category,
    productUnits: canUseMultiUnit
      ? p.productUnits.map((u) => ({
          id: u.id,
          productId: u.productId,
          unitName: u.unitName,
          nameMm: u.nameMm,
          conversionFactor: toNumber(u.conversionFactor),
          sellingPrice: toNumber(u.sellingPrice),
          barcode: u.barcode,
        }))
      : [],
  }));

  const serializedCategories = categories.map((c) => ({
    id: c.id,
    name: c.name,
    nameMm: c.nameMm,
    slug: c.slug,
  }));

  return (
    <POSClient
      storeId={storeId}
      initialProducts={serializedProducts}
      initialCategories={serializedCategories}
      initialPromotions={activePromotions}
      taxRate={taxRate}
      loyaltySettings={loyaltySettings}
      canUseOfflineQueue={session.user.store.planFeatures.offlineQueue}
      canUseCreditLedger={session.user.store.planFeatures.creditLedger}
      canUseLoyaltyPoints={session.user.store.planFeatures.loyaltyPoints}
      canUsePromotions={session.user.store.planFeatures.promotions}
      canUseQuotations={session.user.store.planFeatures.quotations}
      canUseCustomerDisplay={session.user.store.planFeatures.customerDisplay}
      canSell={canSell}
      canOverridePrice={canOverridePrice}
    />
  );
}
