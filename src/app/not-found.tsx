'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { LayoutDashboard, Search, ShoppingCart } from '@/components/ui/Icons';

export default function NotFoundPage() {
  const { t } = useI18n();

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--space-lg)',
        background: 'var(--bg-primary)',
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: 460,
          width: '100%',
          textAlign: 'center',
          padding: 'var(--space-2xl)',
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: '50%',
            background: 'var(--primary-light)',
            color: 'var(--primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 'var(--space-md)',
          }}
        >
          <Search size={24} strokeWidth={1.75} />
        </div>
        <div
          style={{
            fontSize: 'var(--text-xs)',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'var(--primary)',
            marginBottom: 4,
          }}
        >
          404
        </div>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, marginBottom: 'var(--space-xs)' }}>
          {t('Page not found', 'စာမျက်နှာ မတွေ့ပါ')}
        </h1>
        <p
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--text-muted)',
            marginBottom: 'var(--space-lg)',
            lineHeight: 1.6,
          }}
        >
          {t(
            'The page you are looking for does not exist or may have been moved.',
            'သင်ရှာဖွေနေသော စာမျက်နှာ မရှိပါ သို့မဟုတ် ပြောင်းရွှေ့သွားပြီး ဖြစ်နိုင်ပါသည်။'
          )}
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-sm)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link
            href="/"
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <LayoutDashboard size={15} strokeWidth={1.75} />
            {t('Go to Home', 'ပင်မစာမျက်နှာသို့')}
          </Link>
          <Link
            href="/pos"
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ShoppingCart size={15} strokeWidth={1.75} />
            {t('Open POS', 'အရောင်းကောင်တာ')}
          </Link>
        </div>
      </div>
    </div>
  );
}
