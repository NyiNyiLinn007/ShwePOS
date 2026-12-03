'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import { QrCode, Upload, X, ZoomIn } from '@/components/ui/Icons';

interface MobileBankingQrSectionProps {
  initialMobileBankingName: string;
  initialMobileBankingQrUrl: string;
  canEditSettings: boolean;
  onPreviewImage: (preview: { src: string; title: string }) => void;
}

export function MobileBankingQrSection({
  initialMobileBankingName,
  initialMobileBankingQrUrl,
  canEditSettings,
  onPreviewImage,
}: MobileBankingQrSectionProps) {
  const { t } = useI18n();
  const { updateSettings } = useSettingsStore();
  const { addToast } = useToast();

  const [mobileBankingName, setMobileBankingName] = useState(initialMobileBankingName);
  const [mobileBankingQrUrl, setMobileBankingQrUrl] = useState(initialMobileBankingQrUrl);
  const [savingQr, setSavingQr] = useState(false);

  async function saveMobileQr() {
    setSavingQr(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileBankingName: mobileBankingName.trim() || 'KBZPay / WavePay',
          mobileBankingQrUrl: mobileBankingQrUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('saveFailed'), 'error');
        return;
      }
      updateSettings({
        mobileBankingName: mobileBankingName.trim() || 'KBZPay / WavePay',
        mobileBankingQrUrl: mobileBankingQrUrl || null,
      });
      addToast(
        t('Mobile Banking QR settings saved', 'မိုဘိုင်းဘဏ် QR ဆက်တင်သိမ်းပြီးပါပြီ'),
        'success'
      );
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSavingQr(false);
    }
  }

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
      <div style={{ marginBottom: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <QrCode size={18} strokeWidth={1.75} />
          {t('Mobile Banking QR Code', 'မိုဘိုင်းဘဏ် QR ကုဒ် (KBZPay / WavePay)')}
        </h3>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          {t(
            'Display your shop QR code during Mobile Banking POS checkout for quick customer scanning',
            'POS ငွေရှင်းချိန် မိုဘိုင်းဘဏ်ရွေးပါက ဖောက်သည် Scan ဖတ်နိုင်ရန် ဆိုင်၏ QR ပုံကို ပြသပေးပါမည်'
          )}
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--space-lg)', alignItems: 'start' }}>
        <div>
          <div className="input-group" style={{ marginBottom: 'var(--space-md)' }}>
            <label className="input-label">
              {t('Account / Provider Label', 'အကောင့်အမည် / ဝန်ဆောင်မှု')}
            </label>
            <input
              type="text"
              className="input"
              value={mobileBankingName}
              onChange={(e) => setMobileBankingName(e.target.value)}
              placeholder="KBZPay / WavePay (09-xxxxxxx)"
            />
          </div>
          <div className="flex gap-sm" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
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
              {t('Upload QR Image', 'QR ပုံတင်ရန်')}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const dataUrl = await resizeImageToDataUrl(file, {
                      maxSize: 512,
                      mimeType: 'image/webp',
                      quality: 0.9,
                      maxChars: 450_000,
                    });
                    setMobileBankingQrUrl(dataUrl);
                  } catch {
                    addToast(t('Failed to process image', 'ပုံဖတ်မရပါ'), 'error');
                  }
                }}
              />
            </label>
            {mobileBankingQrUrl && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setMobileBankingQrUrl('')}
                style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <X size={14} strokeWidth={1.75} />
                {t('Remove QR', 'QR ဖယ်ရှားရန်')}
              </button>
            )}
          </div>
        </div>
        {mobileBankingQrUrl && (
          <button
            type="button"
            onClick={() =>
              onPreviewImage({
                src: mobileBankingQrUrl,
                title: mobileBankingName || 'KBZPay / WavePay',
              })
            }
            title={t('Click to enlarge QR code', 'QR ပုံကို ချဲ့ကြည့်ရန် နှိပ်ပါ')}
            style={{
              padding: 8,
              background: '#fff',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              textAlign: 'center',
              cursor: 'zoom-in',
              position: 'relative',
              display: 'block',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mobileBankingQrUrl}
              alt="Mobile Banking QR"
              style={{ width: 120, height: 120, objectFit: 'contain', display: 'block' }}
            />
            <span
              style={{
                position: 'absolute',
                right: 6,
                bottom: 6,
                background: 'rgba(15, 23, 42, 0.78)',
                color: '#fff',
                borderRadius: 4,
                padding: '2px 4px',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <ZoomIn size={12} strokeWidth={2} />
            </span>
          </button>
        )}
      </div>
      <div style={{ marginTop: 'var(--space-lg)', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          className="btn btn-primary"
          onClick={saveMobileQr}
          disabled={savingQr}
        >
          {savingQr ? t('Saving...', 'သိမ်းနေသည်...') : t('Save QR Settings', 'QR ဆက်တင်သိမ်းရန်')}
        </button>
      </div>
    </div>
  );
}
