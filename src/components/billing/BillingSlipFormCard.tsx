'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import { formatCurrency } from '@/lib/utils';
import {
  calculateBillingRequestAmount,
  computeYearlySavedMonths,
  type AddonPricingDTO,
  type PlanConfigDTO,
} from '@/lib/planHelpers';
import { CheckCircle2, Package, Sparkles, Store, Upload, Users, X, ZoomIn } from '@/components/ui/Icons';
import {
  getSlipSubmitErrorMessage,
  type BillingPaymentConfig,
} from '@/components/billing/billingHelpers';
import { BillingPaymentAccountBox } from '@/components/billing/BillingPaymentAccountBox';

interface BillingSlipFormCardProps {
  storePlanCode: string;
  effectivePlanCode: string;
  paidPlans: PlanConfigDTO[];
  selectablePaidPlans: PlanConfigDTO[];
  addonPricing: AddonPricingDTO;
  isIndefiniteActivePaid: boolean;
  reachedPendingLimit: boolean;
  paymentConfig: BillingPaymentConfig;
  onPreviewImage: (preview: { src: string; title: string }) => void;
  onSubmitted: () => Promise<void>;
}

export function BillingSlipFormCard({
  storePlanCode,
  effectivePlanCode,
  paidPlans,
  selectablePaidPlans,
  addonPricing,
  isIndefiniteActivePaid,
  reachedPendingLimit,
  paymentConfig,
  onPreviewImage,
  onSubmitted,
}: BillingSlipFormCardProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const isPaidActive = effectivePlanCode !== 'FREE';
  const [requestType, setRequestType] = useState<'PLAN_UPGRADE' | 'ADDON'>(
    isIndefiniteActivePaid && selectablePaidPlans.length === 0 ? 'ADDON' : 'PLAN_UPGRADE'
  );
  const [targetPlanCode, setTargetPlanCode] = useState(
    selectablePaidPlans[0]?.code ?? paidPlans[0]?.code ?? 'PRO'
  );
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [extraProductQty, setExtraProductQty] = useState(0);
  const [extraUserQty, setExtraUserQty] = useState(0);
  const [extraBranchQty, setExtraBranchQty] = useState(0);
  const [paymentProvider, setPaymentProvider] = useState<'KBZPAY' | 'WAVEPAY' | 'BANK_TRANSFER'>('KBZPAY');
  const [transactionRef, setTransactionRef] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [slipImage, setSlipImage] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingSlip, setSubmittingSlip] = useState(false);

  const selectedPlanObj =
    selectablePaidPlans.find((p) => p.code === targetPlanCode) ?? selectablePaidPlans[0];
  const savedMonths = selectedPlanObj
    ? computeYearlySavedMonths(selectedPlanObj.monthlyPriceMmk, selectedPlanObj.yearlyPriceMmk)
    : 2;

  const breakdown = calculateBillingRequestAmount({
    requestType,
    billingCycle,
    planMonthlyMmk: selectedPlanObj?.monthlyPriceMmk ?? 0,
    planYearlyMmk: selectedPlanObj?.yearlyPriceMmk ?? 0,
    addonPricing,
    extraProductQty,
    extraUserQty,
    extraBranchQty,
  });
  const payableMmk = breakdown.totalMmk;
  const packSize = Math.max(1, addonPricing.extraProductPackSize || 50);
  const productPackPrice =
    billingCycle === 'YEARLY'
      ? addonPricing.extraProductYearlyMmk
      : addonPricing.extraProductMonthlyMmk;
  const userUnitPrice =
    billingCycle === 'YEARLY' ? addonPricing.extraUserYearlyMmk : addonPricing.extraUserMonthlyMmk;
  const branchUnitPrice =
    billingCycle === 'YEARLY'
      ? addonPricing.extraBranchYearlyMmk
      : addonPricing.extraBranchMonthlyMmk;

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

    if (requestType === 'PLAN_UPGRADE' && !selectedPlanObj) {
      addToast(t('No paid plan is currently available', 'ရွေးချယ်နိုင်သော Paid Plan မရှိသေးပါ'), 'error');
      return;
    }
    if (requestType === 'ADDON' && extraProductQty + extraUserQty + extraBranchQty < 1) {
      addToast(
        t(
          'Select at least 1 extra product pack, extra staff user, or extra branch',
          'ကုန်ပစ္စည်းအပို၊ ဝန်ထမ်းအပို သို့မဟုတ် ဆိုင်ခွဲအပို အနည်းဆုံး ၁ ခု ရွေးချယ်ပါ'
        ),
        'error'
      );
      return;
    }

    setSubmittingSlip(true);
    try {
      const res = await fetch('/api/billing/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType,
          targetPlanCode:
            requestType === 'ADDON'
              ? effectivePlanCode
              : (selectedPlanObj?.code ?? 'PRO'),
          billingCycle,
          extraProductQty,
          extraUserQty,
          extraBranchQty,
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
          'Payment slip submitted! Our team will review and activate your plan/add-ons shortly.',
          'ငွေလွှဲဘောင်ချာ တင်သွင်းပြီးပါပြီ! စစ်ဆေးအတည်ပြုပြီးသည်နှင့် Plan/Add-On ချက်ချင်းပွင့်လာပါမည်။'
        ),
        'success'
      );
      setTransactionRef('');
      setPayerPhone('');
      setSlipImage('');
      setNotes('');
      setExtraProductQty(0);
      setExtraUserQty(0);
      setExtraBranchQty(0);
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

      {/* Mode Toggle: Plan Upgrade/Renew vs Standalone Extra Users/Branches Add-On */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn btn-sm ${requestType === 'PLAN_UPGRADE' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setRequestType('PLAN_UPGRADE')}
        >
          {t('Plan Upgrade / Renew', 'Plan အဆင့်မြှင့် / သက်တမ်းတိုး')}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${requestType === 'ADDON' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setRequestType('ADDON');
            if (extraProductQty === 0 && extraUserQty === 0 && extraBranchQty === 0) {
              setExtraProductQty(1);
            }
          }}
        >
          {t('+ Add-Ons (Products / Users / Branches)', '+ ထပ်တိုး (ကုန်ပစ္စည်း / ဝန်ထမ်း / ဆိုင်ခွဲ)')}
        </button>
      </div>

      {requestType === 'ADDON' && !isPaidActive ? (
        <div
          style={{
            padding: 'var(--space-md)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--warning-light)',
            border: '1px solid color-mix(in srgb, var(--warning) 40%, var(--border-default))',
            color: 'var(--warning)',
            fontSize: 'var(--text-sm)',
          }}
        >
          {t(
            'Extra staff users and extra store branches require an active Paid Plan (PRO). Switch to "Plan Upgrade / Renew" to upgrade to PRO and include add-ons together.',
            'ဝန်ထမ်းအပိုနှင့် ဆိုင်ခွဲအပို ဝယ်ယူရန် Paid Plan (PRO) အရင် လိုအပ်ပါသည်။ "Plan အဆင့်မြှင့် / သက်တမ်းတိုး" တွင် PRO နှင့်အတူ တစ်ခါတည်း ထပ်တိုးဝယ်ယူနိုင်ပါသည်။'
          )}
        </div>
      ) : requestType === 'PLAN_UPGRADE' && selectablePaidPlans.length === 0 ? (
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
                  `Your store is already on an indefinite ${storePlanCode} plan. Use "+ Extra Users / Branches" above if you need more staff or branches.`,
                  `သင့်ဆိုင်သည် သက်တမ်းကန့်သတ်ချက်မရှိ ${storePlanCode} Plan ဖြစ်နေပြီးဖြစ်ပါသည်။ ဝန်ထမ်း/ဆိုင်ခွဲ ထပ်တိုးလိုပါက အထက်ပါ "+ ဝန်ထမ်း / ဆိုင်ခွဲ ထပ်တိုး" ကို ရွေးပါ။`
                )
              : t('No paid plans are currently available.', 'လက်ရှိ ရွေးချယ်နိုင်သော Paid Plan မရှိသေးပါ။')}
          </span>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: requestType === 'PLAN_UPGRADE' ? '1fr 1fr' : '1fr', gap: 'var(--space-sm)' }}>
            {requestType === 'PLAN_UPGRADE' && (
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
            )}

            <div className="input-group">
              <label className="input-label">{t('Billing Cycle', 'ပေးချေမှုကာလ')}</label>
              <select
                className="input"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as 'MONTHLY' | 'YEARLY')}
              >
                <option value="MONTHLY">{t('Monthly (30 Days)', 'လစဉ် (၃၀ ရက်)')}</option>
                <option value="YEARLY">
                  {savedMonths > 0
                    ? language === 'mm'
                      ? `နှစ်စဉ် (၃၆၅ ရက် • ${savedMonths} လစာ သက်သာ)`
                      : `Yearly (365 Days • Save ${savedMonths} Months)`
                    : t('Yearly (365 Days)', 'နှစ်စဉ် (၃၆၅ ရက်)')}
                </option>
              </select>
            </div>
          </div>

          {/* Extra Product, User & Branch Add-On Selectors */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Package size={13} />
                {language === 'mm'
                  ? `ကုန်ပစ္စည်း (+${packSize}/ထုပ်)`
                  : `Products (+${packSize}/pk)`}{' '}
                ({formatCurrency(productPackPrice)})
              </label>
              <input
                type="number"
                min={0}
                max={200}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={extraProductQty}
                onChange={(e) => setExtraProductQty(Math.max(0, Math.min(200, Number(e.target.value) || 0)))}
              />
              {extraProductQty > 0 && (
                <span style={{ fontSize: 11, color: 'var(--primary)', marginTop: 2 }}>
                  = +{(extraProductQty * packSize).toLocaleString()} {t('items', 'မျိုး')}
                </span>
              )}
            </div>

            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Users size={13} />
                {t('Extra Staff Users', 'ဝန်ထမ်းအပို')} ({formatCurrency(userUnitPrice)})
              </label>
              <input
                type="number"
                min={0}
                max={100}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={extraUserQty}
                onChange={(e) => setExtraUserQty(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              />
            </div>

            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Store size={13} />
                {t('Extra Branches', 'ဆိုင်ခွဲအပို')} ({formatCurrency(branchUnitPrice)})
              </label>
              <input
                type="number"
                min={0}
                max={50}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={extraBranchQty}
                onChange={(e) => setExtraBranchQty(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
              />
            </div>
          </div>

          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--primary) 10%, var(--bg-tertiary))',
              border: '1px solid color-mix(in srgb, var(--primary) 35%, var(--border-default))',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {(extraProductQty > 0 || extraUserQty > 0 || extraBranchQty > 0) && (
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                {breakdown.basePlanMmk > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{selectedPlanObj?.code} ({billingCycle})</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(breakdown.basePlanMmk)}</span>
                  </div>
                )}
                {extraProductQty > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>+{(extraProductQty * packSize).toLocaleString()} {t('Extra Products', 'ကုန်ပစ္စည်းအပို')}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(breakdown.extraProductsMmk)}</span>
                  </div>
                )}
                {extraUserQty > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>+{extraUserQty} {t('Extra Users', 'ဝန်ထမ်းအပို')}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(breakdown.extraUsersMmk)}</span>
                  </div>
                )}
                {extraBranchQty > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>+{extraBranchQty} {t('Extra Branches', 'ဆိုင်ခွဲအပို')}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(breakdown.extraBranchesMmk)}</span>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                {t('Amount Payable', 'ပေးချေရမည့် ပမာဏ')}
              </span>
              <strong style={{ fontSize: '1.2rem', fontVariantNumeric: 'tabular-nums', color: 'var(--primary)' }}>
                {formatCurrency(payableMmk)}
              </strong>
            </div>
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
