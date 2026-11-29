import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { listSuppliers } from '@/services/supplierService';
import { SuppliersClient } from '@/components/suppliers/SuppliersClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const metadata = {
  title: 'Suppliers - ShwePOS',
};

export default async function SuppliersPage() {
  const session = await requirePagePermission('suppliers', 'view');
  const storeId = session.user.storeId;

  if (!session.user.store.planFeatures.suppliersAndPurchases) {
    const existingCount = await prisma.supplier.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="suppliersAndPurchases"
        currentPlanCode={session.user.store.effectivePlanCode}
        existingRecordCount={existingCount}
        existingRecordLabelEn="suppliers"
        existingRecordLabelMm="ပေးသွင်းသူမှတ်တမ်း"
      />
    );
  }

  const suppliers = await listSuppliers(storeId, null, true);

  return (
    <SuppliersClient
      initialSuppliers={suppliers as Parameters<typeof SuppliersClient>[0]['initialSuppliers']}
      userRole={session.user.role}
    />
  );
}
