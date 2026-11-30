import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import {
  canManageAllQuotations,
  hasCapability,
  hasModulePermission,
} from '@/lib/permissions';
import { toNumber } from '@/lib/number';
import { listQuotations } from '@/services/quotationService';
import { QuotationsClient } from '@/components/quotations/QuotationsClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const dynamic = 'force-dynamic';

export default async function QuotationsPage() {
  const session = await requirePagePermission('quotations', 'view');
  const storeId = session.user.storeId;

  if (!session.user.store.planFeatures.quotations) {
    const existingCount = await prisma.quotation.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="quotations"
        currentPlanCode={session.user.store.effectivePlanCode}
        canManageBilling={session.user.store.isOwner}
        existingRecordCount={existingCount}
        existingRecordLabelEn="quotations"
        existingRecordLabelMm="ဈေးနှုန်းကမ်းလှမ်းလွှာ"
      />
    );
  }

  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'quotations',
    'edit',
    session.user.store.isOwner
  );
  const canManageAll = canManageAllQuotations(
    session.user.store.permissions,
    session.user.store.isOwner,
    session.user.store.roleSystemKey
  );
  const canOverridePrice = hasCapability(
    session.user.store.permissions,
    'posPriceOverride',
    session.user.store.isOwner
  );

  const [quotations, customers, products, settings] = await Promise.all([
    listQuotations(storeId),
    prisma.customer.findMany({
      where: { storeId },
      select: {
        id: true,
        name: true,
        phone: true,
        loyaltyPoints: true,
        creditBalance: true,
        creditLimit: true,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.product.findMany({
      where: { storeId, isActive: true },
      include: {
        productUnits: { orderBy: { conversionFactor: 'asc' } },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.settings.findUnique({ where: { storeId } }),
  ]);

  const serializedCustomers = customers.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    loyaltyPoints: c.loyaltyPoints,
    creditBalance: toNumber(c.creditBalance),
    creditLimit: c.creditLimit !== null && toNumber(c.creditLimit) > 0 ? toNumber(c.creditLimit) : null,
  }));

  const serializedProducts = products.map((p) => ({
    id: p.id,
    name: p.name,
    nameMm: p.nameMm,
    sku: p.sku,
    unit: p.unit,
    categoryId: p.categoryId,
    imageUrl: p.imageUrl,
    ...(canViewCost ? { costPrice: toNumber(p.costPrice) } : {}),
    sellingPrice: toNumber(p.sellingPrice),
    stockQuantity: toNumber(p.stockQuantity),
    productUnits: p.productUnits.map((u) => ({
      id: u.id,
      productId: u.productId,
      unitName: u.unitName,
      nameMm: u.nameMm,
      conversionFactor: toNumber(u.conversionFactor),
      sellingPrice: toNumber(u.sellingPrice),
      barcode: u.barcode,
    })),
  }));

  return (
    <QuotationsClient
      initialQuotations={quotations}
      customers={serializedCustomers}
      products={serializedProducts}
      defaultTaxRate={settings?.taxRate ?? 0}
      currentUserId={session.user.id}
      canEdit={canEdit}
      canManageAll={canManageAll}
      canOverridePrice={canOverridePrice}
    />
  );
}
