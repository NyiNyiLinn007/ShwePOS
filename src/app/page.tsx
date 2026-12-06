import { redirect } from 'next/navigation';
import { getVerifiedPageSession } from '@/lib/pageAuth';
import { NAV_ITEMS } from '@/lib/constants';
import { hasModulePermission, type ModuleKey } from '@/lib/permissions';
import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { resolveEffectiveTrialOffer } from '@/lib/planHelpers';
import { loadScopedStoreSettings } from '@/lib/storeSettings';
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
  if (authResult.status === 'suspended') {
    redirect('/login?reason=store_suspended');
  }

  if (authResult.status === 'ok') {
    const { session } = authResult;
    if (session.user.isPlatformAdmin && !session.user.storeId) {
      redirect('/admin');
    }
    const canViewDashboard = hasModulePermission(
      session.user.store.permissions,
      'dashboard',
      'view',
      session.user.store.isOwner
    );
    if (!canViewDashboard) {
      const firstAllowed = NAV_ITEMS.find(
        (item) =>
          item.href !== '/' &&
          hasModulePermission(
            session.user.store.permissions,
            item.key as ModuleKey,
            'view',
            session.user.store.isOwner
          )
      );
      if (firstAllowed) {
        redirect(firstAllowed.href);
      }
      if (session.user.isPlatformAdmin) {
        redirect('/admin');
      }
      const restrictedSettings = session.user.storeId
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
          initialSettings={restrictedSettings}
          announcement={{
            en: platformConfig.announcementBannerEn,
            mm: platformConfig.announcementBannerMm,
          }}
          maintenanceMode={platformConfig.maintenanceMode}
        >
          <div className="page-body">
            <div className="empty-state">
              <div className="empty-state-title">Dashboard Access Restricted</div>
              <div className="empty-state-text">
                Your store role does not include Dashboard view access. Please contact your Store Owner.
              </div>
            </div>
          </div>
        </DashboardShell>
      );
    }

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
        <DashboardServerView session={session} />
      </DashboardShell>
    );
  }

  const allPlans = await getAllPlanConfigs();
  const publicPlans = allPlans.filter((p) => p.isPublic);
  const offer = resolveEffectiveTrialOffer(platformConfig, allPlans);

  return (
    <LandingPage
      plans={publicPlans}
      addonPricing={{
        extraProductPackSize: platformConfig.extraProductPackSize,
        extraProductMonthlyMmk: platformConfig.extraProductMonthlyMmk,
        extraProductYearlyMmk: platformConfig.extraProductYearlyMmk,
        extraUserMonthlyMmk: platformConfig.extraUserMonthlyMmk,
        extraUserYearlyMmk: platformConfig.extraUserYearlyMmk,
        extraBranchMonthlyMmk: platformConfig.extraBranchMonthlyMmk,
        extraBranchYearlyMmk: platformConfig.extraBranchYearlyMmk,
      }}
      trial={{
        planCode: offer.planCode,
        days: offer.days,
      }}
      support={{
        phone: platformConfig.supportPhone,
        viber: platformConfig.supportViber,
        email: platformConfig.supportEmail,
      }}
      allowSelfRegistration={offer.canSelfRegister}
    />
  );
}
