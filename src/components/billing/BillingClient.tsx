'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import {
  getRemainingDays,
  type PlanConfigDTO,
  type QuotaUsageEvaluation,
} from '@/lib/planHelpers';
import {
  CheckCircle2,
  CreditCard,
  Printer,
  QrCode,
  Sparkles,
  Tag,
  Upload,
  X,
  ZoomIn,
} from '@/components/ui/Icons';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';
import {
  SubscriptionInvoiceModal,
  type SubscriptionInvoiceItem,
} from '@/components/billing/SubscriptionInvoiceModal';

export interface BillingSummaryData {
  store: {
    id: string;
    name: string;
    slug: string;
    planCode: string;
    effectivePlanCode: string;
    subscriptionStatus: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    graceEndsAt: string | null;
    isOwner: boolean;
  };
  usage: {
    products: QuotaUsageEvaluation;
    users: QuotaUsageEvaluation;
    monthlySales: QuotaUsageEvaluation;
    stores: QuotaUsageEvaluation;
  };
  plans: PlanConfigDTO[];
  paymentConfig: {
    kbzPayName: string | null;
    kbzPayPhone: string | null;
    kbzPayQrImage: string | null;
    wavePayName: string | null;
    wavePayPhone: string | null;
    wavePayQrImage: string | null;
    bankTransferNotes: string | null;
    supportPhone: string | null;
    supportViber: string | null;
    supportEmail: string | null;
  };
  requests: Array<{
    id: string;
    targetPlanCode: string;
    billingCycle: string;
    amountMmk: number;
    paymentProvider: string;
    transactionRef: string;
    payerPhone: string | null;
    slipImage: string | null;
    notes: string | null;
    status: string;
    reviewNote: string | null;
    reviewedAt: string | null;
    createdAt: string;
    submittedByName: string;
  }>;
  invoices: SubscriptionInvoiceItem[];
}

interface BillingClientProps {
  initialData: BillingSummaryData;
  canEditBilling: boolean;
}

function getStatusBadge(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'APPROVED':
      return 'badge-success';
    case 'TRIALING':
    case 'PENDING':
      return 'badge-primary';
    case 'PAST_DUE':
      return 'badge-warning';
    case 'REJECTED':
    case 'SUSPENDED':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

export function BillingClient({ initialData, canEditBilling }: BillingClientProps) {
  const router = useRouter();
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [data, setData] = useState<BillingSummaryData>(initialData);
  useEffect(() => {
    setData(initialData);
  }, [initialData]);
  const paidPlans = data.plans.filter((p) => p.code !== 'FREE' && p.isActive);
  const currentPlanObj = data.plans.find((p) => p.code === data.store.planCode);
  const currentSortOrder = currentPlanObj?.sortOrder ?? 0;
  const isIndefiniteActivePaid =
    data.store.planCode !== 'FREE' &&
    data.store.subscriptionStatus === 'ACTIVE' &&
    !data.store.currentPeriodEnd &&
    !data.store.trialEndsAt;
  const hasActiveFinitePaidPeriod =
    data.store.planCode !== 'FREE' &&
    (data.store.subscriptionStatus === 'ACTIVE' || data.store.subscriptionStatus === 'PAST_DUE') &&
    Boolean(
      data.store.currentPeriodEnd &&
        new Date(data.store.currentPeriodEnd).getTime() > Date.now()
    );
  const selectablePaidPlans = paidPlans.filter((p) => {
    if (isIndefiniteActivePaid && currentPlanObj) {
      return p.sortOrder > currentSortOrder;
    }
    if (hasActiveFinitePaidPeriod && currentPlanObj && p.code !== data.store.planCode) {
      return p.sortOrder >= currentSortOrder;
    }
    return true;
  });

  const pendingSlipCount = data.requests.filter((r) => r.status === 'PENDING').length;
  const reachedPendingLimit = pendingSlipCount >= 2;

  // Slip upload state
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

  // Voucher redeem state
  const [voucherCode, setVoucherCode] = useState('');
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);

  // Modals
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoiceItem | null>(null);

  async function refreshBilling() {
    const res = await fetch('/api/billing/summary', { cache: 'no-store' });
    if (res.ok) {
      setData(await res.json());
    }
    router.refresh();
  }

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
        const msg =
          json.code === 'PLAN_ALREADY_INDEFINITE'
            ? t(
                `Your store already holds an active indefinite ${data.store.planCode} plan. Please select a higher-tier plan to upgrade.`,
                `သင့်ဆိုင်တွင် သက်တမ်းကန့်သတ်ချက်မရှိသော ${data.store.planCode} Plan ပွင့်နေပြီးဖြစ်ပါသည်။ ပိုမိုမြင့်မားသော Plan သို့သာ အဆင့်မြှင့်တင်နိုင်ပါသည်။`
              )
            : json.code === 'PLAN_DOWNGRADE_BLOCKED'
              ? t(
                  `Cannot switch to a lower-tier plan while your active ${data.store.planCode} period is still valid.`,
                  `လက်ရှိ ${data.store.planCode} Plan သက်တမ်းကျန်နေသေးချိန်တွင် အဆင့်ပိုနိမ့်သော Plan သို့ မပြောင်းနိုင်ပါ။`
                )
              : json.code === 'TOO_MANY_PENDING_REQUESTS'
                ? t(
                    'You already have pending payment requests under review. Please wait for approval.',
                    'စစ်ဆေးနေဆဲ ငွေလွှဲဘောင်ချာ ၂ ခု ရှိနေပြီးဖြစ်ပါသည်။ အတည်ပြုပြီးသည်အထိ ခေတ္တစောင့်ဆိုင်းပေးပါ။'
                  )
                : json.code === 'DUPLICATE_TRANSACTION_REF'
                  ? t(
                      'This transaction reference has already been submitted. Please verify your payment reference.',
                      'ဤငွေလွှဲနံပါတ်ကို ယခင်က တင်သွင်းပြီးဖြစ်ပါသည်။ ငွေလွှဲနံပါတ်ကို ပြန်လည်စစ်ဆေးပါ။'
                    )
                  : json.code === 'STORE_SUSPENDED'
                    ? t(
                        'Your store is currently suspended. Please contact ShwePOS support.',
                        'သင့်ဆိုင်အား ယာယီရပ်ဆိုင်းထားပါသည်။ ShwePOS ဝန်ဆောင်မှုဌာနသို့ ဆက်သွယ်ပါ။'
                      )
                    : json.error || t('Failed to submit payment slip', 'ငွေလွှဲဘောင်ချာ တင်သွင်းမရပါ');
        addToast(msg, 'error');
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
      await refreshBilling();
    } catch {
      addToast(t('Network error submitting payment slip', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSubmittingSlip(false);
    }
  }

  async function handleRedeemVoucher(e: React.FormEvent) {
    e.preventDefault();
    if (!voucherCode.trim()) return;
    setRedeemingVoucher(true);
    try {
      const res = await fetch('/api/billing/redeem-voucher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: voucherCode.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg =
          json.code === 'PLAN_ALREADY_INDEFINITE'
            ? t(
                `Your store already holds an active indefinite ${data.store.planCode} plan. Only higher-tier vouchers can be redeemed.`,
                `သင့်ဆိုင်တွင် သက်တမ်းကန့်သတ်ချက်မရှိသော ${data.store.planCode} Plan ပွင့်နေပြီးဖြစ်ပါသည်။ ပိုမိုမြင့်မားသော Plan Voucher များကိုသာ အသုံးပြုနိုင်ပါသည်။`
              )
            : json.code === 'PLAN_DOWNGRADE_BLOCKED'
              ? t(
                  `Cannot redeem a lower-tier voucher while your active ${data.store.planCode} period is still valid.`,
                  `လက်ရှိ ${data.store.planCode} Plan သက်တမ်းကျန်နေသေးချိန်တွင် အဆင့်ပိုနိမ့်သော Voucher ကို အသုံးမပြုနိုင်ပါ။`
                )
              : json.error || t('Invalid voucher code', 'Voucher ကုဒ် မမှန်ကန်ပါ');
        addToast(msg, 'error');
        return;
      }
      addToast(
        language === 'mm'
          ? `Voucher အသုံးပြုပြီးပါပြီ — ${json.planCode} Plan (${json.durationDays} ရက်) အောင်မြင်စွာ ပွင့်သွားပါပြီ!`
          : `Voucher redeemed! ${json.planCode} plan activated for ${json.durationDays} days.`,
        'success'
      );
      setVoucherCode('');
      await refreshBilling();
    } catch {
      addToast(t('Network error redeeming voucher', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setRedeemingVoucher(false);
    }
  }

  const expiryDate =
    data.store.subscriptionStatus === 'TRIALING'
      ? data.store.trialEndsAt
      : data.store.subscriptionStatus === 'PAST_DUE'
        ? data.store.graceEndsAt ?? data.store.currentPeriodEnd
        : data.store.currentPeriodEnd ?? data.store.trialEndsAt;
  const daysRemaining = getRemainingDays(expiryDate);

  const usageMeters: Array<{ labelEn: string; labelMm: string; stat: QuotaUsageEvaluation }> = [
    { labelEn: 'Active Products', labelMm: 'ကုန်ပစ္စည်း', stat: data.usage.products },
    { labelEn: 'Staff Members', labelMm: 'ဝန်ထမ်း', stat: data.usage.users },
    { labelEn: 'Monthly Bills', labelMm: 'လစဉ်ဘောင်ချာ', stat: data.usage.monthlySales },
    { labelEn: 'Store Branches', labelMm: 'ဆိုင်ခွဲ', stat: data.usage.stores },
  ];

  const activeQr =
    paymentProvider === 'KBZPAY'
      ? {
          title: 'KBZPay',
          name: data.paymentConfig.kbzPayName,
          phone: data.paymentConfig.kbzPayPhone,
          qr: data.paymentConfig.kbzPayQrImage,
        }
      : paymentProvider === 'WAVEPAY'
        ? {
            title: 'WavePay',
            name: data.paymentConfig.wavePayName,
            phone: data.paymentConfig.wavePayPhone,
            qr: data.paymentConfig.wavePayQrImage,
          }
        : null;

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CreditCard size={22} strokeWidth={1.75} style={{ color: 'var(--primary)' }} />
            {t('Subscription & Billing', 'Plan စာရင်းသွင်းမှုနှင့် ငွေပေးချေခြင်း')}
          </h1>
          <p className="page-subtitle mm-text">
            {t(
              'Monitor store quotas, upgrade via KBZPay / WavePay, redeem vouchers, and print billing receipts.',
              'ဆိုင်အသုံးပြုမှုပမာဏ စစ်ဆေးခြင်း၊ KBZPay / WavePay ဖြင့် သက်တမ်းတိုးခြင်းနှင့် Voucher အသုံးပြုခြင်း။'
            )}
          </p>
        </div>
      </div>

      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        {/* Current Plan & Live Usage Meters */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 'var(--space-lg)',
            }}
          >
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                {t('Active Store', 'လက်ရှိ ဆိုင်')} — {data.store.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                <h2 className="heading-3" style={{ margin: 0 }}>
                  {data.store.effectivePlanCode} {t('Plan', 'အစီအစဉ်')}
                </h2>
                <span className={`badge ${getStatusBadge(data.store.subscriptionStatus)}`}>
                  {data.store.subscriptionStatus}
                </span>
              </div>
            </div>

            {expiryDate ? (
              <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {data.store.subscriptionStatus === 'TRIALING'
                    ? t('Trial Ends', 'အစမ်းသုံး ကုန်ဆုံးရက်')
                    : data.store.subscriptionStatus === 'EXPIRED'
                      ? t('Expired On', 'သက်တမ်းကုန်ဆုံးခဲ့သည့်ရက်')
                      : t('Valid Until', 'သက်တမ်းကုန်ဆုံးရက်')}
                </div>
                <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  {formatDate(expiryDate)}
                  {daysRemaining !== null && data.store.subscriptionStatus !== 'EXPIRED' && (
                    <span style={{ color: 'var(--primary)', marginLeft: 6 }}>
                      ({daysRemaining}d)
                    </span>
                  )}
                </div>
              </div>
            ) : isIndefiniteActivePaid ? (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {t('Plan Validity', 'Plan သက်တမ်း')}
                </div>
                <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--success)' }}>
                  {t('No Expiry (Indefinite)', 'သက်တမ်းကန့်သတ်ချက်မရှိ')}
                </div>
              </div>
            ) : null}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            {usageMeters.map((m) => (
              <div
                key={m.labelEn}
                style={{
                  padding: 'var(--space-md)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', marginBottom: 6 }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t(m.labelEn, m.labelMm)}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {m.stat.current.toLocaleString()} /{' '}
                    {m.stat.unlimited ? t('Unlimited', 'အကန့်အသတ်မရှိ') : m.stat.limit.toLocaleString()}
                  </strong>
                </div>
                <div style={{ height: 7, borderRadius: 999, background: 'var(--bg-primary)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: m.stat.unlimited ? '18%' : `${m.stat.percentUsed}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: m.stat.isAtOrOverLimit
                        ? 'var(--danger)'
                        : m.stat.percentUsed >= 80
                          ? 'var(--warning)'
                          : 'var(--primary)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Upgrade via KBZPay/WavePay + Redeem Voucher */}
        {canEditBilling && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
              gap: 'var(--space-lg)',
              alignItems: 'start',
            }}
          >
            {/* Slip Submission Form */}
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
                        `Your store holds an active indefinite ${data.store.planCode} plan (no expiry). Payment is only needed if upgrading to a higher tier.`,
                        `သင့်ဆိုင်တွင် သက်တမ်းကန့်သတ်ချက်မရှိသော ${data.store.planCode} Plan ပွင့်နေပြီးဖြစ်ပါသည်။ ပိုမိုမြင့်မားသော Plan သို့ အဆင့်မြှင့်လိုမှသာ ငွေပေးချေရန် လိုအပ်ပါသည်။`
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
                          `Your store is already on the highest available indefinite ${data.store.planCode} plan — no renewal payment is required.`,
                          `သင့်ဆိုင်သည် အမြင့်ဆုံး သက်တမ်းကန့်သတ်ချက်မရှိ ${data.store.planCode} Plan ဖြစ်နေပြီးဖြစ်၍ ထပ်မံငွေပေးချေရန် မလိုအပ်ပါ။`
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

              {/* Payment QR / Account Info */}
              {activeQr && (activeQr.name || activeQr.phone || activeQr.qr) ? (
                <div
                  style={{
                    padding: 'var(--space-md)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.7 }}>
                    <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>{activeQr.title}</div>
                    {activeQr.name && <div>{t('Account', 'အကောင့်')}: <strong>{activeQr.name}</strong></div>}
                    {activeQr.phone && (
                      <div>
                        {t('Phone', 'ဖုန်း')}:{' '}
                        <strong style={{ fontFamily: 'var(--font-mono)' }}>{activeQr.phone}</strong>
                      </div>
                    )}
                  </div>
                  {activeQr.qr && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewImage({
                          src: activeQr.qr!,
                          title: `${activeQr.title} — ${formatCurrency(payableMmk)}`,
                        })
                      }
                      style={{
                        background: '#fff',
                        padding: 6,
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-default)',
                        cursor: 'zoom-in',
                        position: 'relative',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={activeQr.qr} alt={activeQr.title} style={{ width: 84, height: 84, objectFit: 'contain', display: 'block' }} />
                      <span style={{ position: 'absolute', right: 4, bottom: 4, background: 'rgba(15,23,42,0.8)', color: '#fff', borderRadius: 4, padding: 2, display: 'inline-flex' }}>
                        <ZoomIn size={11} />
                      </span>
                    </button>
                  )}
                </div>
              ) : paymentProvider === 'BANK_TRANSFER' && data.paymentConfig.bankTransferNotes ? (
                <div
                  style={{
                    padding: 'var(--space-md)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 'var(--text-xs)',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {data.paymentConfig.bankTransferNotes}
                </div>
              ) : (
                <div
                  style={{
                    padding: 'var(--space-sm) var(--space-md)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <QrCode size={15} />
                  {t(
                    'Payment QR is not configured yet. Please contact support for transfer account details.',
                    'ငွေလွှဲ QR အချက်အလက် မထည့်သွင်းရသေးပါ။ ငွေလွှဲအကောင့်အတွက် ဝန်ဆောင်မှုဌာနသို့ ဆက်သွယ်မေးမြန်းပါ။'
                  )}
                </div>
              )}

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
                      onClick={() => setPreviewImage({ src: slipImage, title: t('Uploaded Slip', 'တင်ထားသော Slip') })}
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

            {/* Right Column: Voucher Redeem + Support */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
              <form
                onSubmit={handleRedeemVoucher}
                className="glass-card"
                style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
              >
                <div>
                  <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Tag size={17} style={{ color: 'var(--primary)' }} />
                    {t('Redeem Prepaid Voucher', 'Prepaid Voucher ကုဒ် အသုံးပြုမည်')}
                  </h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                    {t(
                      'Have an activation code? Enter it below for instant plan activation.',
                      'Voucher ကုဒ် ရှိပါက အောက်တွင်ထည့်ပြီး Plan ကို ချက်ချင်းဖွင့်နိုင်ပါသည်။'
                    )}
                  </p>
                </div>

                <div className="input-group">
                  <label className="input-label">{t('Voucher Code', 'Voucher ကုဒ်')}</label>
                  <input
                    type="text"
                    className="input"
                    style={{ fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.08em' }}
                    placeholder="SHWE-PRO-XXXX-XXXX"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={redeemingVoucher || !voucherCode.trim()}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                >
                  <CheckCircle2 size={15} />
                  {redeemingVoucher
                    ? t('Activating...', 'အတည်ပြုနေသည်...')
                    : t('Activate Voucher Instantly', 'Voucher ချက်ချင်း အသုံးပြုမည်')}
                </button>
              </form>

              {(data.paymentConfig.supportPhone ||
                data.paymentConfig.supportViber ||
                data.paymentConfig.supportEmail) && (
                <div className="glass-card" style={{ padding: 'var(--space-lg)', fontSize: 'var(--text-xs)', lineHeight: 1.8 }}>
                  <h4 className="heading-4" style={{ marginBottom: 6 }}>
                    {t('Need Billing Support?', 'ငွေပေးချေမှု အကူအညီ လိုအပ်ပါသလား?')}
                  </h4>
                  {data.paymentConfig.supportPhone && (
                    <div>{t('Phone', 'ဖုန်း')}: <strong>{data.paymentConfig.supportPhone}</strong></div>
                  )}
                  {data.paymentConfig.supportViber && (
                    <div>Viber: <strong>{data.paymentConfig.supportViber}</strong></div>
                  )}
                  {data.paymentConfig.supportEmail && (
                    <div>{t('Email', 'အီးမေးလ်')}: <strong>{data.paymentConfig.supportEmail}</strong></div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Payment Requests Table */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 'var(--space-md)' }}>
            {t('Payment Verification Requests', 'တင်သွင်းထားသော ငွေလွှဲဘောင်ချာများ')}
          </h3>
          {data.requests.length === 0 ? (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              {t('No payment slips submitted yet.', 'ငွေလွှဲဘောင်ချာ တင်သွင်းထားမှု မရှိသေးပါ။')}
            </p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('Submitted', 'တင်သွင်းချိန်')}</th>
                    <th>{t('Plan', 'အစီအစဉ်')}</th>
                    <th>{t('Provider / Ref', 'ငွေလွှဲနံပါတ်')}</th>
                    <th>{t('Amount', 'ပမာဏ')}</th>
                    <th>{t('Status', 'အခြေအနေ')}</th>
                    <th>{t('Slip / Note', 'Slip / မှတ်ချက်')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.requests.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontSize: 'var(--text-xs)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatDateTime(r.createdAt)}
                      </td>
                      <td>
                        <strong>{r.targetPlanCode}</strong>{' '}
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>({r.billingCycle})</span>
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        <div>{r.paymentProvider}</div>
                        <div style={{ fontFamily: 'var(--font-mono)' }}>{r.transactionRef}</div>
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        {formatCurrency(r.amountMmk)}
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadge(r.status)}`}>{r.status}</span>
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        {r.slipImage && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setPreviewImage({ src: r.slipImage!, title: `${r.paymentProvider} • ${r.transactionRef}` })}
                            style={{ padding: '2px 6px', marginRight: 6 }}
                          >
                            <ZoomIn size={13} /> {t('Slip', 'ပုံ')}
                          </button>
                        )}
                        {r.reviewNote && <span style={{ color: 'var(--text-muted)' }}>{r.reviewNote}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Subscription Invoices Table */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 'var(--space-md)' }}>
            {t('Subscription Invoices & Receipts', 'စာရင်းသွင်းမှု ပြေစာမှတ်တမ်း')}
          </h3>
          {data.invoices.length === 0 ? (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              {t('No subscription invoices issued yet.', 'ပြေစာမှတ်တမ်း မရှိသေးပါ။')}
            </p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('Invoice No', 'ပြေစာနံပါတ်')}</th>
                    <th>{t('Plan', 'အစီအစဉ်')}</th>
                    <th>{t('Period', 'သက်တမ်းကာလ')}</th>
                    <th>{t('Amount', 'ပမာဏ')}</th>
                    <th style={{ textAlign: 'right' }}>{t('Receipt', 'ပြေစာ')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 'var(--text-xs)' }}>
                        {inv.invoiceNumber}
                      </td>
                      <td>
                        <span className="badge badge-neutral">{inv.planCode}</span>{' '}
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{inv.sourceType}</span>
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatDate(inv.periodStart)} — {formatDate(inv.periodEnd)}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        {formatCurrency(inv.amountMmk)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedInvoice(inv)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <Printer size={13} />
                          {t('Print', 'ပရင့်')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ImageLightboxModal
        isOpen={Boolean(previewImage)}
        src={previewImage?.src || ''}
        alt={previewImage?.title || 'Preview'}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />

      <SubscriptionInvoiceModal
        invoice={selectedInvoice}
        storeName={data.store.name}
        onClose={() => setSelectedInvoice(null)}
      />
    </>
  );
}
