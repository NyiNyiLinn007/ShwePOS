import { redirect } from 'next/navigation';
import { getVerifiedPageSession } from '@/lib/pageAuth';
import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { DashboardServerView } from '@/components/dashboard/DashboardServerView';
import { LandingPage } from '@/components/marketing/LandingPage';

export const dynamic = 'force-dynamic';

export default async function RootPage() {
  const [authResult, platformConfig] = await Promise.all([
    getVerifiedPageSession(),
    getPlatformConfig(),
  ]);

  if (authResult.status === 'expired') {
    redirect('/login?reason=session_expired');
  }

  if (authResult.status === 'ok') {
    return (
      <DashboardShell
        session={authResult.session}
        announcement={{
          en: platformConfig.announcementBannerEn,
          mm: platformConfig.announcementBannerMm,
        }}
      >
        <DashboardServerView session={authResult.session} />
      </DashboardShell>
    );
  }

  const publicPlans = await getAllPlanConfigs({ publicOnly: true });

  return (
    <LandingPage
      plans={publicPlans}
      trial={{
        planCode: platformConfig.defaultTrialPlanCode,
        days: platformConfig.defaultTrialDays,
      }}
      support={{
        phone: platformConfig.supportPhone,
        viber: platformConfig.supportViber,
        email: platformConfig.supportEmail,
      }}
      allowSelfRegistration={platformConfig.allowSelfRegistration}
    />
  );
}
