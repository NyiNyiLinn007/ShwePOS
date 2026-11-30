import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability, hasModulePermission } from '@/lib/permissions';
import { listStocktakeSessions } from '@/services/stocktakeService';
import { StocktakeClient } from '@/components/stocktake/StocktakeClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const dynamic = 'force-dynamic';

export default async function StocktakePage() {
  const session = await requirePagePermission('stocktake', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'stocktake',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'stocktake',
    'delete',
    session.user.store.isOwner
  );
  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );

  if (!session.user.store.planFeatures.stocktake) {
    const existingCount = await prisma.stocktakeSession.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="stocktake"
        currentPlanCode={session.user.store.effectivePlanCode}
        canManageBilling={session.user.store.isOwner}
        existingRecordCount={existingCount}
        existingRecordLabelEn="stocktake sessions"
        existingRecordLabelMm="ကုန်လက်ကျန်စစ်ဆေးမှုမှတ်တမ်း"
      />
    );
  }

  const [sessions, categories] = await Promise.all([
    listStocktakeSessions(storeId, canViewCost),
    prisma.category.findMany({
      where: { storeId, isActive: true },
      select: { id: true, name: true, nameMm: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return (
    <StocktakeClient
      initialSessions={sessions}
      categories={categories}
      canEdit={canEdit}
      canDelete={canDelete}
      canViewCost={canViewCost}
    />
  );
}
