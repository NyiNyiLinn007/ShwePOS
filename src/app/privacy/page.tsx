'use client';

import { useI18n } from '@/lib/i18n';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PublicFooter } from '@/components/marketing/PublicFooter';

export default function PrivacyPage() {
  const { t } = useI18n();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar />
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
      <PublicFooter />
    </div>
  );
}
