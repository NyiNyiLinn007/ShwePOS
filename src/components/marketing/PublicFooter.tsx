'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';

interface PublicFooterProps {
  support?: {
    phone?: string | null;
    viber?: string | null;
    email?: string | null;
  };
  allowSelfRegistration?: boolean;
  trialDays?: number;
}

export function PublicFooter({
  support,
  allowSelfRegistration = true,
  trialDays = 14,
}: PublicFooterProps) {
  const { t } = useI18n();

  return (
    <footer
      style={{
        borderTop: '1px solid var(--border-default)',
        background: 'var(--bg-secondary)',
        padding: '40px clamp(16px, 3vw, 28px)',
        marginTop: 'var(--space-2xl)',
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 28,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <div className="sidebar-logo-icon" style={{ width: 28, height: 28, fontSize: 14 }}>
              S
            </div>
            <strong style={{ fontSize: '1rem' }}>ShwePOS</strong>
          </div>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.7 }}>
            {t(
              'Bilingual Enterprise Retail POS built for Myanmar retail shops, mini-marts, groceries, wholesale stores, and pharmacies.',
              'မြန်မာလက်လီ/လက်ကားဆိုင်များ၊ မီနီမတ်၊ ကုန်စုံဆိုင်နှင့် ဆေးဆိုင်များအတွက် အထူးဖန်တီးထားသော ခေတ်မီ POS စနစ်။'
            )}
          </p>
        </div>

        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', marginBottom: 10 }}>
            {t('Product', 'ထုတ်ကုန်')}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-xs)' }}>
            <Link href="/#features" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
              {t('Features', 'လုပ်ဆောင်ချက်များ')}
            </Link>
            <Link href="/pricing" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
              {t('Pricing & Plans', 'ဈေးနှုန်းနှင့် Plan များ')}
            </Link>
            {allowSelfRegistration && (
              <Link href="/register" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
                {trialDays > 0
                  ? t('Start Free Trial', 'အခမဲ့ စတင်မည်')
                  : t('Create Free Store', 'အခမဲ့ ဆိုင်ဖွင့်မည်')}
              </Link>
            )}
            <Link href="/login" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
              {t('Sign In', 'ဝင်ရောက်မည်')}
            </Link>
          </div>
        </div>

        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', marginBottom: 10 }}>
            {t('Legal & Support', 'စည်းကမ်းချက်နှင့် အကူအညီ')}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            <Link href="/terms" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
              {t('Terms of Service', 'အသုံးပြုမှုစည်းကမ်းချက်')}
            </Link>
            <Link href="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
              {t('Privacy Policy', 'ကိုယ်ရေးလုံခြုံမှုမူဝါဒ')}
            </Link>
            {support?.phone && <span>{t('Phone', 'ဖုန်း')}: {support.phone}</span>}
            {support?.viber && <span>Viber: {support.viber}</span>}
            {support?.email && <span>{t('Email', 'အီးမေးလ်')}: {support.email}</span>}
          </div>
        </div>
      </div>

      <div
        style={{
          maxWidth: 1180,
          margin: '28px auto 0',
          paddingTop: 16,
          borderTop: '1px solid var(--border-subtle)',
          fontSize: 'var(--text-xs)',
          color: 'var(--text-muted)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span>© {new Date().getFullYear()} ShwePOS. {t('All rights reserved.', 'မူပိုင်ခွင့်အားလုံး ထိန်းသိမ်းထားသည်။')}</span>
        <span>{t('Myanmar Timezone (UTC+6:30) • MMK Native', 'မြန်မာစံတော်ချိန် (UTC+6:30) • ကျပ်ငွေစနစ်')}</span>
      </div>
    </footer>
  );
}
