'use client';

import { useI18n } from '@/lib/i18n';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PublicFooter } from '@/components/marketing/PublicFooter';

export default function TermsPage() {
  const { t } = useI18n();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar />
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
              {t(
                'New stores receive a free Pro trial as configured on the platform. When a trial or paid period ends, the store transitions to the Free Starter tier without deleting existing sales or catalog data.',
                'ဆိုင်အသစ်များသည် အခမဲ့ Pro အစမ်းသုံးကာလ ရရှိမည်ဖြစ်ပြီး သက်တမ်းကုန်ဆုံးပါက ရှိပြီးသား အရောင်းနှင့် ကုန်ပစ္စည်းဒေတာများ မပျက်စီးဘဲ Free Plan သို့ အလိုအလျောက် ပြောင်းလဲပေးပါမည်။'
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
      <PublicFooter />
    </div>
  );
}
