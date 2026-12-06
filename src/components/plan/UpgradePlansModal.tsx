'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import {
  PLAN_FEATURE_DEFINITIONS,
  computeYearlySavedMonths,
  isUnlimitedQuota,
  type AddonPricingDTO,
  type PlanConfigDTO,
} from '@/lib/planHelpers';
import { Check, Loader2, Sparkles, X } from '@/components/ui/Icons';

interface PublicPlansResponse {
  plans: PlanConfigDTO[];
  addonPricing?: AddonPricingDTO;
  trial: { planCode: string; days: number };
  support: {
    phone: string | null;
    viber: string | null;
    email: string | null;
  };
}

interface UpgradePlansModalProps {
  open: boolean;
  onClose: () => void;
  currentPlanCode: string;
  highlightPlanCode?: string;
  canManageBilling?: boolean;
}

export function UpgradePlansModal({
  open,
  onClose,
  currentPlanCode,
  highlightPlanCode = 'PRO',
  canManageBilling = true,
}: UpgradePlansModalProps) {
  const { language, t } = useI18n();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PublicPlansResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch('/api/plans/public', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load plans');
        return (await res.json()) as PublicPlansResponse;
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) {
          setError(t('Failed to load subscription plans', 'Plan အချက်အလက်များ ဖတ်မရပါ'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, t]);

  if (!open) return null;

  const formatQuota = (val: number, unitEn: string, unitMm: string) => {
    if (isUnlimitedQuota(val)) {
      return t('Unlimited', 'အကန့်အသတ်မရှိ');
    }
    return `${val.toLocaleString()} ${language === 'mm' ? unitMm : unitEn}`;
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('Subscription Plans', 'စာရင်းသွင်း Plan များ')}
    >
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 960, width: '95vw', maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div
          className="modal-header"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
        >
          <div>
            <h2 className="heading-3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} strokeWidth={1.75} style={{ color: 'var(--primary)' }} />
              {t('Compare ShwePOS Plans', 'ShwePOS Plan များ နှိုင်းယှဉ်ကြည့်ရန်')}
            </h2>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 2 }}>
              {t(
                'Upgrade anytime with zero data loss. All existing products and sales stay safe.',
                'ဒေတာတစ်ခုမျှ မပျောက်ဘဲ အချိန်မရွေး အဆင့်မြှင့်တင်နိုင်ပါသည်။'
              )}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t('Close', 'ပိတ်မည်')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
        {/* Billing cycle switch */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 8,
            margin: 'var(--space-md) 0 var(--space-lg)',
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${billingCycle === 'MONTHLY' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setBillingCycle('MONTHLY')}
          >
            {t('Monthly', 'လစဉ်')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${billingCycle === 'YEARLY' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setBillingCycle('YEARLY')}
          >
            {(() => {
              const paid = data?.plans.find((p) => p.monthlyPriceMmk > 0 && p.yearlyPriceMmk > 0);
              const saved = paid
                ? computeYearlySavedMonths(paid.monthlyPriceMmk, paid.yearlyPriceMmk)
                : 2;
              return saved > 0
                ? language === 'mm'
                  ? `နှစ်စဉ် (${saved} လစာ သက်သာ)`
                  : `Yearly (Save ${saved} Months)`
                : t('Yearly', 'နှစ်စဉ်');
            })()}
          </button>
        </div>

        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
            <Loader2 size={24} className="spin" />
          </div>
        )}

        {error && (
          <div className="badge badge-danger" style={{ width: '100%', padding: 12, justifyContent: 'center' }}>
            {error}
          </div>
        )}

        {!loading && data && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: 'var(--space-md)',
              }}
            >
              {data.plans.map((plan) => {
                const isCurrent = plan.code === currentPlanCode;
                const isHighlighted = plan.code === highlightPlanCode && !isCurrent;
                const price =
                  billingCycle === 'YEARLY' ? plan.yearlyPriceMmk : plan.monthlyPriceMmk;
                const badgeText = language === 'mm' ? plan.badgeTextMm || plan.badgeTextEn : plan.badgeTextEn;
                const enabledCount = PLAN_FEATURE_DEFINITIONS.filter((f) => plan.features[f.key]).length;

                return (
                  <div
                    key={plan.code}
                    className="glass-card"
                    style={{
                      padding: 'var(--space-lg)',
                      border: isHighlighted
                        ? '2px solid var(--primary)'
                        : isCurrent
                          ? '2px solid var(--success)'
                          : '1px solid var(--border-default)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-md)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <h3 className="heading-4">
                          {language === 'mm' ? plan.nameMm : plan.nameEn}
                        </h3>
                        {isCurrent ? (
                          <span className="badge badge-success">
                            {t('Current Plan', 'လက်ရှိ Plan')}
                          </span>
                        ) : badgeText ? (
                          <span className="badge badge-primary">{badgeText}</span>
                        ) : null}
                      </div>
                      {(plan.descriptionEn || plan.descriptionMm) && (
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
                          {language === 'mm'
                            ? plan.descriptionMm || plan.descriptionEn
                            : plan.descriptionEn || plan.descriptionMm}
                        </p>
                      )}
                    </div>

                    <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                        {price <= 0 ? t('Free', 'အခမဲ့') : formatCurrency(price)}
                      </div>
                      {price > 0 && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {billingCycle === 'YEARLY'
                            ? t('per year', 'တစ်နှစ်လျှင်')
                            : t('per month', 'တစ်လလျှင်')}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        borderTop: '1px solid var(--border-subtle)',
                        paddingTop: 'var(--space-sm)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        fontSize: 'var(--text-xs)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{t('Products', 'ကုန်ပစ္စည်း')}</span>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatQuota(plan.maxProducts, 'items', 'မျိုး')}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{t('Staff', 'ဝန်ထမ်း')}</span>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatQuota(plan.maxUsers, 'users', 'ဦး')}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{t('Monthly Bills', 'လစဉ်ဘောင်ချာ')}</span>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatQuota(plan.maxMonthlySales, 'bills', 'စောင်')}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{t('Stores', 'ဆိုင်ခွဲ')}</span>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatQuota(plan.maxStores, 'stores', 'ဆိုင်')}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{t('Report History', 'အစီရင်ခံစာရက်')}</span>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatQuota(plan.reportHistoryDays, 'days', 'ရက်')}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        borderTop: '1px solid var(--border-subtle)',
                        paddingTop: 'var(--space-sm)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        fontSize: 'var(--text-xs)',
                        flex: 1,
                      }}
                    >
                      <div style={{ fontWeight: 600, marginBottom: 2 }}>
                        {t(
                          `Included Modules (${enabledCount}/${PLAN_FEATURE_DEFINITIONS.length})`,
                          `ပါဝင်သော လုပ်ဆောင်ချက်များ (${enabledCount}/${PLAN_FEATURE_DEFINITIONS.length})`
                        )}
                      </div>
                      {PLAN_FEATURE_DEFINITIONS.map((feat) => {
                        const enabled = plan.features[feat.key];
                        return (
                          <div
                            key={feat.key}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              color: enabled ? 'var(--text-primary)' : 'var(--text-muted)',
                              opacity: enabled ? 1 : 0.55,
                            }}
                          >
                            {enabled ? (
                              <Check size={13} style={{ color: 'var(--success)', flexShrink: 0 }} />
                            ) : (
                              <X size={13} style={{ flexShrink: 0 }} />
                            )}
                            <span>{language === 'mm' ? feat.labelMm : feat.labelEn}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add-On Pricing Strip */}
            {data.addonPricing && (
              <div
                style={{
                  marginTop: 'var(--space-md)',
                  padding: 'var(--space-md)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: 'var(--text-xs)',
                }}
              >
                <div>
                  <strong style={{ fontSize: 'var(--text-sm)' }}>
                    {t('Flexible Pro Add-Ons', 'Pro Plan ထပ်တိုး Add-On များ')}
                  </strong>
                  <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                    {t(
                      'Add extra staff or store branches anytime on an active Pro plan.',
                      'Pro Plan ပေါ်တွင် ဝန်ထမ်းနှင့် ဆိုင်ခွဲများကို လိုအပ်သလောက် ထပ်တိုးနိုင်ပါသည်။'
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontVariantNumeric: 'tabular-nums' }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {language === 'mm'
                        ? `+${data.addonPricing.extraProductPackSize} ကုန်ပစ္စည်း -`
                        : `+${data.addonPricing.extraProductPackSize} Products:`}
                    </span>{' '}
                    <strong style={{ color: 'var(--primary)' }}>
                      {formatCurrency(
                        billingCycle === 'YEARLY'
                          ? data.addonPricing.extraProductYearlyMmk
                          : data.addonPricing.extraProductMonthlyMmk
                      )}
                      /{billingCycle === 'YEARLY' ? t('yr', 'နှစ်') : t('mo', 'လ')}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>{t('+1 Extra User:', '+၁ ဝန်ထမ်း -')}</span>{' '}
                    <strong style={{ color: 'var(--primary)' }}>
                      {formatCurrency(
                        billingCycle === 'YEARLY'
                          ? data.addonPricing.extraUserYearlyMmk
                          : data.addonPricing.extraUserMonthlyMmk
                      )}
                      /{billingCycle === 'YEARLY' ? t('yr', 'နှစ်') : t('mo', 'လ')}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>{t('+1 Extra Branch:', '+၁ ဆိုင်ခွဲ -')}</span>{' '}
                    <strong style={{ color: 'var(--primary)' }}>
                      {formatCurrency(
                        billingCycle === 'YEARLY'
                          ? data.addonPricing.extraBranchYearlyMmk
                          : data.addonPricing.extraBranchMonthlyMmk
                      )}
                      /{billingCycle === 'YEARLY' ? t('yr', 'နှစ်') : t('mo', 'လ')}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* Contact / Upgrade Instructions Footer */}
            <div
              style={{
                marginTop: 'var(--space-lg)',
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 'var(--text-sm)',
              }}
            >
              <div>
                <strong>{t('Ready to upgrade?', 'အဆင့်မြှင့်တင်ရန် အသင့်ဖြစ်ပြီလား?')}</strong>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                  {data.support.phone || data.support.viber || data.support.email
                    ? [
                        data.support.phone ? `${t('Phone', 'ဖုန်း')}: ${data.support.phone}` : null,
                        data.support.viber ? `Viber: ${data.support.viber}` : null,
                        data.support.email ? `Email: ${data.support.email}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')
                    : t(
                        'Contact your ShwePOS administrator to activate KBZPay / WavePay or a Prepaid Voucher.',
                        'KBZPay / WavePay သို့မဟုတ် Voucher Code ဖြင့် Plan အဆင့်မြှင့်ရန် ShwePOS စီမံခန့်ခွဲသူထံ ဆက်သွယ်ပါ။'
                      )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {canManageBilling ? (
                  <Link
                    href="/billing"
                    className="btn btn-primary btn-sm"
                    onClick={onClose}
                  >
                    {t('Go to Billing & Upgrade', 'ငွေပေးချေပြီး အဆင့်မြှင့်မည်')}
                  </Link>
                ) : (
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {t('Ask your Store Owner to upgrade', 'ဆိုင်ပိုင်ရှင်ထံ ဆက်သွယ်၍ အဆင့်မြှင့်ပါ')}
                  </span>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                  {t('Close', 'ပိတ်မည်')}
                </button>
              </div>
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
