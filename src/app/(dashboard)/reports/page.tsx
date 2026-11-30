import { ReportsClient } from '@/components/reports/ReportsClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability, hasModulePermission } from '@/lib/permissions';

export default async function ReportsPage() {
  const session = await requirePagePermission('reports', 'view');
  const canViewCostAndProfit = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );
  const canExportData = hasCapability(
    session.user.store.permissions,
    'exportData',
    session.user.store.isOwner
  );
  const canCreatePurchase =
    session.user.store.planFeatures.suppliersAndPurchases &&
    hasModulePermission(
      session.user.store.permissions,
      'purchases',
      'edit',
      session.user.store.isOwner
    );

  return (
    <ReportsClient
      storeId={session.user.storeId}
      canUseAdvancedReports={session.user.store.planFeatures.advancedReports}
      canViewCostAndProfit={canViewCostAndProfit}
      canExportData={canExportData}
      canCreatePurchase={canCreatePurchase}
      canManageBilling={session.user.store.isOwner}
      currentPlanCode={session.user.store.effectivePlanCode}
    />
  );
}
