'use client';

import React from 'react';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { Info, Moon, Sun } from '@/components/ui/Icons';

export function AppearanceSettingsSection() {
  const { language, t } = useI18n();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLanguage = useAppStore((s) => s.setLanguage);

  return (
    <>
      <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 4 }}>
            {t('Language', 'ဘာသာစကား')}
          </h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t('Switch between English and Myanmar', 'အင်္ဂလိပ်နှင့်မြန်မာကြားပြောင်းပါ')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
          <button
            className={`btn ${language === 'en' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setLanguage('en')}
          >
            English
          </button>
          <button
            className={`btn ${language === 'mm' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setLanguage('mm')}
          >
            မြန်မာ
          </button>
        </div>
        <div
          style={{
            marginTop: 'var(--space-md)',
            fontSize: 'var(--text-sm)',
            color: 'var(--text-muted)',
          }}
        >
          {t(
            'Current: English — All labels and texts will display in English.',
            'လက်ရှိ: မြန်မာ — စာသားအားလုံးမြန်မာဘာသာဖြင့်ပြသပါမည်။'
          )}
        </div>
      </div>

      <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 4 }}>
            {t('Theme', 'အပြင်အဆင်')}
          </h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t('Switch between Dark and Light mode', 'အမှောင်နှင့် အလင်းမုဒ်ကြား ပြောင်းရန်')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
          <button
            className={`btn ${theme === 'dark' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTheme('dark')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Moon size={15} strokeWidth={1.75} />
            {t('darkMode')}
          </button>
          <button
            className={`btn ${theme === 'light' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTheme('light')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Sun size={15} strokeWidth={1.75} />
            {t('lightMode')}
          </button>
        </div>
      </div>
    </>
  );
}

interface AboutSettingsSectionProps {
  totalUsers: number;
  activeUsers: number;
}

export function AboutSettingsSection({ totalUsers, activeUsers }: AboutSettingsSectionProps) {
  const { t } = useI18n();

  return (
    <div className="glass-card">
      <div style={{ marginBottom: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Info size={18} strokeWidth={1.75} />
          {t('About', 'အကြောင်း')}
        </h3>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 'var(--space-md)',
        }}
      >
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Application', 'အက်ပလီကေးရှင်း')}
          </div>
          <div style={{ fontWeight: 600 }}>ShwePOS</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Version', 'ဗားရှင်း')}
          </div>
          <div style={{ fontWeight: 600 }}>1.0.0</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Database', 'ဒေတာဘေ့စ်')}
          </div>
          <div style={{ fontWeight: 600 }}>PostgreSQL (Neon + Prisma)</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Framework', 'ဖရိမ်ဝပ်')}
          </div>
          <div style={{ fontWeight: 600 }}>Next.js 16 (App Router)</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Total Users', 'အသုံးပြုသူစုစုပေါင်း')}
          </div>
          <div style={{ fontWeight: 600 }}>{totalUsers}</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Active Users', 'လက်ရှိအသုံးပြုသူ')}
          </div>
          <div style={{ fontWeight: 600 }}>{activeUsers}</div>
        </div>
      </div>
    </div>
  );
}
