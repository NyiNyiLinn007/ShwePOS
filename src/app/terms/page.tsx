import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { resolveEffectiveTrialOffer } from '@/lib/planHelpers';
import { TermsPageClient } from '@/components/marketing/LegalPagesClient';

export const dynamic = 'force-dynamic';

export default async function TermsPage() {
  const [allPlans, platformConfig] = await Promise.all([
    getAllPlanConfigs(),
    getPlatformConfig(),
  ]);
  const offer = resolveEffectiveTrialOffer(platformConfig, allPlans);

  return (
    <TermsPageClient
      allowSelfRegistration={offer.canSelfRegister}
      trialDays={offer.days}
      trialPlanCode={offer.planCode}
      support={{
        phone: platformConfig.supportPhone,
        viber: platformConfig.supportViber,
        email: platformConfig.supportEmail,
      }}
    />
  );
}
