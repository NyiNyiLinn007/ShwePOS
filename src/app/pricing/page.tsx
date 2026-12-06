import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { resolveEffectiveTrialOffer } from '@/lib/planHelpers';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PublicFooter } from '@/components/marketing/PublicFooter';
import { PricingCardsSection } from '@/components/marketing/PricingCardsSection';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Pricing & Plans - ShwePOS',
  description: 'Simple transparent MMK plans for Myanmar retail stores, mini-marts, and pharmacies.',
};

export default async function PricingPage() {
  const [allPlans, platformConfig] = await Promise.all([
    getAllPlanConfigs(),
    getPlatformConfig(),
  ]);
  const plans = allPlans.filter((p) => p.isPublic);
  const offer = resolveEffectiveTrialOffer(platformConfig, allPlans);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar
        allowSelfRegistration={offer.canSelfRegister}
        trialDays={offer.days}
      />
      <PricingCardsSection
        plans={plans}
        addonPricing={{
          extraProductPackSize: platformConfig.extraProductPackSize,
          extraProductMonthlyMmk: platformConfig.extraProductMonthlyMmk,
          extraProductYearlyMmk: platformConfig.extraProductYearlyMmk,
          extraUserMonthlyMmk: platformConfig.extraUserMonthlyMmk,
          extraUserYearlyMmk: platformConfig.extraUserYearlyMmk,
          extraBranchMonthlyMmk: platformConfig.extraBranchMonthlyMmk,
          extraBranchYearlyMmk: platformConfig.extraBranchYearlyMmk,
        }}
        trialDays={offer.days}
        trialPlanCode={offer.planCode}
        allowSelfRegistration={offer.canSelfRegister}
      />
      <PublicFooter
        support={{
          phone: platformConfig.supportPhone,
          viber: platformConfig.supportViber,
          email: platformConfig.supportEmail,
        }}
        allowSelfRegistration={offer.canSelfRegister}
        trialDays={offer.days}
      />
    </div>
  );
}
