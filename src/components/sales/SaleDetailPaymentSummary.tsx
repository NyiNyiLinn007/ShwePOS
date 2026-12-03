'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { getPaymentMethodLabel, type SaleRecord } from '@/lib/saleHelpers';

interface SaleDetailPaymentSummaryProps {
  sale: SaleRecord;
}

export function SaleDetailPaymentSummary({ sale }: SaleDetailPaymentSummaryProps) {
  const { t } = useI18n();
  const checkoutLegs = sale.payments?.filter((p) => p.type !== 'DEBT_REPAYMENT') ?? [];
  const repaymentLegs = sale.payments?.filter((p) => p.type === 'DEBT_REPAYMENT') ?? [];

  return (
    <div
      style={{
        maxWidth: 420,
        marginLeft: 'auto',
        padding: 'var(--space-lg)',
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-color)',
        marginBottom: 'var(--space-xl)',
      }}
    >
      <SummaryRow label={t('subtotal')} value={formatCurrency(sale.subtotal)} />
      {sale.discountAmount > 0 && (
        <SummaryRow
          label={t('discount')}
          value={`-${formatCurrency(sale.discountAmount)}`}
          danger
        />
      )}
      {sale.taxAmount > 0 && (
        <SummaryRow label={t('Tax', 'အခွန်')} value={formatCurrency(sale.taxAmount)} />
      )}
      {sale.status === 'PARTIALLY_REFUNDED' &&
        sale.subtotal - sale.discountAmount + sale.taxAmount > sale.totalAmount && (
          <SummaryRow
            label={t('Refunded Amount', 'ပြန်အမ်းငွေ')}
            value={`-${formatCurrency(
              sale.subtotal - sale.discountAmount + sale.taxAmount - sale.totalAmount
            )}`}
            danger
          />
        )}
      {sale.status === 'REFUNDED' && (
        <SummaryRow
          label={t('Refunded Amount', 'ပြန်အမ်းငွေ')}
          value={`-${formatCurrency(sale.totalAmount)}`}
          danger
        />
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          paddingTop: 'var(--space-sm)',
          marginTop: 'var(--space-sm)',
          borderTop: '2px solid var(--border-color)',
          fontWeight: 700,
          fontSize: 'var(--text-lg)',
        }}
      >
        <span>{t('Total', 'စုစုပေါင်း')}</span>
        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--primary)' }}>
          {formatCurrency(sale.totalAmount)}
        </span>
      </div>

      {/* Split Payments & Linked Debt Repayments Breakdown */}
      {checkoutLegs.length > 0 && (
        <div
          style={{
            marginTop: 'var(--space-sm)',
            paddingTop: 'var(--space-sm)',
            borderTop: '1px dashed var(--border-color)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: 4,
            }}
          >
            {t('Payment Breakdown', 'ငွေပေးချေမှု အသေးစိတ်')}
          </div>
          {checkoutLegs.map((p) => (
            <SummaryRow
              key={p.id}
              label={`${getPaymentMethodLabel(p.method, t)}${p.reference ? ` (${p.reference})` : ''}`}
              value={formatCurrency(p.amount)}
            />
          ))}
        </div>
      )}
      {repaymentLegs.length > 0 && (
        <div
          style={{
            marginTop: 'var(--space-sm)',
            paddingTop: 'var(--space-sm)',
            borderTop: '1px dashed var(--border-color)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              color: 'var(--success)',
              marginBottom: 4,
            }}
          >
            {t('Debt Repayments Applied', 'ဆပ်ထားသော အကြွေးငွေများ')}
          </div>
          {repaymentLegs.map((p) => (
            <SummaryRow
              key={p.id}
              label={`${getPaymentMethodLabel(p.method, t)}${p.reference ? ` (${p.reference})` : ''}`}
              value={formatCurrency(p.amount)}
            />
          ))}
        </div>
      )}

      <div style={{ marginTop: 'var(--space-md)' }}>
        <SummaryRow label={t('Paid', 'ပေးငွေ')} value={formatCurrency(sale.paidAmount)} />
        {sale.changeAmount > 0 && (
          <SummaryRow
            label={t('Change', 'ပြန်အမ်းငွေ')}
            value={formatCurrency(sale.changeAmount)}
          />
        )}
        {(sale.dueAmount ?? 0) > 0 && (
          <SummaryRow
            label={t('Due (Credit)', 'ကြွေးကျန်')}
            value={formatCurrency(sale.dueAmount ?? 0)}
            danger
          />
        )}
        {((sale.pointsEarned ?? 0) > 0 || (sale.pointsRedeemed ?? 0) > 0) && (
          <div
            style={{
              marginTop: 'var(--space-xs)',
              paddingTop: 'var(--space-xs)',
              borderTop: '1px dashed var(--border-color)',
            }}
          >
            {(sale.pointsRedeemed ?? 0) > 0 && (
              <SummaryRow
                label={t('Points Redeemed', 'သုံးခဲ့သည့်ပွိုင့်')}
                value={`-${sale.pointsRedeemed} pts`}
              />
            )}
            {(sale.pointsEarned ?? 0) > 0 && (
              <SummaryRow
                label={t('Points Earned', 'ရရှိသည့်ပွိုင့်')}
                value={`+${sale.pointsEarned} pts`}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  danger,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        marginBottom: 'var(--space-xs)',
        fontSize: 'var(--text-sm)',
      }}
    >
      <span style={{ color: danger ? 'var(--danger)' : 'var(--text-muted)' }}>{label}</span>
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          color: danger ? 'var(--danger)' : undefined,
        }}
      >
        {value}
      </span>
    </div>
  );
}
