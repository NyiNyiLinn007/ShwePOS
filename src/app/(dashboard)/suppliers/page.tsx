import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability, hasModulePermission } from '@/lib/permissions';
import { listSuppliers } from '@/services/supplierService';
import { SuppliersClient } from '@/components/suppliers/SuppliersClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const metadata = {
  title: 'Suppliers - ShwePOS',
};

export default async function SuppliersPage() {
  const session = await requirePagePermission('suppliers', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'suppliers',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'suppliers',
    'delete',
    session.user.store.isOwner
  );

  if (!session.user.store.planFeatures.suppliersAndPurchases) {
    const existingCount = await prisma.supplier.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="suppliersAndPurchases"
        currentPlanCode={session.user.store.effectivePlanCode}
        canManageBilling={session.user.store.isOwner}
        existingRecordCount={existingCount}
        existingRecordLabelEn="suppliers"
        existingRecordLabelMm="ပေးသွင်းသူမှတ်တမ်း"
      />
    );
  }

  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );
  const suppliers = await listSuppliers(storeId, null, true, canViewCost);

  return (
    <SuppliersClient
      initialSuppliers={suppliers as Parameters<typeof SuppliersClient>[0]['initialSuppliers']}
      userRole={session.user.role}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );
}
