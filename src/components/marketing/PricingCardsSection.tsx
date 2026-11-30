'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import {
  PLAN_FEATURE_DEFINITIONS,
  isUnlimitedQuota,
  type PlanConfigDTO,
} from '@/lib/planHelpers';
import { Check, Sparkles, X } from '@/components/ui/Icons';

interface PricingCardsSectionProps {
  plans: PlanConfigDTO[];
  trialDays: number;
  trialPlanCode: string;
  allowSelfRegistration?: boolean;
}

export function PricingCardsSection({
  plans,
  trialDays,
  trialPlanCode,
  allowSelfRegistration = true,
}: PricingCardsSectionProps) {
  const { language, t } = useI18n();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');

  const formatQuota = (val: number, unitEn: string, unitMm: string) => {
    if (isUnlimitedQuota(val)) {
      return t('Unlimited', 'အကန့်အသတ်မရှိ');
    }
    return `${val.toLocaleString()} ${language === 'mm' ? unitMm : unitEn}`;
  };

  return (
    <section
      id="pricing"
      style={{
        maxWidth: 1180,
        margin: '0 auto',
        padding: '64px clamp(16px, 3vw, 28px)',
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: 680, margin: '0 auto 32px' }}>
        <span className="badge badge-primary" style={{ marginBottom: 10 }}>
          <Sparkles size={12} style={{ marginRight: 5 }} />
          {trialDays > 0
            ? language === 'mm'
              ? `${trialDays} ရက် အခမဲ့ ${trialPlanCode} အစမ်းသုံး ပါဝင်သည်`
              : `${trialDays}-Day Free ${trialPlanCode} Trial Included`
            : t('Transparent Myanmar Kyat Pricing', 'ပွင့်လင်းမြင်သာသော မြန်မာကျပ် ဈေးနှုန်းများ')}
        </span>
        <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 800, marginBottom: 8 }}>
          {t('Simple Plans That Grow With Your Shop', 'သင့်ဆိုင်နှင့်အတူ တိုးတက်နိုင်သော ရိုးရှင်းသည့် Plan များ')}
        </h2>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          {t(
            'Pay easily via KBZPay, WavePay, or Prepaid Voucher. Downgrade anytime with zero data loss.',
            'KBZPay, WavePay သို့မဟုတ် Voucher Code ဖြင့် လွယ်ကူစွာ ပေးချေနိုင်ပြီး ဒေတာမပျောက်ဘဲ Plan ပြောင်းလဲနိုင်ပါသည်။'
          )}
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
          <button
            type="button"
            className={`btn btn-sm ${billingCycle === 'MONTHLY' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setBillingCycle('MONTHLY')}
          >
            {t('Monthly Billing', 'လစဉ်ပေးချေမှု')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${billingCycle === 'YEARLY' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setBillingCycle('YEARLY')}
          >
            {t('Yearly Billing (Save 2 Months)', 'နှစ်စဉ်ပေးချေမှု (၂ လစာ သက်သာ)')}
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: 20,
          alignItems: 'stretch',
        }}
      >
        {plans.map((plan) => {
          const isHighlighted =
            plan.code === (trialDays > 0 && trialPlanCode !== 'FREE' ? trialPlanCode : 'PRO');
          const price =
            billingCycle === 'YEARLY' ? plan.yearlyPriceMmk : plan.monthlyPriceMmk;
          const badge =
            language === 'mm' ? plan.badgeTextMm || plan.badgeTextEn : plan.badgeTextEn;

          return (
            <div
              key={plan.code}
              className="glass-card"
              style={{
                padding: 'var(--space-xl)',
                border: isHighlighted
                  ? '2px solid var(--primary)'
                  : '1px solid var(--border-default)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                    {language === 'mm' ? plan.nameMm : plan.nameEn}
                  </h3>
                  {badge && <span className="badge badge-primary">{badge}</span>}
                </div>
                {(plan.descriptionEn || plan.descriptionMm) && (
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.6 }}>
                    {language === 'mm'
                      ? plan.descriptionMm || plan.descriptionEn
                      : plan.descriptionEn || plan.descriptionMm}
                  </p>
                )}
              </div>

              <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                <div style={{ fontSize: '1.85rem', fontWeight: 800 }}>
                  {price <= 0 ? t('Free', 'အခမဲ့') : formatCurrency(price)}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {price <= 0
                    ? t('Forever free starter tier', 'အမြဲတမ်း အခမဲ့ အစပြုအဆင့်')
                    : billingCycle === 'YEARLY'
                      ? t('per year (MMK)', 'တစ်နှစ်လျှင် (ကျပ်)')
                      : t('per month (MMK)', 'တစ်လလျှင် (ကျပ်)')}
                </div>
              </div>

              {allowSelfRegistration ? (
                <Link
                  href="/register"
                  className={`btn ${isHighlighted ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  {plan.code === 'FREE'
                    ? t('Get Started Free', 'အခမဲ့ စတင်မည်')
                    : trialDays > 0 && plan.code === trialPlanCode
                      ? language === 'mm'
                        ? `${trialDays} ရက် အခမဲ့ စမ်းသုံးမည်`
                        : `Start ${trialDays}-Day Free Trial`
                      : t('Choose Plan', 'Plan ရွေးမည်')}
                </Link>
              ) : (
                <Link href="/login" className="btn btn-secondary" style={{ width: '100%', justifyContent: 'center' }}>
                  {t('Sign In', 'ဝင်ရောက်မည်')}
                </Link>
              )}

              <div
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  fontSize: 'var(--text-xs)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Active Products', 'ကုန်ပစ္စည်း')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.maxProducts, 'items', 'မျိုး')}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Staff Users', 'ဝန်ထမ်း')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.maxUsers, 'users', 'ဦး')}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Monthly Sales', 'လစဉ်ဘောင်ချာ')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.maxMonthlySales, 'bills/mo', 'စောင်/လ')}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Store Branches', 'ဆိုင်ခွဲ')}</span>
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
                  paddingTop: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 'var(--text-xs)',
                  flex: 1,
                }}
              >
                {PLAN_FEATURE_DEFINITIONS.map((feat) => {
                  const enabled = plan.features[feat.key];
                  return (
                    <div
                      key={feat.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 7,
                        color: enabled ? 'var(--text-primary)' : 'var(--text-muted)',
                        opacity: enabled ? 1 : 0.5,
                      }}
                    >
                      {enabled ? (
                        <Check size={14} style={{ color: 'var(--success)', flexShrink: 0 }} />
                      ) : (
                        <X size={14} style={{ flexShrink: 0 }} />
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
    </section>
  );
}
