import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { CustomerDisplayClient } from '@/components/pos/CustomerDisplayClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Customer Display - ShwePOS',
};

export default async function CustomerDisplayPage() {
  const session = await requirePagePermission('pos', 'view');
  const storeId = session.user.storeId;

  if (!session.user.store.planFeatures.customerDisplay) {
    return (
      <div style={{ padding: 'var(--space-lg)' }}>
        <PlanUpgradeGate
          feature="customerDisplay"
          currentPlanCode={session.user.store.effectivePlanCode}
          canManageBilling={session.user.store.isOwner}
        />
      </div>
    );
  }

  const settings = await prisma.settings.findUnique({ where: { storeId } });

  return (
    <CustomerDisplayClient
      storeId={storeId}
      defaultBusinessName={settings?.businessName || session.user.store.name || 'ShwePOS'}
      defaultBusinessNameMm={settings?.businessNameMm || null}
      defaultLogo={settings?.logo || null}
      defaultReceiptFooter={settings?.receiptFooter || null}
    />
  );
}
