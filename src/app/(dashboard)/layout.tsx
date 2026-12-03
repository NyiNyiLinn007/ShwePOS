import { requirePageAuth } from '@/lib/pageAuth';
import { getPlatformConfig } from '@/lib/planCache';
import { loadScopedStoreSettings } from '@/lib/storeSettings';
import { DashboardShell } from '@/components/layout/DashboardShell';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, platformConfig] = await Promise.all([
    requirePageAuth(),
    getPlatformConfig(),
  ]);

  const initialSettings = session.user.storeId
    ? await loadScopedStoreSettings(
        session.user.storeId,
        session.user.store.name,
        session.user.store.permissions,
        session.user.store.isOwner,
        session.user.store.planFeatures
      )
    : null;

  return (
    <DashboardShell
      session={session}
      initialSettings={initialSettings}
      announcement={{
        en: platformConfig.announcementBannerEn,
        mm: platformConfig.announcementBannerMm,
      }}
      maintenanceMode={platformConfig.maintenanceMode}
    >
      {children}
    </DashboardShell>
  );
}
