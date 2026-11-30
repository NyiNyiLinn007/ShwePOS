import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';
import { listPromotions } from '@/services/promotionService';
import { PromotionsClient } from '@/components/promotions/PromotionsClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const dynamic = 'force-dynamic';

export default async function PromotionsPage() {
  const session = await requirePagePermission('promotions', 'view');
  const storeId = session.user.storeId;
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'promotions',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'promotions',
    'delete',
    session.user.store.isOwner
  );

  if (!session.user.store.planFeatures.promotions) {
    const existingCount = await prisma.promotion.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="promotions"
        currentPlanCode={session.user.store.effectivePlanCode}
        canManageBilling={session.user.store.isOwner}
        existingRecordCount={existingCount}
        existingRecordLabelEn="promotions"
        existingRecordLabelMm="ပရိုမိုးရှင်း"
      />
    );
  }

  const [promotions, categories, products] = await Promise.all([
    listPromotions(storeId),
    prisma.category.findMany({
      where: { storeId, isActive: true },
      select: { id: true, name: true, nameMm: true },
      orderBy: { name: 'asc' },
    }),
    prisma.product.findMany({
      where: { storeId, isActive: true },
      select: { id: true, name: true, nameMm: true, sku: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return (
    <PromotionsClient
      initialPromotions={promotions}
      categories={categories}
      products={products}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );
}
