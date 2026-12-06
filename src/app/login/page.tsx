'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { signIn, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { useCartStore } from '@/store/cartStore';
import { useOfflineQueueStore } from '@/store/offlineQueueStore';
import { useSettingsStore } from '@/store/settingsStore';
import { clearCustomerDisplayStorage } from '@/lib/customerDisplayChannel';
import { CheckCircle2, ChevronLeft, Moon, Sun } from '@/components/ui/Icons';
import { ThemeAccentPicker } from '@/components/ui/ThemeAccentPicker';

function clearResidualClientTenantState() {
  useCartStore.getState().clearOnLogout();
  useOfflineQueueStore.getState().detachOnLogout();
  useSettingsStore.getState().resetForStore('');
  clearCustomerDisplayStorage();
  try {
    window.localStorage.removeItem('shwepos-settings');
    window.sessionStorage.removeItem('shwepos-prefill-po');
  } catch {
    // ignore storage errors
  }
  fetch('/api/auth/signout-cleanup', { method: 'POST' }).catch(() => {});
}

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme, toggleLanguage } = useAppStore();
  const { language, t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needsVerifyEmail, setNeedsVerifyEmail] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [trialOffer, setTrialOffer] = useState<{
    planCode: string;
    days: number;
    canSelfRegister: boolean;
  }>({
    planCode: 'PRO',
    days: 14,
    canSelfRegister: true,
  });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/plans/public', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) {
          setTrialOffer({
            planCode: json.trial?.planCode ?? 'PRO',
            days: typeof json.trial?.days === 'number' ? json.trial.days : 0,
            canSelfRegister: json.canSelfRegister !== false,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('reason') === 'session_expired') {
      setError(
        t(
          'Your session expired or was signed in from another device. Please sign in again.',
          'သင်၏ Session သက်တမ်းကုန်ဆုံးသွားပါပြီ သို့မဟုတ် အခြားစက်မှ ဝင်ရောက်ထားပါသည်။ ထပ်မံဝင်ရောက်ပါ။'
        )
      );
      clearResidualClientTenantState();
      void signOut({ redirect: false });
      window.history.replaceState({}, '', '/login');
    } else if (params.get('reason') === 'store_suspended') {
      setError(
        t(
          'Your store account is currently suspended or has no active branch. Please contact ShwePOS support.',
          'သင့်ဆိုင်အကောင့်ကို ယာယီရပ်ဆိုင်းထားပါသည် သို့မဟုတ် အသုံးပြုနိုင်သော ဆိုင်မရှိပါ။ ShwePOS Support သို့ ဆက်သွယ်ပါ။'
        )
      );
      clearResidualClientTenantState();
      void signOut({ redirect: false });
      window.history.replaceState({}, '', '/login');
    } else if (params.get('verified') === '1') {
      setNotice(
        t(
          'Email verified! Your store account is active — sign in to open your store.',
          'အီးမေးလ် အတည်ပြုပြီးပါပြီ! သင့်ဆိုင်အကောင့် အသုံးပြုနိုင်ပါပြီ — ဆိုင်ဖွင့်ရန် ဝင်ရောက်ပါ။'
        )
      );
      window.history.replaceState({}, '', '/login');
    } else if (params.get('reset') === '1') {
      setNotice(
        t(
          'Password reset successfully. Sign in with your new password.',
          'စကားဝှက်အသစ် ပြောင်းလဲပြီးပါပြီ။ စကားဝှက်အသစ်ဖြင့် ဝင်ရောက်ပါ။'
        )
      );
      window.history.replaceState({}, '', '/login');
    } else if (params.get('registered') === '1') {
      setNotice(
        t(
          'Account created successfully! Sign in to get started.',
          'အကောင့်အသစ် ဖွင့်လှစ်ပြီးပါပြီ! စတင်အသုံးပြုရန် ဝင်ရောက်ပါ။'
        )
      );
      window.history.replaceState({}, '', '/login');
    }
  }, [t]);

  const doLogin = async () => {
    setIsLoading(true);
    setError('');
    setNeedsVerifyEmail(false);
    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerifyEmail(true);
        setError(
          t(
            'Your email address is not verified yet. Please verify with your 6-digit OTP code.',
            'သင်၏ အီးမေးလ်ကို အတည်မပြုရသေးပါ။ ဂဏန်း ၆ လုံး OTP ကုဒ်ဖြင့် အတည်ပြုပေးပါ။'
          )
        );
      } else if (result?.code === 'STORE_SUSPENDED') {
        setError(
          t(
            'Your store account is currently suspended or inactive. Please contact ShwePOS support.',
            'သင့်ဆိုင်အကောင့်ကို ယာယီရပ်ဆိုင်းထားပါသည်။ ShwePOS Support သို့ ဆက်သွယ်ပါ။'
          )
        );
      } else if (result?.error) {
        setError(t('invalidCredentials'));
      } else if (result?.ok) {
        router.push('/');
        router.refresh();
      }
    } catch {
      setError(t('unexpectedError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError(t('enterCredentials'));
      return;
    }

    setIsLoading(true);

    try {
      // The credential provider performs the only password verification. This
      // avoids a public pre-login password oracle and duplicate bcrypt work.
      await doLogin();
    } catch {
      setError(t('unexpectedError'));
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card animate-slide-up">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-sm)',
          }}
        >
          <Link
            href="/"
            className="btn btn-ghost btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
          >
            <ChevronLeft size={15} />
            {t('Home', 'ပင်မစာမျက်နှာ')}
          </Link>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={toggleTheme}
              title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
              aria-label={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <ThemeAccentPicker placement="bottom-end" />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleLanguage}
              title={language === 'en' ? t('switchToMyanmar') : t('switchToEnglish')}
              style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}
            >
              {language === 'en' ? 'MM' : 'EN'}
            </button>
          </div>
        </div>

        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo-icon">S</div>
          <h1>ShwePOS</h1>
          <p>{t('loginSubtitle')}</p>
        </div>

        {/* Success Notice */}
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

        {/* Error Message */}
        {error && (
          <div className="login-error animate-fade-in" role="alert">
            <div>{error}</div>
            {needsVerifyEmail && email.trim() && (
              <div style={{ marginTop: 6 }}>
                <Link
                  href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                  style={{ color: 'inherit', fontWeight: 700, textDecoration: 'underline' }}
                >
                  {t('Enter 6-Digit Verification Code', 'ဂဏန်း ၆ လုံး အတည်ပြုကုဒ် ထည့်သွင်းမည်')}
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Login Form */}
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label" htmlFor="email">
              {t('emailAddress')}
            </label>
            <input
              id="email"
              type="email"
              className="input"
              placeholder="admin@shwepos.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
              disabled={isLoading}
            />
          </div>

          <div className="input-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="input-label" htmlFor="password">
                {t('password')}
              </label>
              <Link
                href="/forgot-password"
                style={{ fontSize: 'var(--text-xs)', color: 'var(--primary)', fontWeight: 500 }}
              >
                {t('Forgot password?', 'စကားဝှက်မေ့နေပါသလား?')}
              </Link>
            </div>
            <input
              id="password"
              type="password"
              className="input"
              placeholder={t('enterPassword')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={isLoading}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={isLoading}
          >
            {isLoading ? (
              <span className="flex items-center gap-sm">
                <span
                  className="loading-spinner"
                  style={{ width: 18, height: 18, borderWidth: 2 }}
                />
                {t('signingIn')}
              </span>
            ) : (
              t('signIn')
            )}
          </button>
        </form>

        {trialOffer.canSelfRegister && (
          <div
            style={{
              textAlign: 'center',
              fontSize: 'var(--text-sm)',
              marginTop: 'var(--space-lg)',
              paddingTop: 'var(--space-md)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {t('New to ShwePOS?', 'ShwePOS အသစ်သုံးမလား?')}{' '}
            <Link href="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>
              {trialOffer.days > 0
                ? language === 'mm'
                  ? `${trialOffer.days} ရက် အခမဲ့ စတင်မည်`
                  : `Start ${trialOffer.days}-Day Free Trial`
                : t('Create Free Store', 'အခမဲ့ ဆိုင်ဖွင့်မည်')}
            </Link>
          </div>
        )}

        {/* Footer */}
        <p
          style={{
            textAlign: 'center',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-muted)',
            marginTop: 'var(--space-xl)',
          }}
        >
          ShwePOS v1.0 • © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
