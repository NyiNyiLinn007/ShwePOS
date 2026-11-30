import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability, hasModulePermission } from '@/lib/permissions';
import { toNumber } from '@/lib/number';
import { listPurchaseOrders } from '@/services/purchaseService';
import { PurchasesClient } from '@/components/purchases/PurchasesClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const metadata = {
  title: 'Purchase Orders - ShwePOS',
};

export default async function PurchasesPage() {
  const session = await requirePagePermission('purchases', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'purchases',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'purchases',
    'delete',
    session.user.store.isOwner
  );
  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );

  if (!session.user.store.planFeatures.suppliersAndPurchases) {
    const existingCount = await prisma.purchaseOrder.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="suppliersAndPurchases"
        currentPlanCode={session.user.store.effectivePlanCode}
        canManageBilling={session.user.store.isOwner}
        existingRecordCount={existingCount}
        existingRecordLabelEn="purchase orders"
        existingRecordLabelMm="အဝယ်ဘောင်ချာ (PO)"
      />
    );
  }

  const [orders, suppliers, products] = await Promise.all([
    listPurchaseOrders({ storeId }, canViewCost),
    prisma.supplier.findMany({
      where: { storeId, isActive: true },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    }),
    prisma.product.findMany({
      where: { storeId, isActive: true },
      select: {
        id: true,
        name: true,
        nameMm: true,
        sku: true,
        unit: true,
        costPrice: true,
        stockQuantity: true,
      },
      orderBy: { name: 'asc' },
    }),
  ]);

  const serializedProducts = products.map((p) => ({
    ...p,
    costPrice: canViewCost ? toNumber(p.costPrice) : 0,
    stockQuantity: toNumber(p.stockQuantity),
  }));

  return (
    <PurchasesClient
      storeId={storeId}
      initialOrders={orders as Parameters<typeof PurchasesClient>[0]['initialOrders']}
      suppliers={suppliers}
      products={serializedProducts}
      canEdit={canEdit}
      canDelete={canDelete}
      canViewCost={canViewCost}
    />
  );
}
