'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/utils';
import { getRemainingDays, type QuotaUsageEvaluation } from '@/lib/planHelpers';
import {
  getBillingStatusBadge,
  type BillingSummaryData,
} from '@/components/billing/billingHelpers';

interface BillingPlanUsageCardProps {
  store: BillingSummaryData['store'];
  usage: BillingSummaryData['usage'];
  isIndefiniteActivePaid: boolean;
}

export function BillingPlanUsageCard({
  store,
  usage,
  isIndefiniteActivePaid,
}: BillingPlanUsageCardProps) {
  const { t } = useI18n();

  const expiryDate =
    store.subscriptionStatus === 'TRIALING'
      ? store.trialEndsAt
      : store.subscriptionStatus === 'PAST_DUE'
        ? store.graceEndsAt ?? store.currentPeriodEnd
        : store.currentPeriodEnd ?? store.trialEndsAt;
  const daysRemaining = getRemainingDays(expiryDate);

  const usageMeters: Array<{ labelEn: string; labelMm: string; stat: QuotaUsageEvaluation }> = [
    { labelEn: 'Active Products', labelMm: 'ကုန်ပစ္စည်း', stat: usage.products },
    { labelEn: 'Staff Members', labelMm: 'ဝန်ထမ်း', stat: usage.users },
    { labelEn: 'Monthly Bills', labelMm: 'လစဉ်ဘောင်ချာ', stat: usage.monthlySales },
    { labelEn: 'Store Branches', labelMm: 'ဆိုင်ခွဲ', stat: usage.stores },
  ];

  return (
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
            {t('Active Store', 'လက်ရှိ ဆိုင်')} — {store.name}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
            <h2 className="heading-3" style={{ margin: 0 }}>
              {store.effectivePlanCode} {t('Plan', 'အစီအစဉ်')}
            </h2>
            <span className={`badge ${getBillingStatusBadge(store.subscriptionStatus)}`}>
              {store.subscriptionStatus}
            </span>
            {store.addonSlots?.activeExtraProductSlots > 0 && (
              <span className="badge badge-primary" style={{ fontVariantNumeric: 'tabular-nums' }}>
                +{store.addonSlots.activeExtraProductSlots.toLocaleString()} {t('Extra Products', 'ကုန်ပစ္စည်းအပို')}
                {store.addonSlots.extraProductSlotsEndsAt
                  ? ` (${formatDate(store.addonSlots.extraProductSlotsEndsAt)})`
                  : ''}
              </span>
            )}
            {store.addonSlots?.activeExtraUserSlots > 0 && (
              <span className="badge badge-primary" style={{ fontVariantNumeric: 'tabular-nums' }}>
                +{store.addonSlots.activeExtraUserSlots} {t('Extra Users', 'ဝန်ထမ်းအပို')}
                {store.addonSlots.extraUserSlotsEndsAt
                  ? ` (${formatDate(store.addonSlots.extraUserSlotsEndsAt)})`
                  : ''}
              </span>
            )}
            {store.addonSlots?.activeExtraBranchSlots > 0 && (
              <span className="badge badge-primary" style={{ fontVariantNumeric: 'tabular-nums' }}>
                +{store.addonSlots.activeExtraBranchSlots} {t('Extra Branches', 'ဆိုင်ခွဲအပို')}
                {store.addonSlots.extraBranchSlotsEndsAt
                  ? ` (${formatDate(store.addonSlots.extraBranchSlotsEndsAt)})`
                  : ''}
              </span>
            )}
          </div>
        </div>

        {expiryDate ? (
          <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {store.subscriptionStatus === 'TRIALING'
                ? t('Trial Ends', 'အစမ်းသုံး ကုန်ဆုံးရက်')
                : store.subscriptionStatus === 'EXPIRED'
                  ? t('Expired On', 'သက်တမ်းကုန်ဆုံးခဲ့သည့်ရက်')
                  : t('Valid Until', 'သက်တမ်းကုန်ဆုံးရက်')}
            </div>
            <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
              {formatDate(expiryDate)}
              {daysRemaining !== null && store.subscriptionStatus !== 'EXPIRED' && (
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
  );
}
