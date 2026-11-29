import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PublicFooter } from '@/components/marketing/PublicFooter';
import { PricingCardsSection } from '@/components/marketing/PricingCardsSection';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Pricing & Plans - ShwePOS',
  description: 'Simple transparent MMK plans for Myanmar retail stores, mini-marts, and pharmacies.',
};

export default async function PricingPage() {
  const [plans, platformConfig] = await Promise.all([
    getAllPlanConfigs({ publicOnly: true }),
    getPlatformConfig(),
  ]);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar allowSelfRegistration={platformConfig.allowSelfRegistration} />
      <PricingCardsSection
        plans={plans}
        trialDays={platformConfig.defaultTrialDays}
        trialPlanCode={platformConfig.defaultTrialPlanCode}
        allowSelfRegistration={platformConfig.allowSelfRegistration}
      />
      <PublicFooter
        support={{
          phone: platformConfig.supportPhone,
          viber: platformConfig.supportViber,
          email: platformConfig.supportEmail,
        }}
      />
    </div>
  );
}
