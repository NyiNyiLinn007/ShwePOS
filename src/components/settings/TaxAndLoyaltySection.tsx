'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { useToast } from '@/contexts/ToastContext';
import { DollarSign, Star } from '@/components/ui/Icons';

interface TaxAndLoyaltySectionProps {
  initialTaxRate: number;
  currencySymbol: string;
  onCurrencySymbolChange: (value: string) => void;
  initialLoyaltyEnabled: boolean;
  initialLoyaltyEarnRate: number;
  initialLoyaltyRedeemRate: number;
  canUseLoyalty: boolean;
  canEditSettings: boolean;
}

export function TaxAndLoyaltySection({
  initialTaxRate,
  currencySymbol,
  onCurrencySymbolChange,
  initialLoyaltyEnabled,
  initialLoyaltyEarnRate,
  initialLoyaltyRedeemRate,
  canUseLoyalty,
  canEditSettings,
}: TaxAndLoyaltySectionProps) {
  const { t } = useI18n();
  const { updateSettings, setTaxRate } = useSettingsStore();
  const { addToast } = useToast();

  const [taxRate, setTaxRateLocal] = useState(String(initialTaxRate));
  const [savingTax, setSavingTax] = useState(false);

  const [loyaltyEnabled, setLoyaltyEnabled] = useState(initialLoyaltyEnabled);
  const [loyaltyEarnRate, setLoyaltyEarnRate] = useState(String(initialLoyaltyEarnRate));
  const [loyaltyRedeemRate, setLoyaltyRedeemRate] = useState(String(initialLoyaltyRedeemRate));
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  async function saveTaxCurrency() {
    const rate = Number(taxRate);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      addToast(t('Tax rate must be 0-100', 'အခွန်နှုန်း ၀-၁၀၀ ဖြစ်ရမည်'), 'error');
      return;
    }
    setSavingTax(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taxRate: rate, currencySymbol }),
      });

      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('saveFailed'), 'error');
        return;
      }
      setTaxRate(rate);
      updateSettings({ taxRate: rate, currencySymbol });
      addToast(t('Tax & currency saved', 'အခွန်နှင့်ငွေကြေးသိမ်းပြီး'), 'success');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSavingTax(false);
    }
  }

  async function saveLoyalty() {
    const earn = Number(loyaltyEarnRate);
    const redeem = Number(loyaltyRedeemRate);
    if (isNaN(earn) || earn <= 0 || isNaN(redeem) || redeem <= 0) {
      addToast(t('Rates must be positive numbers', 'ပွိုင့်နှုန်းထားများ အပြုကိန်းဖြစ်ရပါမည်'), 'error');
      return;
    }
    setSavingLoyalty(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loyaltyEnabled,
          loyaltyEarnRate: earn,
          loyaltyRedeemRate: redeem,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('saveFailed'), 'error');
        return;
      }
      updateSettings({
        loyaltyEnabled,
        loyaltyEarnRate: earn,
        loyaltyRedeemRate: redeem,
      });
      addToast(t('Loyalty settings saved', 'ပွိုင့်ဆက်တင်များ သိမ်းပြီးပါပြီ'), 'success');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSavingLoyalty(false);
    }
  }

  return (
    <>
      <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <DollarSign size={18} strokeWidth={1.75} />
            {t('Tax & Currency', 'အခွန်နှင့်ငွေကြေး')}
          </h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t('Configure tax and currency settings', 'အခွန်နှင့်ငွေကြေးဆက်တင်များ')}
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
            <label className="input-label">{t('Tax Rate (%)', 'အခွန်နှုန်း (%)')}</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              className="input"
              value={taxRate}
              onChange={(e) => setTaxRateLocal(e.target.value)}
              style={{ fontFamily: 'var(--font-mono)' }}
            />
          </div>
          <div className="input-group">
            <label className="input-label">{t('Currency Symbol', 'ငွေကြေးသင်္ကေတ')}</label>
            <input
              type="text"
              className="input"
              value={currencySymbol}
              onChange={(e) => onCurrencySymbolChange(e.target.value)}
              style={{ fontFamily: 'var(--font-mono)', maxWidth: 100 }}
            />
          </div>
        </div>
        <div style={{ marginTop: 'var(--space-lg)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            className="btn btn-primary"
            onClick={saveTaxCurrency}
            disabled={savingTax}
          >
            {savingTax ? t('Saving...', 'သိမ်းနေသည်...') : t('Save', 'သိမ်းရန်')}
          </button>
        </div>
      </div>

      <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Star size={18} strokeWidth={1.75} />
            {t('Loyalty Points Program', 'ဖောက်သည် ပွိုင့်အစီအစဉ်')}
            {!canUseLoyalty && (
              <span className="badge badge-warning" style={{ fontSize: 10 }}>
                Pro
              </span>
            )}
          </h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {canUseLoyalty
              ? t('Configure points earning and redemption rates', 'ဝယ်ယူမှုအလိုက် ပွိုင့်ရရှိနှုန်းနှင့် ပြန်လည်အသုံးပြုနှုန်း သတ်မှတ်ပါ')
              : t(
                  'Loyalty points earning and redemption require the Pro plan. Existing customer point balances are safely preserved.',
                  'ပွိုင့်အစီအစဉ် အသုံးပြုရန် Pro Plan လိုအပ်ပါသည်။ ဖောက်သည်များ၏ ရှိပြီးသားပွိုင့်များကို လုံခြုံစွာ သိမ်းထားပါသည်။'
                )}
          </p>
        </div>
        <div className="input-group" style={{ marginBottom: 'var(--space-md)' }}>
          <label
            className="input-label"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: canUseLoyalty && canEditSettings ? 'pointer' : 'not-allowed',
              opacity: canUseLoyalty ? 1 : 0.6,
            }}
          >
            <input
              type="checkbox"
              checked={loyaltyEnabled}
              onChange={(e) => setLoyaltyEnabled(e.target.checked)}
              disabled={!canUseLoyalty || !canEditSettings}
              style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
            />
            {t('Enable Loyalty Points Program', 'ပွိုင့်အစီအစဉ် ဖွင့်ထားမည်')}
          </label>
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
              {t('Spend Amount per 1 Point (MMK)', '၁ ပွိုင့်ရရှိရန် ဝယ်ယူရမည့်ပမာဏ (ကျပ်)')}
            </label>
            <input
              type="number"
              min="1"
              step="100"
              className="input"
              value={loyaltyEarnRate}
              onChange={(e) => setLoyaltyEarnRate(e.target.value)}
              disabled={!loyaltyEnabled || !canUseLoyalty || !canEditSettings}
              style={{ fontFamily: 'var(--font-mono)' }}
            />
          </div>
          <div className="input-group">
            <label className="input-label">
              {t('Discount Value of 1 Point (MMK)', '၁ ပွိုင့်၏ လျှော့ဈေးတန်ဖိုး (ကျပ်)')}
            </label>
            <input
              type="number"
              min="1"
              step="1"
              className="input"
              value={loyaltyRedeemRate}
              onChange={(e) => setLoyaltyRedeemRate(e.target.value)}
              disabled={!loyaltyEnabled || !canUseLoyalty || !canEditSettings}
              style={{ fontFamily: 'var(--font-mono)' }}
            />
          </div>
        </div>
        <div style={{ marginTop: 'var(--space-lg)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            className="btn btn-primary"
            onClick={saveLoyalty}
            disabled={savingLoyalty || !canUseLoyalty || !canEditSettings}
          >
            {savingLoyalty ? t('Saving...', 'သိမ်းနေသည်...') : t('Save', 'သိမ်းရန်')}
          </button>
        </div>
      </div>
    </>
  );
}
