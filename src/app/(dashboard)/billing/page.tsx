import { requirePagePermission } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';
import { getStoreBillingSummary } from '@/services/billingService';
import { BillingClient } from '@/components/billing/BillingClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Subscription & Billing - ShwePOS',
};

export default async function BillingPage() {
  const session = await requirePagePermission('settings', 'view');
  const canEditBilling = hasModulePermission(
    session.user.store.permissions,
    'settings',
    'edit',
    session.user.store.isOwner
  );

  const summary = await getStoreBillingSummary({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
    isPlatformAdmin: session.user.isPlatformAdmin,
    sessionVersion: session.user.sessionVersion,
    storeId: session.user.storeId,
    store: session.user.store,
    stores: session.user.stores,
  });

  return <BillingClient initialData={summary} canEditBilling={canEditBilling} />;
}
