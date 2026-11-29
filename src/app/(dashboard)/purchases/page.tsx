import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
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

  if (!session.user.store.planFeatures.suppliersAndPurchases) {
    const existingCount = await prisma.purchaseOrder.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="suppliersAndPurchases"
        currentPlanCode={session.user.store.effectivePlanCode}
        existingRecordCount={existingCount}
        existingRecordLabelEn="purchase orders"
        existingRecordLabelMm="အဝယ်ဘောင်ချာ (PO)"
      />
    );
  }

  const [orders, suppliers, products] = await Promise.all([
    listPurchaseOrders({ storeId }),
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
    costPrice: toNumber(p.costPrice),
    stockQuantity: toNumber(p.stockQuantity),
  }));

  return (
    <PurchasesClient
      initialOrders={orders as Parameters<typeof PurchasesClient>[0]['initialOrders']}
      suppliers={suppliers}
      products={serializedProducts}
    />
  );
}
