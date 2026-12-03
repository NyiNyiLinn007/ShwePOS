'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime } from '@/lib/utils';
import { Receipt } from '@/components/ui/Icons';

interface ReceiptSettingsSectionProps {
  initialReceiptFooter: string;
  businessName: string;
  businessNameMm: string;
  address: string;
  phone: string;
  currencySymbol: string;
  canEditSettings: boolean;
}

export function ReceiptSettingsSection({
  initialReceiptFooter,
  businessName,
  businessNameMm,
  address,
  phone,
  currencySymbol,
  canEditSettings,
}: ReceiptSettingsSectionProps) {
  const { t } = useI18n();
  const { updateSettings } = useSettingsStore();
  const { addToast } = useToast();

  const [receiptFooter, setReceiptFooter] = useState(initialReceiptFooter);
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [showReceiptPreview, setShowReceiptPreview] = useState(false);

  async function saveReceipt() {
    setSavingReceipt(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptFooter: receiptFooter || null }),
      });

      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('saveFailed'), 'error');
        return;
      }
      updateSettings({ receiptFooter: receiptFooter || null });
      addToast(t('Receipt settings saved', 'ပြေစာဆက်တင်သိမ်းပြီး'), 'success');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSavingReceipt(false);
    }
  }

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
      <div style={{ marginBottom: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Receipt size={18} strokeWidth={1.75} />
          {t('Receipt Settings', 'ပြေစာဆက်တင်များ')}
        </h3>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          {t('Customize your receipt footer text', 'သင့်ပြေစာအောက်ခြေစာသားစိတ်ကြိုက်ပြင်ပါ')}
        </p>
      </div>
      <div className="input-group">
        <label className="input-label">{t('Receipt Footer Text', 'ပြေစာအောက်ခြေစာသား')}</label>
        <textarea
          className="input"
          rows={3}
          value={receiptFooter}
          onChange={(e) => setReceiptFooter(e.target.value)}
          placeholder={t('Thank you for your purchase!', 'ဝယ်ယူမှုအတွက်ကျေးဇူးတင်ပါသည်!')}
          style={{ resize: 'vertical' }}
        />
      </div>
      <div
        style={{
          marginTop: 'var(--space-lg)',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 'var(--space-sm)',
        }}
      >
        <button
          className="btn btn-secondary"
          onClick={() => setShowReceiptPreview(!showReceiptPreview)}
        >
          {showReceiptPreview
            ? t('Hide Preview', 'ပုံကြိုကြည့်ပိတ်ရန်')
            : t('Preview', 'ပုံကြိုကြည့်ရန်')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={saveReceipt}
          disabled={savingReceipt || !canEditSettings}
        >
          {savingReceipt ? t('Saving...', 'သိမ်းနေသည်...') : t('Save', 'သိမ်းရန်')}
        </button>
      </div>
      {showReceiptPreview && (
        <div
          style={{
            marginTop: 'var(--space-lg)',
            padding: 'var(--space-lg)',
            background: '#fff',
            color: '#000',
            borderRadius: 'var(--radius-md)',
            fontFamily: 'monospace',
            fontSize: 12,
            maxWidth: 320,
            lineHeight: 1.6,
          }}
        >
          <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 14 }}>
            {businessName}
          </div>
          {businessNameMm && (
            <div style={{ textAlign: 'center', fontSize: 11 }}>{businessNameMm}</div>
          )}
          {address && (
            <div style={{ textAlign: 'center', fontSize: 10 }}>{address}</div>
          )}
          {phone && (
            <div style={{ textAlign: 'center', fontSize: 10 }}>Tel: {phone}</div>
          )}
          <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }} />
          <div>INV-20260523-0001</div>
          <div>{formatDateTime(new Date())}</div>
          <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Sample Item x2</span>
            <span>{currencySymbol} 5,000</span>
          </div>
          <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
            <span>Total</span>
            <span>{currencySymbol} 5,000</span>
          </div>
          {receiptFooter && (
            <>
              <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }} />
              <div style={{ textAlign: 'center', fontSize: 10, whiteSpace: 'pre-wrap' }}>
                {receiptFooter}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
