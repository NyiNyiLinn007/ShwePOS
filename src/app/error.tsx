'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { AlertTriangle, LayoutDashboard, RefreshCw } from '@/components/ui/Icons';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    console.error('[ShwePOS Error Boundary]', error);
  }, [error]);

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
            background: 'var(--danger-light)',
            color: 'var(--danger)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 'var(--space-md)',
          }}
        >
          <AlertTriangle size={26} strokeWidth={1.75} />
        </div>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, marginBottom: 'var(--space-xs)' }}>
          {t('Something went wrong', 'တစ်ခုခု မှားယွင်းသွားပါသည်')}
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
            'An unexpected error interrupted this page. Your saved data is safe — try reloading or return to the dashboard.',
            'ဤစာမျက်နှာတွင် မမျှော်လင့်ထားသော အမှားတစ်ခု ဖြစ်ပွားခဲ့ပါသည်။ သိမ်းဆည်းပြီးဒေတာများ မပျောက်ဆုံးပါ — ပြန်လည်ကြိုးစားကြည့်ပါ။'
          )}
        </p>
        {error.digest && (
          <div
            style={{
              fontSize: 'var(--text-xs)',
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)',
              marginBottom: 'var(--space-lg)',
            }}
          >
            Ref: {error.digest}
          </div>
        )}
        <div style={{ display: 'flex', gap: 'var(--space-sm)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => reset()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={15} strokeWidth={1.75} />
            {t('Try Again', 'ပြန်လည်ကြိုးစားရန်')}
          </button>
          <Link
            href="/"
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <LayoutDashboard size={15} strokeWidth={1.75} />
            {t('Go to Home', 'ပင်မစာမျက်နှာသို့')}
          </Link>
        </div>
      </div>
    </div>
  );
}
