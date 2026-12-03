'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import { Settings, Upload, X } from '@/components/ui/Icons';

interface BusinessProfileSectionProps {
  businessName: string;
  businessNameMm: string;
  address: string;
  phone: string;
  initialEmail: string;
  initialLogo: string;
  canEditSettings: boolean;
  onBusinessNameChange: (value: string) => void;
  onBusinessNameMmChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onPreviewImage: (preview: { src: string; title: string }) => void;
}

export function BusinessProfileSection({
  businessName,
  businessNameMm,
  address,
  phone,
  initialEmail,
  initialLogo,
  canEditSettings,
  onBusinessNameChange,
  onBusinessNameMmChange,
  onAddressChange,
  onPhoneChange,
  onPreviewImage,
}: BusinessProfileSectionProps) {
  const { t } = useI18n();
  const { updateSettings } = useSettingsStore();
  const { addToast } = useToast();

  const [email, setEmail] = useState(initialEmail);
  const [logo, setLogo] = useState(initialLogo);
  const [savingProfile, setSavingProfile] = useState(false);

  async function saveProfile() {
    setSavingProfile(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          businessNameMm: businessNameMm || null,
          address: address || null,
          phone: phone || null,
          email: email || null,
          logo: logo || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('saveFailed'), 'error');
        return;
      }
      updateSettings({
        businessName,
        businessNameMm: businessNameMm || null,
        address: address || null,
        phone: phone || null,
        email: email || null,
        logo: logo || null,
      });
      addToast(t('Business profile saved', 'လုပ်ငန်းပရိုဖိုင်သိမ်းပြီး'), 'success');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
      <div style={{ marginBottom: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Settings size={18} strokeWidth={1.75} />
          {t('Business Profile', 'လုပ်ငန်းပရိုဖိုင်')}
        </h3>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          {t('Basic information about your business', 'သင့်လုပ်ငန်းအခြေခံအချက်အလက်')}
        </p>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 'var(--space-md)',
        }}
      >
        <div className="input-group">
          <label className="input-label">
            {t('Business Name (English)', 'လုပ်ငန်းအမည် (အင်္ဂလိပ်)')}
          </label>
          <input
            type="text"
            className="input"
            value={businessName}
            onChange={(e) => onBusinessNameChange(e.target.value)}
            placeholder="ShwePOS"
          />
        </div>
        <div className="input-group">
          <label className="input-label">
            {t('Business Name (Myanmar)', 'လုပ်ငန်းအမည် (မြန်မာ)')}
          </label>
          <input
            type="text"
            className="input mm-text"
            value={businessNameMm}
            onChange={(e) => onBusinessNameMmChange(e.target.value)}
            placeholder="ရွှေPOS"
          />
        </div>
        <div className="input-group" style={{ gridColumn: '1 / -1' }}>
          <label className="input-label">{t('Address', 'လိပ်စာ')}</label>
          <input
            type="text"
            className="input"
            value={address}
            onChange={(e) => onAddressChange(e.target.value)}
            placeholder={t('Business address', 'လုပ်ငန်းလိပ်စာ')}
          />
        </div>
        <div className="input-group">
          <label className="input-label">{t('phone')}</label>
          <input
            type="text"
            className="input"
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="+95 9xxxxxxxx"
          />
        </div>
        <div className="input-group">
          <label className="input-label">{t('Email', 'အီးမေးလ်')}</label>
          <input
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="shop@example.com"
          />
        </div>
        <div className="input-group" style={{ gridColumn: '1 / -1' }}>
          <label className="input-label">{t('Shop Logo', 'ဆိုင်လိုဂို')}</label>
          <div className="flex gap-sm" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {logo && (
              <button
                type="button"
                onClick={() =>
                  onPreviewImage({
                    src: logo,
                    title: t('Shop Logo', 'ဆိုင်လိုဂို'),
                  })
                }
                title={t('Click to enlarge', 'ချဲ့ကြည့်ရန် နှိပ်ပါ')}
                style={{
                  padding: 2,
                  borderRadius: 6,
                  border: '1px solid var(--border-color)',
                  background: '#fff',
                  cursor: 'zoom-in',
                  display: 'block',
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logo}
                  alt="Logo"
                  style={{
                    width: 44,
                    height: 44,
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              </button>
            )}
            <label
              className="btn btn-secondary btn-sm"
              style={{
                cursor: canEditSettings ? 'pointer' : 'not-allowed',
                opacity: canEditSettings ? 1 : 0.6,
                pointerEvents: canEditSettings ? undefined : 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Upload size={14} strokeWidth={1.75} />
              {t('Upload Logo', 'လိုဂိုတင်ရန်')}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const dataUrl = await resizeImageToDataUrl(file, {
                      maxSize: 200,
                      mimeType: 'image/png',
                      quality: 0.9,
                    });
                    setLogo(dataUrl);
                  } catch {
                    addToast(t('Failed to process image', 'ပုံဖတ်မရပါ'), 'error');
                  }
                }}
              />
            </label>
            {logo && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setLogo('')}
                style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <X size={14} strokeWidth={1.75} />
                {t('Remove', 'ဖယ်ရှားရန်')}
              </button>
            )}
          </div>
        </div>
      </div>
      <div style={{ marginTop: 'var(--space-lg)', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          className="btn btn-primary"
          onClick={saveProfile}
          disabled={savingProfile}
        >
          {savingProfile ? t('Saving...', 'သိမ်းနေသည်...') : t('Save Profile', 'ပရိုဖိုင်သိမ်းရန်')}
        </button>
      </div>
    </div>
  );
}
