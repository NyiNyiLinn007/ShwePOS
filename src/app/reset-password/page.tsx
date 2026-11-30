'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { CheckCircle2, Lock, RefreshCw } from '@/components/ui/Icons';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toggleLanguage } = useAppStore();
  const { language, t } = useI18n();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devCode, setDevCode] = useState(searchParams.get('devCode') || '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(() => (searchParams.get('sent') === '1' ? 60 : 0));

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      setError(
        t(
          'Please enter your email and 6-digit reset code.',
          'သင်၏ အီးမေးလ်နှင့် ဂဏန်း ၆ လုံးကုဒ်ကို မှန်ကန်စွာ ထည့်ပါ။'
        )
      );
      return;
    }
    if (
      newPassword.length < 8 ||
      newPassword.length > 72 ||
      !newPassword.trim() ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setError(
        t(
          'New password must be 8–72 characters and include both letters and numbers.',
          'စကားဝှက်အသစ်သည် စာလုံး ၈ လုံးမှ ၇၂ လုံးအတွင်းရှိပြီး အင်္ဂလိပ်စာလုံးနှင့် ဂဏန်း ပါဝင်ရပါမည်။'
        )
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('Passwords do not match.', 'စကားဝှက်နှစ်ခု မတူညီပါ။'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('Failed to reset password', 'စကားဝှက်ပြောင်းလဲမှု မအောင်မြင်ပါ'));
        return;
      }
      router.push('/login?reset=1');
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
        body: JSON.stringify({ email: email.trim(), purpose: 'PASSWORD_RESET' }),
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
          'If this email exists, a new 6-digit reset code has been sent.',
          'ဤအီးမေးလ် မှတ်ပုံတင်ထားပါက ဂဏန်း ၆ လုံးကုဒ်အသစ် ပေးပို့ပြီးပါပြီ။'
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
            <Lock size={22} />
          </div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 8 }}>
            {t('Set New Password', 'စကားဝှက်အသစ် သတ်မှတ်ပါ')}
          </h1>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t(
              'Enter the 6-digit code sent to your email and choose a new password.',
              'အီးမေးလ်သို့ ပေးပို့ထားသော ဂဏန်း ၆ လုံးကုဒ်နှင့် စကားဝှက်အသစ်ကို ထည့်ပါ။'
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
            {t('Local Dev Reset Code', 'စမ်းသပ် Reset ကုဒ်')}:{' '}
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

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label" htmlFor="rp-email">
              {t('Email Address', 'အီးမေးလ်လိပ်စာ')}
            </label>
            <input
              id="rp-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="rp-code">
              {t('6-Digit Reset Code', 'ဂဏန်း ၆ လုံးကုဒ်')}
            </label>
            <input
              id="rp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="input"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              disabled={submitting}
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '1.25rem',
                letterSpacing: '0.35em',
                textAlign: 'center',
                fontWeight: 700,
              }}
              required
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="rp-pass">
              {t('New Password', 'စကားဝှက်အသစ်')}
            </label>
            <input
              id="rp-pass"
              type="password"
              className="input"
              placeholder={t('Min 8 characters', 'အနည်းဆုံး ၈ လုံး')}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              disabled={submitting}
              required
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="rp-confirm">
              {t('Confirm New Password', 'စကားဝှက်အသစ် အတည်ပြုရန်')}
            </label>
            <input
              id="rp-confirm"
              type="password"
              className="input"
              placeholder={t('Re-enter new password', 'ထပ်မံရိုက်ထည့်ပါ')}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={submitting}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={submitting}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            {submitting
              ? t('Updating Password...', 'စကားဝှက် ပြောင်းလဲနေသည်...')
              : t('Reset Password', 'စကားဝှက် ပြောင်းလဲမည်')}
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="login-page" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
