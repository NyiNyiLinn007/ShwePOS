import { ReportsClient } from '@/components/reports/ReportsClient';
import { requirePagePermission } from '@/lib/pageAuth';

export default async function ReportsPage() {
  const session = await requirePagePermission('reports', 'view');

  return (
    <ReportsClient
      canUseAdvancedReports={session.user.store.planFeatures.advancedReports}
      currentPlanCode={session.user.store.effectivePlanCode}
    />
  );
}
