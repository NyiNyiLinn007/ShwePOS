'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import { formatCurrency } from '@/lib/utils';
import type { PlanConfigDTO } from '@/lib/planHelpers';
import { CheckCircle2, Sparkles, Upload, X, ZoomIn } from '@/components/ui/Icons';
import {
  getSlipSubmitErrorMessage,
  type BillingPaymentConfig,
} from '@/components/billing/billingHelpers';
import { BillingPaymentAccountBox } from '@/components/billing/BillingPaymentAccountBox';

interface BillingSlipFormCardProps {
  storePlanCode: string;
  paidPlans: PlanConfigDTO[];
  selectablePaidPlans: PlanConfigDTO[];
  isIndefiniteActivePaid: boolean;
  reachedPendingLimit: boolean;
  paymentConfig: BillingPaymentConfig;
  onPreviewImage: (preview: { src: string; title: string }) => void;
  onSubmitted: () => Promise<void>;
}

export function BillingSlipFormCard({
  storePlanCode,
  paidPlans,
  selectablePaidPlans,
  isIndefiniteActivePaid,
  reachedPendingLimit,
  paymentConfig,
  onPreviewImage,
  onSubmitted,
}: BillingSlipFormCardProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [targetPlanCode, setTargetPlanCode] = useState(
    selectablePaidPlans[0]?.code ?? paidPlans[0]?.code ?? 'PRO'
  );
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [paymentProvider, setPaymentProvider] = useState<'KBZPAY' | 'WAVEPAY' | 'BANK_TRANSFER'>('KBZPAY');
  const [transactionRef, setTransactionRef] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [slipImage, setSlipImage] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingSlip, setSubmittingSlip] = useState(false);

  const selectedPlanObj =
    selectablePaidPlans.find((p) => p.code === targetPlanCode) ?? selectablePaidPlans[0];
  const payableMmk = selectedPlanObj
    ? billingCycle === 'YEARLY'
      ? selectedPlanObj.yearlyPriceMmk
      : selectedPlanObj.monthlyPriceMmk
    : 0;

  async function handleSlipFile(file?: File) {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, {
        maxSize: 900,
        mimeType: 'image/webp',
        quality: 0.78,
        maxChars: 260_000,
      });
      setSlipImage(dataUrl);
    } catch {
      addToast(t('Failed to process slip image', 'ငွေလွှဲပုံ ဖတ်မရပါ'), 'error');
    }
  }

  async function handleSubmitSlip(e: React.FormEvent) {
    e.preventDefault();
    if (!transactionRef.trim()) {
      addToast(t('Please enter the transaction reference number', 'ငွေလွှဲနံပါတ် ထည့်သွင်းပါ'), 'error');
      return;
    }

    if (!selectedPlanObj) {
      addToast(t('No paid plan is currently available', 'ရွေးချယ်နိုင်သော Paid Plan မရှိသေးပါ'), 'error');
      return;
    }

    setSubmittingSlip(true);
    try {
      const res = await fetch('/api/billing/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetPlanCode: selectedPlanObj.code,
          billingCycle,
          paymentProvider,
          transactionRef: transactionRef.trim(),
          payerPhone: payerPhone.trim() || null,
          slipImage: slipImage || null,
          notes: notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(getSlipSubmitErrorMessage(json.code, json.error, storePlanCode, t), 'error');
        return;
      }

      addToast(
        t(
          'Payment slip submitted! Our team will review and activate your plan shortly.',
          'ငွေလွှဲဘောင်ချာ တင်သွင်းပြီးပါပြီ! စစ်ဆေးအတည်ပြုပြီးသည်နှင့် Plan အလိုအလျောက် ပွင့်လာပါမည်။'
        ),
        'success'
      );
      setTransactionRef('');
      setPayerPhone('');
      setSlipImage('');
      setNotes('');
      await onSubmitted();
    } catch {
      addToast(t('Network error submitting payment slip', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSubmittingSlip(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmitSlip}
      className="glass-card"
      style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
    >
      <div>
        <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={17} style={{ color: 'var(--primary)' }} />
          {isIndefiniteActivePaid
            ? t('Upgrade to a Higher Plan', 'ပိုမိုမြင့်မားသော Plan သို့ အဆင့်မြှင့်မည်')
            : t('Upgrade or Renew via KBZPay / WavePay', 'KBZPay / WavePay ဖြင့် အဆင့်မြှင့် / သက်တမ်းတိုးမည်')}
        </h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
          {isIndefiniteActivePaid
            ? t(
                `Your store holds an active indefinite ${storePlanCode} plan (no expiry). Payment is only needed if upgrading to a higher tier.`,
                `သင့်ဆိုင်တွင် သက်တမ်းကန့်သတ်ချက်မရှိသော ${storePlanCode} Plan ပွင့်နေပြီးဖြစ်ပါသည်။ ပိုမိုမြင့်မားသော Plan သို့ အဆင့်မြှင့်လိုမှသာ ငွေပေးချေရန် လိုအပ်ပါသည်။`
              )
            : t(
                'Transfer the exact amount, upload your receipt slip, and enter your transaction reference.',
                'ကျသင့်ငွေလွှဲပြီး ငွေလွှဲဘောင်ချာပုံနှင့် ငွေလွှဲနံပါတ်ကို ထည့်သွင်းပေးပို့ပါ။'
              )}
        </p>
      </div>

      {selectablePaidPlans.length === 0 ? (
        <div
          style={{
            padding: 'var(--space-md)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--success-light)',
            border: '1px solid color-mix(in srgb, var(--success) 35%, var(--border-default))',
            color: 'var(--success)',
            fontSize: 'var(--text-sm)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
          <span>
            {isIndefiniteActivePaid
              ? t(
                  `Your store is already on the highest available indefinite ${storePlanCode} plan — no renewal payment is required.`,
                  `သင့်ဆိုင်သည် အမြင့်ဆုံး သက်တမ်းကန့်သတ်ချက်မရှိ ${storePlanCode} Plan ဖြစ်နေပြီးဖြစ်၍ ထပ်မံငွေပေးချေရန် မလိုအပ်ပါ။`
                )
              : t('No paid plans are currently available.', 'လက်ရှိ ရွေးချယ်နိုင်သော Paid Plan မရှိသေးပါ။')}
          </span>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label">{t('Select Plan', 'Plan ရွေးပါ')}</label>
              <select
                className="input"
                value={selectedPlanObj?.code ?? ''}
                onChange={(e) => setTargetPlanCode(e.target.value)}
                disabled={selectablePaidPlans.length === 0}
              >
                {selectablePaidPlans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {language === 'mm' ? p.nameMm : p.nameEn} ({p.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label className="input-label">{t('Billing Cycle', 'ပေးချေမှုကာလ')}</label>
              <select
                className="input"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as 'MONTHLY' | 'YEARLY')}
              >
                <option value="MONTHLY">{t('Monthly (30 Days)', 'လစဉ် (၃၀ ရက်)')}</option>
                <option value="YEARLY">{t('Yearly (365 Days • Save 2 Months)', 'နှစ်စဉ် (၃၆၅ ရက် • ၂ လစာ သက်သာ)')}</option>
              </select>
            </div>
          </div>

          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--primary) 10%, var(--bg-tertiary))',
              border: '1px solid color-mix(in srgb, var(--primary) 35%, var(--border-default))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
              {t('Amount Payable', 'ပေးချေရမည့် ပမာဏ')}
            </span>
            <strong style={{ fontSize: '1.2rem', fontVariantNumeric: 'tabular-nums', color: 'var(--primary)' }}>
              {formatCurrency(payableMmk)}
            </strong>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                { key: 'KBZPAY', label: 'KBZPay' },
                { key: 'WAVEPAY', label: 'WavePay' },
                { key: 'BANK_TRANSFER', label: t('Bank Transfer', 'ဘဏ်ငွေလွှဲ') },
              ] as const
            ).map((prov) => (
              <button
                key={prov.key}
                type="button"
                className={`btn btn-sm ${paymentProvider === prov.key ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setPaymentProvider(prov.key)}
              >
                {prov.label}
              </button>
            ))}
          </div>

          <BillingPaymentAccountBox
            paymentProvider={paymentProvider}
            paymentConfig={paymentConfig}
            payableMmk={payableMmk}
            onPreviewImage={onPreviewImage}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label">{t('Transaction Ref / Last 6-12 Digits', 'ငွေလွှဲနံပါတ် (Ref)')} *</label>
              <input
                type="text"
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                placeholder="e.g. 010098451234"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                required
              />
            </div>
            <div className="input-group">
              <label className="input-label">{t('Your Payer Phone', 'ငွေလွှဲသူ ဖုန်းနံပါတ်')}</label>
              <input
                type="tel"
                className="input"
                placeholder="09-xxxxxxxxx"
                value={payerPhone}
                onChange={(e) => setPayerPhone(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Upload size={14} />
              {slipImage ? t('Change Slip Image', 'Slip ပုံပြောင်းမည်') : t('Upload Payment Slip', 'ငွေလွှဲ Slip ပုံတင်မည်')}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => void handleSlipFile(e.target.files?.[0])}
              />
            </label>
            {slipImage && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onPreviewImage({ src: slipImage, title: t('Uploaded Slip', 'တင်ထားသော Slip') })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <ZoomIn size={14} />
                  {t('Preview Slip', 'ပုံကြည့်မည်')}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSlipImage('')}
                  style={{ color: 'var(--danger)' }}
                >
                  <X size={14} />
                </button>
              </>
            )}
          </div>

          <div className="input-group">
            <label className="input-label">{t('Notes (Optional)', 'မှတ်ချက် (မထည့်လည်းရ)')}</label>
            <input
              type="text"
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('Optional message for billing admin', 'စစ်ဆေးသူအတွက် မှတ်ချက်')}
            />
          </div>

          {reachedPendingLimit && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--warning-light)',
                border: '1px solid color-mix(in srgb, var(--warning) 40%, var(--border-default))',
                color: 'var(--warning)',
                fontSize: 'var(--text-xs)',
                fontWeight: 500,
              }}
            >
              {t(
                'You already have 2 pending payment requests under review. Please wait for approval before submitting another slip.',
                'စစ်ဆေးနေဆဲ ငွေလွှဲဘောင်ချာ ၂ ခု ရှိနေပြီးဖြစ်ပါသည်။ ထပ်မံတင်သွင်းရန် လက်ရှိတင်ထားသော ဘောင်ချာများ အတည်ပြုပြီးသည်အထိ ခေတ္တစောင့်ဆိုင်းပေးပါ။'
              )}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submittingSlip || reachedPendingLimit}
          >
            {submittingSlip
              ? t('Submitting Slip...', 'တင်သွင်းနေသည်...')
              : t('Submit Payment for Approval', 'အတည်ပြုချက်ယူရန် တင်သွင်းမည်')}
          </button>
        </>
      )}
    </form>
  );
}
