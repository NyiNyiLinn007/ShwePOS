'use client';

import { useState } from 'react';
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
import { Check, Package, Sparkles, Store, Users, X } from '@/components/ui/Icons';

interface PricingCardsSectionProps {
  plans: PlanConfigDTO[];
  addonPricing?: AddonPricingDTO;
  trialDays: number;
  trialPlanCode: string;
  allowSelfRegistration?: boolean;
}

export function PricingCardsSection({
  plans,
  addonPricing,
  trialDays,
  trialPlanCode,
  allowSelfRegistration = true,
}: PricingCardsSectionProps) {
  const { language, t } = useI18n();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');

  const firstPaidPlan = plans.find((p) => p.monthlyPriceMmk > 0 && p.yearlyPriceMmk > 0);
  const savedMonths = firstPaidPlan
    ? computeYearlySavedMonths(firstPaidPlan.monthlyPriceMmk, firstPaidPlan.yearlyPriceMmk)
    : 2;

  const formatQuota = (
    val: number,
    singularEn: string,
    pluralEn: string,
    unitMm: string
  ) => {
    if (isUnlimitedQuota(val)) {
      return t('Unlimited', 'အကန့်အသတ်မရှိ');
    }
    const unit = language === 'mm' ? unitMm : val === 1 ? singularEn : pluralEn;
    return `${val.toLocaleString()} ${unit}`;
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
            {savedMonths > 0
              ? language === 'mm'
                ? `နှစ်စဉ်ပေးချေမှု (${savedMonths} လစာ သက်သာ)`
                : `Yearly Billing (Save ${savedMonths} Months)`
              : t('Yearly Billing', 'နှစ်စဉ်ပေးချေမှု')}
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
                    {formatQuota(plan.maxProducts, 'item', 'items', 'မျိုး')}
                    {plan.code !== 'FREE' && !isUnlimitedQuota(plan.maxProducts)
                      ? ` ${t('(+ Add-on)', '(+ ထပ်တိုးနိုင်)')}`
                      : ''}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Staff Users', 'ဝန်ထမ်း')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.maxUsers, 'user', 'users', 'ဦး')}
                    {plan.code !== 'FREE' && !isUnlimitedQuota(plan.maxUsers)
                      ? ` ${t('(+ Add-on)', '(+ ထပ်တိုးနိုင်)')}`
                      : ''}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Monthly Sales', 'လစဉ်ဘောင်ချာ')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.maxMonthlySales, 'bill/mo', 'bills/mo', 'စောင်/လ')}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Store Branches', 'ဆိုင်ခွဲ')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.maxStores, 'store', 'stores', 'ဆိုင်')}
                    {plan.code !== 'FREE' && !isUnlimitedQuota(plan.maxStores)
                      ? ` ${t('(+ Add-on)', '(+ ထပ်တိုးနိုင်)')}`
                      : ''}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t('Report History', 'အစီရင်ခံစာရက်')}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatQuota(plan.reportHistoryDays, 'day', 'days', 'ရက်')}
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

      {addonPricing &&
        (addonPricing.extraProductMonthlyMmk > 0 ||
          addonPricing.extraUserMonthlyMmk > 0 ||
          addonPricing.extraBranchMonthlyMmk > 0) && (
        <div
          className="glass-card"
          style={{
            marginTop: 24,
            padding: 'var(--space-xl)',
            border: '1px solid var(--border-default)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 16,
            }}
          >
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>
                {t('Flexible Add-Ons (Pay As You Grow)', 'လိုအပ်သလောက် ထပ်တိုးနိုင်သော Add-On များ')}
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
                {t(
                  'Available on Pro plan — add only the extra products, staff accounts, or store branches your business needs.',
                  'Pro Plan အသုံးပြုသူများအတွက် — သင့်ဆိုင်တွင် တကယ်လိုအပ်သည့် ကုန်ပစ္စည်း၊ ဝန်ထမ်းဦးရေနှင့် ဆိုင်ခွဲအရေအတွက်အတိုင်းသာ ထပ်တိုးပေးချေနိုင်ပါသည်။'
                )}
              </p>
            </div>
            <span className="badge badge-primary">{t('Pro Plan Add-On', 'Pro Plan ထပ်တိုး')}</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gap: 14,
            }}
          >
            <div
              style={{
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-default)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--primary)',
                    flexShrink: 0,
                  }}
                >
                  <Package size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                    {language === 'mm'
                      ? `+${addonPricing.extraProductPackSize.toLocaleString()} ကုန်ပစ္စည်း ထပ်တိုး`
                      : `+${addonPricing.extraProductPackSize.toLocaleString()} Extra Products`}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {t('Expand active product catalog capacity', 'ကုန်ပစ္စည်းစာရင်း ထပ်တိုးနိုင်သည်')}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--primary)' }}>
                  {formatCurrency(
                    billingCycle === 'YEARLY'
                      ? addonPricing.extraProductYearlyMmk
                      : addonPricing.extraProductMonthlyMmk
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {billingCycle === 'YEARLY'
                    ? language === 'mm'
                      ? `${addonPricing.extraProductPackSize} မျိုး / နှစ်`
                      : `per ${addonPricing.extraProductPackSize} / yr`
                    : language === 'mm'
                      ? `${addonPricing.extraProductPackSize} မျိုး / လ`
                      : `per ${addonPricing.extraProductPackSize} / mo`}
                </div>
              </div>
            </div>
            <div
              style={{
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-default)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--primary)',
                    flexShrink: 0,
                  }}
                >
                  <Users size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                    {t('+1 Extra Staff User', '+၁ ဝန်ထမ်းအကောင့် ထပ်တိုး')}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {t('Cashier, Manager, or Custom Role', 'ငွေကိုင်၊ မန်နေဂျာ သို့မဟုတ် စိတ်ကြိုက်ရာထူး')}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--primary)' }}>
                  {formatCurrency(
                    billingCycle === 'YEARLY'
                      ? addonPricing.extraUserYearlyMmk
                      : addonPricing.extraUserMonthlyMmk
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {billingCycle === 'YEARLY' ? t('per user / yr', 'တစ်ဦး / နှစ်') : t('per user / mo', 'တစ်ဦး / လ')}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-default)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--primary)',
                    flexShrink: 0,
                  }}
                >
                  <Store size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                    {t('+1 Extra Store Branch', '+၁ ဆိုင်ခွဲ ထပ်တိုး')}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {t('Separate stock, shifts & reports per branch', 'ဆိုင်ခွဲအလိုက် လက်ကျန်၊ အဆိုင်းနှင့် စာရင်းသီးသန့်')}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--primary)' }}>
                  {formatCurrency(
                    billingCycle === 'YEARLY'
                      ? addonPricing.extraBranchYearlyMmk
                      : addonPricing.extraBranchMonthlyMmk
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {billingCycle === 'YEARLY' ? t('per branch / yr', 'တစ်ဆိုင် / နှစ်') : t('per branch / mo', 'တစ်ဆိုင် / လ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
