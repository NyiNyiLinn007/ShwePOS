'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { Sparkles, ChevronLeft, Moon, Sun } from '@/components/ui/Icons';
import { ThemeAccentPicker } from '@/components/ui/ThemeAccentPicker';

const BUSINESS_TYPES = [
  { value: 'RETAIL', en: 'Retail Shop', mm: 'လက်လီအရောင်းဆိုင်' },
  { value: 'MINIMART', en: 'Mini-Mart / Convenience', mm: 'မီနီမတ် / စတိုးဆိုင်' },
  { value: 'GROCERY', en: 'Grocery & Provision', mm: 'ကုန်စုံဆိုင်' },
  { value: 'PHARMACY', en: 'Pharmacy / Clinic', mm: 'ဆေးဆိုင်' },
  { value: 'WHOLESALE', en: 'Wholesale / Distributor', mm: 'လက်ကား / ဖြန့်ချိရေး' },
  { value: 'ELECTRONICS', en: 'Mobile & Electronics', mm: 'ဖုန်းနှင့် အီလက်ထရောနစ်' },
  { value: 'FASHION', en: 'Fashion & Cosmetics', mm: 'အထည်နှင့် အလှကုန်' },
  { value: 'OTHER', en: 'Other Business', mm: 'အခြားလုပ်ငန်း' },
] as const;

export default function RegisterPage() {
  const router = useRouter();
  const { theme, toggleTheme, toggleLanguage } = useAppStore();
  const { language, t } = useI18n();

  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [businessType, setBusinessType] = useState<string>('RETAIL');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [trialOffer, setTrialOffer] = useState<{
    planCode: string;
    days: number;
    canSelfRegister: boolean;
    maintenanceMode: boolean;
  }>({
    planCode: 'PRO',
    days: 14,
    canSelfRegister: true,
    maintenanceMode: false,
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
            maintenanceMode: Boolean(json.maintenanceMode),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!name.trim() || !shopName.trim() || !email.trim() || !password) {
      setError(t('Please complete all required fields.', 'လိုအပ်သော အချက်အလက်အားလုံး ဖြည့်စွက်ပါ။'));
      return;
    }
    if (
      password.length < 8 ||
      password.length > 72 ||
      !password.trim() ||
      !/[A-Za-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      setError(
        t(
          'Password must be 8–72 characters and include both letters and numbers.',
          'စကားဝှက်သည် စာလုံး ၈ လုံးမှ ၇၂ လုံးအတွင်းရှိပြီး အင်္ဂလိပ်စာလုံးနှင့် ဂဏန်း ပါဝင်ရပါမည်။'
        )
      );
      return;
    }
    if (password !== confirmPassword) {
      setError(t('Passwords do not match.', 'စကားဝှက်နှစ်ခု မတူညီပါ။'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          shopName: shopName.trim(),
          businessType,
          phone: phone.trim() || null,
          email: email.trim(),
          password,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setPendingVerifyEmail(json.code === 'EMAIL_PENDING_VERIFICATION');
        setError(json.error || t('Registration failed. Please try again.', 'အကောင့်ဖွင့်မှု မအောင်မြင်ပါ။'));
        return;
      }

      if (json.requiresVerification) {
        const qs = new URLSearchParams({ email: json.email, sent: '1' });
        if (json.devCode) qs.set('devCode', json.devCode);
        router.push(`/verify-email?${qs.toString()}`);
      } else {
        router.push('/login?registered=1');
      }
    } catch {
      setError(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်။ ထပ်မံကြိုးစားပါ။'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page" style={{ padding: 'var(--space-lg) var(--space-md)' }}>
      <div className="login-card animate-slide-up" style={{ maxWidth: 480 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-md)',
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
              style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}
            >
              {language === 'en' ? 'MM' : 'EN'}
            </button>
          </div>
        </div>

        <div className="login-logo" style={{ marginBottom: 'var(--space-lg)' }}>
          <div className="login-logo-icon">S</div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, marginTop: 8 }}>
            {t('Create Your ShwePOS Store', 'သင်၏ ShwePOS ဆိုင်အသစ် ဖွင့်ပါ')}
          </h1>
          <div style={{ marginTop: 8 }}>
            <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={12} />
              {trialOffer.days > 0
                ? language === 'mm'
                  ? `${trialOffer.days} ရက် အခမဲ့ ${trialOffer.planCode} အစမ်းသုံး ပါဝင်သည်`
                  : `Includes ${trialOffer.days}-Day Free ${trialOffer.planCode} Trial`
                : t('Free Starter Plan Included', 'အခမဲ့ Starter Plan ပါဝင်သည်')}
            </span>
          </div>
        </div>

        {!trialOffer.canSelfRegister && (
          <div className="login-error animate-fade-in" role="alert">
            {trialOffer.maintenanceMode
              ? t(
                  'ShwePOS is currently undergoing scheduled maintenance. New signups are temporarily paused.',
                  'ShwePOS စနစ် ပြုပြင်ထိန်းသိမ်းမှု ပြုလုပ်နေသဖြင့် အကောင့်အသစ်ဖွင့်ခြင်း ခေတ္တရပ်နားထားပါသည်။'
                )
              : t(
                  'Public registration is currently paused by the platform administrator.',
                  'အကောင့်အသစ် ကိုယ်တိုင်ဖွင့်ခြင်းကို ခေတ္တရပ်နားထားပါသည်။'
                )}
          </div>
        )}

        {error && (
          <div className="login-error animate-fade-in" role="alert">
            <div>{error}</div>
            {pendingVerifyEmail && email.trim() && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                <Link
                  href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                  className="btn btn-secondary btn-sm"
                >
                  {t('Verify Email OTP', 'အီးမေးလ် OTP အတည်ပြုရန်')}
                </Link>
                <Link
                  href="/forgot-password"
                  className="btn btn-ghost btn-sm"
                >
                  {t('Claim via Forgot Password', 'စကားဝှက်ပြန်သတ်မှတ်၍ အကောင့်ယူရန်')}
                </Link>
              </div>
            )}
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label" htmlFor="reg-name">
                {t('Your Full Name', 'သင်၏ အမည်')} *
              </label>
              <input
                id="reg-name"
                type="text"
                className="input"
                placeholder={t('e.g. Aung Kyaw', 'ဥပမာ- အောင်ကျော်')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="reg-phone">
                {t('Phone (Optional)', 'ဖုန်းနံပါတ်')}
              </label>
              <input
                id="reg-phone"
                type="tel"
                className="input"
                placeholder="09-xxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label" htmlFor="reg-shop">
                {t('Shop / Store Name', 'ဆိုင်အမည်')} *
              </label>
              <input
                id="reg-shop"
                type="text"
                className="input"
                placeholder={t('e.g. Shwe Mini Mart', 'ဥပမာ- ရွှေ မီနီမတ်')}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="reg-type">
                {t('Business Type', 'လုပ်ငန်းအမျိုးအစား')}
              </label>
              <select
                id="reg-type"
                className="input"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                disabled={submitting}
              >
                {BUSINESS_TYPES.map((bt) => (
                  <option key={bt.value} value={bt.value}>
                    {language === 'mm' ? bt.mm : bt.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="reg-email">
              {t('Email Address', 'အီးမေးလ်လိပ်စာ')} *
            </label>
            <input
              id="reg-email"
              type="email"
              className="input"
              placeholder="owner@myshop.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={submitting}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label" htmlFor="reg-pass">
                {t('Password', 'စကားဝှက်')} *
              </label>
              <input
                id="reg-pass"
                type="password"
                className="input"
                placeholder={t('Min 8 characters', 'အနည်းဆုံး ၈ လုံး')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                disabled={submitting}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="reg-confirm">
                {t('Confirm Password', 'စကားဝှက် အတည်ပြုရန်')} *
              </label>
              <input
                id="reg-confirm"
                type="password"
                className="input"
                placeholder={t('Re-enter password', 'ထပ်မံရိုက်ထည့်ပါ')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                disabled={submitting}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={submitting || !trialOffer.canSelfRegister}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            {submitting
              ? t('Creating your store...', 'ဆိုင်အကောင့် ဖန်တီးနေသည်...')
              : trialOffer.days > 0
                ? language === 'mm'
                  ? `${trialOffer.days} ရက် အခမဲ့ ${trialOffer.planCode} အစမ်းသုံး စတင်မည်`
                  : `Start ${trialOffer.days}-Day Free ${trialOffer.planCode} Trial`
                : t('Create Free Store', 'အခမဲ့ ဆိုင်အသစ်ဖွင့်မည်')}
          </button>
        </form>

        <p
          style={{
            fontSize: 'var(--text-xs)',
            color: 'var(--text-muted)',
            textAlign: 'center',
            marginTop: 'var(--space-md)',
            lineHeight: 1.6,
          }}
        >
          {t('By registering, you agree to our', 'အကောင့်ဖွင့်ခြင်းဖြင့် ကျွန်ုပ်တို့၏')}{' '}
          <Link href="/terms" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
            {t('Terms of Service', 'အသုံးပြုမှုစည်းကမ်းချက်')}
          </Link>{' '}
          &amp;{' '}
          <Link href="/privacy" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
            {t('Privacy Policy', 'ကိုယ်ရေးလုံခြုံမှုမူဝါဒ')}
          </Link>
          .
        </p>

        <div
          style={{
            textAlign: 'center',
            fontSize: 'var(--text-sm)',
            marginTop: 'var(--space-md)',
            paddingTop: 'var(--space-md)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          {t('Already have an account?', 'အကောင့်ရှိပြီးသားလား?')}{' '}
          <Link href="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>
            {t('Sign In', 'ဝင်ရောက်မည်')}
          </Link>
        </div>
      </div>
    </div>
  );
}
