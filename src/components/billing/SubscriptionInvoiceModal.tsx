'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { printElementById } from '@/lib/print';
import { Printer, X } from '@/components/ui/Icons';

export interface SubscriptionInvoiceItem {
  id: string;
  invoiceNumber: string;
  requestType?: string;
  planCode: string;
  billingCycle: string;
  extraProductQty?: number;
  extraProductUnits?: number;
  extraUserQty?: number;
  extraBranchQty?: number;
  amountMmk: number;
  sourceType: string;
  periodStart: string;
  periodEnd: string;
  issuedAt: string;
}

interface SubscriptionInvoiceModalProps {
  invoice: SubscriptionInvoiceItem | null;
  storeName: string;
  onClose: () => void;
}

export function SubscriptionInvoiceModal({
  invoice,
  storeName,
  onClose,
}: SubscriptionInvoiceModalProps) {
  const { t } = useI18n();
  const [paperSize, setPaperSize] = useState<'A4' | '80mm'>('A4');

  if (!invoice) return null;

  const sourceLabel =
    invoice.sourceType === 'SLIP_APPROVAL'
      ? t('KBZPay / WavePay Approved', 'KBZPay / WavePay အတည်ပြုပြီး')
      : invoice.sourceType === 'VOUCHER'
        ? t('Prepaid Voucher', 'Prepaid Voucher ကုဒ်')
        : t('Admin Grant', 'Admin ခွင့်ပြုချက်');

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 580, width: '95vw' }}
      >
        <div
          className="modal-header"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
        >
          <h3 className="heading-4">{t('Subscription Invoice', 'စာရင်းသွင်းမှု ပြေစာ')}</h3>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${paperSize === 'A4' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPaperSize('A4')}
            >
              A4
            </button>
            <button
              type="button"
              className={`btn btn-sm ${paperSize === '80mm' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPaperSize('80mm')}
            >
              80mm
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                printElementById('subscription-invoice-print', {
                  title: `ShwePOS Invoice ${invoice.invoiceNumber}`,
                  paperSize,
                })
              }
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Printer size={14} />
              {t('Print', 'ပရင့်ထုတ်မည်')}
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
        <div
          id="subscription-invoice-print"
          style={{
            padding: 20,
            background: '#FFFFFF',
            color: '#0F172A',
            borderRadius: 'var(--radius-md)',
            border: '1px solid #E2E8F0',
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0F172A', paddingBottom: 12, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>ShwePOS</div>
              <div style={{ fontSize: 11, color: '#475569' }}>
                {t('Subscription Billing Receipt', 'စာရင်းသွင်း ငွေပေးချေမှု ပြေစာ')}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 13 }}>{invoice.invoiceNumber}</div>
              <div style={{ fontSize: 11, color: '#475569' }}>{formatDateTime(invoice.issuedAt)}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 11, color: '#64748B' }}>{t('Billed Store', 'ဆိုင်အမည်')}</div>
              <div style={{ fontWeight: 700 }}>{storeName}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: '#64748B' }}>{t('Activation Method', 'အသက်သွင်းနည်း')}</div>
              <div style={{ fontWeight: 600 }}>{sourceLabel}</div>
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #CBD5E1', textAlign: 'left', fontSize: 11, color: '#475569' }}>
                <th style={{ padding: '6px 0' }}>{t('Plan & Period', 'Plan နှင့် သက်တမ်း')}</th>
                <th style={{ padding: '6px 0', textAlign: 'right' }}>{t('Amount', 'ပမာဏ')}</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid #E2E8F0' }}>
                <td style={{ padding: '10px 0' }}>
                  <div style={{ fontWeight: 700 }}>
                    {invoice.requestType === 'ADDON'
                      ? `ShwePOS ${t('Add-On Slots', 'ထပ်တိုး Add-On')} (${invoice.billingCycle})`
                      : `ShwePOS ${invoice.planCode} (${invoice.billingCycle})`}
                  </div>
                  {((invoice.extraProductUnits ?? 0) > 0 ||
                    (invoice.extraUserQty ?? 0) > 0 ||
                    (invoice.extraBranchQty ?? 0) > 0) && (
                    <div style={{ fontSize: 12, color: '#0F172A', marginTop: 2 }}>
                      {[
                        (invoice.extraProductUnits ?? 0) > 0
                          ? `+${invoice.extraProductUnits!.toLocaleString()} ${t('Extra Products', 'ကုန်ပစ္စည်းအပို')}`
                          : null,
                        (invoice.extraUserQty ?? 0) > 0
                          ? `+${invoice.extraUserQty} ${t('Extra Staff Users', 'ဝန်ထမ်းအပို')}`
                          : null,
                        (invoice.extraBranchQty ?? 0) > 0
                          ? `+${invoice.extraBranchQty} ${t('Extra Store Branches', 'ဆိုင်ခွဲအပို')}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: '#475569' }}>
                    {formatDate(invoice.periodStart)} — {formatDate(invoice.periodEnd)}
                  </div>
                </td>
                <td style={{ padding: '10px 0', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {invoice.amountMmk > 0
                    ? formatCurrency(invoice.amountMmk)
                    : `${formatCurrency(0)} (${t('Voucher/Grant', 'Voucher/ခွင့်ပြုချက်')})`}
                </td>
              </tr>
            </tbody>
          </table>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 15, paddingTop: 6 }}>
            <span>{t('TOTAL PAID', 'စုစုပေါင်း ပေးချေငွေ')}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(invoice.amountMmk)}</span>
          </div>

          <div style={{ marginTop: 18, paddingTop: 10, borderTop: '1px dashed #CBD5E1', fontSize: 11, color: '#64748B', textAlign: 'center' }}>
            {t('Thank you for choosing ShwePOS — Official Subscription Receipt', 'ShwePOS ကို ရွေးချယ်အသုံးပြုသည့်အတွက် ကျေးဇူးတင်ပါသည်')}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
