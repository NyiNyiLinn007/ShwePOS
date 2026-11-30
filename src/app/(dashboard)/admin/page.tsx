import { requirePagePlatformAdmin } from '@/lib/pageAuth';
import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { getPlatformOverview } from '@/services/platformAdminService';
import { AdminClient } from '@/components/admin/AdminClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Platform Super Admin - ShwePOS',
};

export default async function SuperAdminPage() {
  await requirePagePlatformAdmin();

  const [overview, plans, platformConfig] = await Promise.all([
    getPlatformOverview(),
    getAllPlanConfigs({ includeInactive: true, bypassCache: true }),
    getPlatformConfig({ bypassCache: true }),
  ]);

  return (
    <AdminClient
      initialOverview={overview}
      initialPlans={plans}
      initialPlatformConfig={platformConfig}
    />
  );
}
