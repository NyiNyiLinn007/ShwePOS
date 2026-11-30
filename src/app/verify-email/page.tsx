'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { CheckCircle2, ShieldCheck, RefreshCw } from '@/components/ui/Icons';

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toggleLanguage } = useAppStore();
  const { language, t } = useI18n();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState(searchParams.get('devCode') || '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(() => (searchParams.get('sent') === '1' ? 60 : 0));

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      setError(
        t(
          'Please enter your email and the 6-digit verification code.',
          'သင်၏ အီးမေးလ်နှင့် ဂဏန်း ၆ လုံး အတည်ပြုကုဒ်ကို မှန်ကန်စွာ ထည့်ပါ။'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('Verification failed', 'အတည်ပြုမှု မအောင်မြင်ပါ'));
        return;
      }
      router.push('/login?verified=1');
    } catch {
      setError(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်။'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!email.trim() || cooldown > 0) return;
    setError('');
    setNotice('');
    setResending(true);
    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), purpose: 'EMAIL_VERIFY' }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('Failed to resend code', 'ကုဒ်ပြန်ပို့မရပါ'));
        if (json.meta?.retryAfterSeconds) {
          setCooldown(Number(json.meta.retryAfterSeconds));
        }
        return;
      }
      if (json.devCode) setDevCode(json.devCode);
      setCooldown(json.cooldownSeconds ?? 60);
      setNotice(
        t(
          'A new 6-digit verification code has been sent to your email.',
          'ဂဏန်း ၆ လုံး အတည်ပြုကုဒ်အသစ်ကို သင်၏အီးမေးလ်သို့ ပေးပို့ပြီးပါပြီ။'
        )
      );
    } catch {
      setError(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်။'));
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="login-page" style={{ padding: 'var(--space-lg) var(--space-md)' }}>
      <div className="login-card animate-slide-up" style={{ maxWidth: 440 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--space-sm)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={toggleLanguage}
            style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}
          >
            {language === 'en' ? 'MM' : 'EN'}
          </button>
        </div>

        <div className="login-logo" style={{ marginBottom: 'var(--space-lg)' }}>
          <div className="login-logo-icon">
            <ShieldCheck size={24} />
          </div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 8 }}>
            {t('Verify Your Email', 'သင်၏ အီးမေးလ်ကို အတည်ပြုပါ')}
          </h1>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t(
              'Enter the 6-digit OTP code sent to your inbox (valid for 10 minutes).',
              'သင်၏ အီးမေးလ်သို့ ပေးပို့ထားသော ဂဏန်း ၆ လုံးကုဒ်ကို ထည့်သွင်းပါ (၁၀ မိနစ်အတွင်း အကျုံးဝင်သည်)။'
            )}
          </p>
        </div>

        {devCode && (
          <div
            style={{
              padding: '10px 12px',
              marginBottom: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-tertiary)',
              border: '1px dashed var(--primary)',
              fontSize: 'var(--text-xs)',
              textAlign: 'center',
            }}
          >
            {t('Local Dev OTP Code', 'စမ်းသပ် OTP ကုဒ်')}:{' '}
            <strong style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
              {devCode}
            </strong>
          </div>
        )}

        {error && (
          <div className="login-error animate-fade-in" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div
            style={{
              padding: '10px 12px',
              marginBottom: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--success) 12%, var(--bg-secondary))',
              border: '1px solid color-mix(in srgb, var(--success) 40%, var(--border-default))',
              fontSize: 'var(--text-xs)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <CheckCircle2 size={15} style={{ color: 'var(--success)', flexShrink: 0 }} />
            <span>{notice}</span>
          </div>
        )}

        <form className="login-form" onSubmit={handleVerify}>
          <div className="input-group">
            <label className="input-label" htmlFor="verify-email">
              {t('Email Address', 'အီးမေးလ်လိပ်စာ')}
            </label>
            <input
              id="verify-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="verify-code">
              {t('6-Digit Verification Code', 'ဂဏန်း ၆ လုံး အတည်ပြုကုဒ်')}
            </label>
            <input
              id="verify-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="input"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              disabled={submitting}
              autoFocus
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '1.35rem',
                letterSpacing: '0.35em',
                textAlign: 'center',
                fontWeight: 700,
              }}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={submitting || code.length !== 6}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            {submitting
              ? t('Verifying...', 'အတည်ပြုနေသည်...')
              : t('Verify & Activate Account', 'အတည်ပြုပြီး အကောင့်ဖွင့်မည်')}
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 'var(--space-lg)',
            paddingTop: 'var(--space-md)',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 'var(--text-xs)',
          }}
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={resending || cooldown > 0}
            onClick={() => void handleResend()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <RefreshCw size={13} className={resending ? 'spin' : undefined} />
            {cooldown > 0
              ? language === 'mm'
                ? `ပြန်ပို့ရန် (${cooldown}s)`
                : `Resend in ${cooldown}s`
              : t('Resend Code', 'ကုဒ်ပြန်ပို့မည်')}
          </button>

          <Link href="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>
            {t('Back to Sign In', 'ဝင်ရောက်ရန် စာမျက်နှာသို့')}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="login-page" />}>
      <VerifyEmailForm />
    </Suspense>
  );
}
