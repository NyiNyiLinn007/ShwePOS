import { requirePageAuth } from '@/lib/pageAuth';
import { getPlatformConfig } from '@/lib/planCache';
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

  return (
    <DashboardShell
      session={session}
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
