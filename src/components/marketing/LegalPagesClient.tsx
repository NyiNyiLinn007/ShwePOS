'use client';

import { useI18n } from '@/lib/i18n';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PublicFooter } from '@/components/marketing/PublicFooter';

interface LegalSharedProps {
  allowSelfRegistration?: boolean;
  trialDays?: number;
  trialPlanCode?: string;
  support?: {
    phone?: string | null;
    viber?: string | null;
    email?: string | null;
  };
}

export function TermsPageClient({
  allowSelfRegistration = true,
  trialDays = 14,
  trialPlanCode = 'PRO',
  support,
}: LegalSharedProps) {
  const { language, t } = useI18n();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar allowSelfRegistration={allowSelfRegistration} trialDays={trialDays} />
      <main style={{ maxWidth: 820, margin: '0 auto', padding: '48px clamp(16px, 3vw, 28px)' }}>
        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, marginBottom: 8 }}>
          {t('Terms of Service', 'အသုံးပြုမှု စည်းကမ်းချက်များ')}
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 28 }}>
          {t('Effective Date: November 2026', 'အကျုံးဝင်သည့်ရက်စွဲ − နိုဝင်ဘာ ၂၀၂၆')}
        </p>

        <div className="glass-card" style={{ padding: 'var(--space-xl)', display: 'flex', flexDirection: 'column', gap: 18, fontSize: 'var(--text-sm)', lineHeight: 1.75 }}>
          <section>
            <h2 className="heading-4" style={{ marginBottom: 6 }}>
              {t('1. Account & Store Responsibility', '၁။ အကောင့်နှင့် ဆိုင်တာဝန်ယူမှု')}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {t(
                'Store owners are responsible for safeguarding their login credentials, staff role assignments, and the accuracy of pricing, tax, and inventory records entered into ShwePOS.',
                'ဆိုင်ပိုင်ရှင်များသည် မိမိတို့၏ အကောင့်စကားဝှက်၊ ဝန်ထမ်းရာထူးခွင့်ပြုချက်များနှင့် ShwePOS အတွင်း ထည့်သွင်းထားသော ဈေးနှုန်း၊ အခွန်နှင့် ကုန်လက်ကျန်စာရင်းများ၏ မှန်ကန်မှုအတွက် တာဝန်ရှိပါသည်။'
              )}
            </p>
          </section>

          <section>
            <h2 className="heading-4" style={{ marginBottom: 6 }}>
              {t('2. Subscriptions, Free Trial & Graceful Downgrade', '၂။ Plan စာရင်းသွင်းမှုနှင့် အစမ်းသုံးကာလ')}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {trialDays > 0
                ? language === 'mm'
                  ? `ဆိုင်အသစ်များသည် ${trialDays} ရက် အခမဲ့ ${trialPlanCode} အစမ်းသုံးကာလ ရရှိမည်ဖြစ်ပြီး သက်တမ်းကုန်ဆုံးပါက ရှိပြီးသား အရောင်းနှင့် ကုန်ပစ္စည်းဒေတာများ မပျက်စီးဘဲ Free Plan သို့ အလိုအလျောက် ပြောင်းလဲပေးပါမည်။`
                  : `New stores receive a ${trialDays}-day free ${trialPlanCode} trial. When a trial or paid period ends, the store transitions to the Free Starter tier without deleting existing sales or catalog data.`
                : t(
                    'New stores start on the Free Starter tier and may upgrade anytime. When a paid period ends, the store transitions to the Free Starter tier without deleting existing sales or catalog data.',
                    'ဆိုင်အသစ်များသည် Free Starter Plan ဖြင့် စတင်အသုံးပြုနိုင်ပြီး သက်တမ်းကုန်ဆုံးပါက ရှိပြီးသား အရောင်းနှင့် ကုန်ပစ္စည်းဒေတာများ မပျက်စီးဘဲ Free Plan သို့ အလိုအလျောက် ပြောင်းလဲပေးပါမည်။'
                  )}
            </p>
          </section>

          <section>
            <h2 className="heading-4" style={{ marginBottom: 6 }}>
              {t('3. Payment Verification & Fair Use', '၃။ ငွေပေးချေမှု အတည်ပြုခြင်း')}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {t(
                'Payments submitted via KBZPay, WavePay, or bank transfer require valid transaction references. Submitting forged slips or abusing system limits may result in store suspension.',
                'KBZPay, WavePay သို့မဟုတ် ဘဏ်ငွေလွှဲဖြင့် တင်ပြသော ငွေပေးချေမှုများသည် မှန်ကန်သော ငွေလွှဲနံပါတ် ပါဝင်ရမည်ဖြစ်ပြီး အတုအပပြုလုပ်ပါက ဆိုင်အကောင့် ရပ်ဆိုင်းခံရနိုင်ပါသည်။'
              )}
            </p>
          </section>
        </div>
      </main>
      <PublicFooter
        support={support}
        allowSelfRegistration={allowSelfRegistration}
        trialDays={trialDays}
      />
    </div>
  );
}

export function PrivacyPageClient({
  allowSelfRegistration = true,
  trialDays = 14,
  support,
}: LegalSharedProps) {
  const { t } = useI18n();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar allowSelfRegistration={allowSelfRegistration} trialDays={trialDays} />
      <main style={{ maxWidth: 820, margin: '0 auto', padding: '48px clamp(16px, 3vw, 28px)' }}>
        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, marginBottom: 8 }}>
          {t('Privacy Policy', 'ကိုယ်ရေးလုံခြုံမှု မူဝါဒ')}
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 28 }}>
          {t('Effective Date: November 2026', 'အကျုံးဝင်သည့်ရက်စွဲ − နိုဝင်ဘာ ၂၀၂၆')}
        </p>

        <div className="glass-card" style={{ padding: 'var(--space-xl)', display: 'flex', flexDirection: 'column', gap: 18, fontSize: 'var(--text-sm)', lineHeight: 1.75 }}>
          <section>
            <h2 className="heading-4" style={{ marginBottom: 6 }}>
              {t('1. Strict Multi-Tenant Data Isolation', '၁။ ဆိုင်တစ်ခုချင်းစီ ဒေတာသီးခြားလုံခြုံမှု')}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {t(
                'Every product, sale, customer, supplier, and financial record in ShwePOS is strictly scoped to your store ID. Other stores can never view or access your business data.',
                'ShwePOS အတွင်းရှိ ကုန်ပစ္စည်း၊ အရောင်း၊ ဖောက်သည်နှင့် ငွေစာရင်းအားလုံးကို သင့်ဆိုင် ID ဖြင့် သီးခြားခွဲထုတ်သိမ်းဆည်းထားပြီး အခြားဆိုင်များမှ ကြည့်ရှုခွင့် လုံးဝမရှိပါ။'
              )}
            </p>
          </section>

          <section>
            <h2 className="heading-4" style={{ marginBottom: 6 }}>
              {t('2. Credentials & Verification Security', '၂။ စကားဝှက်နှင့် အတည်ပြုကုဒ် လုံခြုံရေး')}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {t(
                'Account passwords are stored using one-way bcrypt hashing, and email OTP verification codes are stored exclusively as salted SHA-256 hashes with automatic 10-minute expiration.',
                'အကောင့်စကားဝှက်များကို bcrypt ဖြင့်လည်းကောင်း၊ အီးမေးလ် OTP ကုဒ်များကို SHA-256 hash ဖြင့်လည်းကောင်း လုံခြုံစွာ သိမ်းဆည်းထားပြီး ၁၀ မိနစ်ပြည့်ပါက အလိုအလျောက် သက်တမ်းကုန်ဆုံးပါသည်။'
              )}
            </p>
          </section>

          <section>
            <h2 className="heading-4" style={{ marginBottom: 6 }}>
              {t('3. Data Ownership & Export', '၃။ ဒေတာပိုင်ဆိုင်ခွင့်နှင့် ထုတ်ယူခွင့်')}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {t(
                'You retain 100% ownership of your shop data. Eligible plans include full 24-sheet Excel export and CSV downloads at any time.',
                'သင့်ဆိုင်၏ ဒေတာအားလုံးကို သင် ၁၀၀% ပိုင်ဆိုင်ပြီး CSV နှင့် Excel Backup ဖိုင်များအဖြစ် အချိန်မရွေး ပြန်လည်ထုတ်ယူနိုင်ပါသည်။'
              )}
            </p>
          </section>
        </div>
      </main>
      <PublicFooter
        support={support}
        allowSelfRegistration={allowSelfRegistration}
        trialDays={trialDays}
      />
    </div>
  );
}
