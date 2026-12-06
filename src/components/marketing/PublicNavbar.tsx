'use client';

import Link from 'next/link';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { Moon, Sun } from '@/components/ui/Icons';
import { ThemeAccentPicker } from '@/components/ui/ThemeAccentPicker';

interface PublicNavbarProps {
  allowSelfRegistration?: boolean;
  trialDays?: number;
}

export function PublicNavbar({
  allowSelfRegistration = true,
  trialDays = 14,
}: PublicNavbarProps) {
  const { theme, language, toggleTheme, toggleLanguage } = useAppStore();
  const { t } = useI18n();

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 40,
        background: 'var(--bg-primary)',
        borderBottom: '1px solid var(--border-default)',
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          padding: '12px clamp(16px, 3vw, 28px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <Link
          href="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            color: 'var(--text-primary)',
          }}
        >
          <div className="sidebar-logo-icon" style={{ width: 32, height: 32, fontSize: 16 }}>
            S
          </div>
          <span style={{ fontWeight: 700, fontSize: '1.1rem', letterSpacing: '-0.02em' }}>
            ShwePOS
          </span>
        </Link>

        <nav style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          <Link
            href="/#features"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}
          >
            {t('Features', 'လုပ်ဆောင်ချက်များ')}
          </Link>
          <Link
            href="/pricing"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}
          >
            {t('Pricing', 'ဈေးနှုန်းများ')}
          </Link>
          <Link
            href="/#faq"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}
          >
            {t('FAQ', 'မေးလေ့ရှိသောမေးခွန်း')}
          </Link>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={toggleTheme}
            title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
            aria-label={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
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
          <Link href="/login" className="btn btn-secondary btn-sm">
            {t('Sign In', 'ဝင်ရောက်မည်')}
          </Link>
          {allowSelfRegistration && (
            <Link href="/register" className="btn btn-primary btn-sm">
              {trialDays > 0
                ? t('Start Free Trial', 'အခမဲ့ စတင်မည်')
                : t('Create Free Store', 'အခမဲ့ ဆိုင်ဖွင့်မည်')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
