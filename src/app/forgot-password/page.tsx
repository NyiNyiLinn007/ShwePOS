'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { ChevronLeft, Lock } from '@/components/ui/Icons';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { toggleLanguage } = useAppStore();
  const { language, t } = useI18n();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError(t('Please enter your email address.', 'သင်၏ အီးမေးလ်လိပ်စာ ထည့်သွင်းပါ။'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('Request failed. Please try again.', 'တောင်းဆိုမှု မအောင်မြင်ပါ။'));
        return;
      }

      const qs = new URLSearchParams({ email: email.trim().toLowerCase(), sent: '1' });
      if (json.devCode) qs.set('devCode', json.devCode);
      router.push(`/reset-password?${qs.toString()}`);
    } catch {
      setError(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်။'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page" style={{ padding: 'var(--space-lg) var(--space-md)' }}>
      <div className="login-card animate-slide-up" style={{ maxWidth: 420 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-md)',
          }}
        >
          <Link
            href="/login"
            className="btn btn-ghost btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
          >
            <ChevronLeft size={15} />
            {t('Sign In', 'ဝင်ရောက်မည်')}
          </Link>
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
            {t('Forgot Password', 'စကားဝှက် မေ့သွားပါသလား')}
          </h1>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t(
              'Enter your registered email and we will send a 6-digit password reset code.',
              'သင်၏ အကောင့်အီးမေးလ်ကို ထည့်ပါ — စကားဝှက်ပြန်သတ်မှတ်ရန် ဂဏန်း ၆ လုံးကုဒ် ပေးပို့ပေးပါမည်။'
            )}
          </p>
        </div>

        {error && (
          <div className="login-error animate-fade-in" role="alert">
            {error}
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label" htmlFor="fp-email">
              {t('Email Address', 'အီးမေးလ်လိပ်စာ')}
            </label>
            <input
              id="fp-email"
              type="email"
              className="input"
              placeholder="owner@myshop.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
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
              ? t('Sending Code...', 'ကုဒ်ပေးပို့နေသည်...')
              : t('Send Reset Code', 'ပြန်လည်သတ်မှတ်ကုဒ် ပေးပို့မည်')}
          </button>
        </form>
      </div>
    </div>
  );
}
