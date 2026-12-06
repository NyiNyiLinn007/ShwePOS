'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { Printer, ZoomIn } from '@/components/ui/Icons';
import type { SubscriptionInvoiceItem } from '@/components/billing/SubscriptionInvoiceModal';
import {
  getBillingStatusBadge,
  type BillingPaymentRequestItem,
} from '@/components/billing/billingHelpers';

interface BillingHistoryTablesProps {
  requests: BillingPaymentRequestItem[];
  invoices: SubscriptionInvoiceItem[];
  onPreviewImage: (preview: { src: string; title: string }) => void;
  onSelectInvoice: (invoice: SubscriptionInvoiceItem) => void;
}

export function BillingHistoryTables({
  requests,
  invoices,
  onPreviewImage,
  onSelectInvoice,
}: BillingHistoryTablesProps) {
  const { t } = useI18n();

  return (
    <>
      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ marginBottom: 'var(--space-md)' }}>
          {t('Payment Verification Requests', 'တင်သွင်းထားသော ငွေလွှဲဘောင်ချာများ')}
        </h3>
        {requests.length === 0 ? (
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
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontSize: 'var(--text-xs)', fontVariantNumeric: 'tabular-nums' }}>
                      {formatDateTime(r.createdAt)}
                    </td>
                    <td>
                      <div>
                        {r.requestType === 'ADDON' ? (
                          <span className="badge badge-primary" style={{ marginRight: 6 }}>
                            ADD-ON
                          </span>
                        ) : (
                          <strong>{r.targetPlanCode}</strong>
                        )}{' '}
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>({r.billingCycle})</span>
                      </div>
                      {(r.extraProductUnits > 0 || r.extraUserQty > 0 || r.extraBranchQty > 0) && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--primary)', marginTop: 2 }}>
                          {[
                            r.extraProductUnits > 0 ? `+${r.extraProductUnits.toLocaleString()} ${t('Products', 'ကုန်ပစ္စည်း')}` : null,
                            r.extraUserQty > 0 ? `+${r.extraUserQty} ${t('Users', 'ဝန်ထမ်း')}` : null,
                            r.extraBranchQty > 0 ? `+${r.extraBranchQty} ${t('Branches', 'ဆိုင်ခွဲ')}` : null,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)' }}>
                      <div>{r.paymentProvider}</div>
                      <div style={{ fontFamily: 'var(--font-mono)' }}>{r.transactionRef}</div>
                    </td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                      {formatCurrency(r.amountMmk)}
                    </td>
                    <td>
                      <span className={`badge ${getBillingStatusBadge(r.status)}`}>{r.status}</span>
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)' }}>
                      {r.slipImage && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            onPreviewImage({
                              src: r.slipImage!,
                              title: `${r.paymentProvider} • ${r.transactionRef}`,
                            })
                          }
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

      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ marginBottom: 'var(--space-md)' }}>
          {t('Subscription Invoices & Receipts', 'စာရင်းသွင်းမှု ပြေစာမှတ်တမ်း')}
        </h3>
        {invoices.length === 0 ? (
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
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 'var(--text-xs)' }}>
                      {inv.invoiceNumber}
                    </td>
                    <td>
                      <div>
                        {inv.requestType === 'ADDON' ? (
                          <span className="badge badge-primary">ADD-ON</span>
                        ) : (
                          <span className="badge badge-neutral">{inv.planCode}</span>
                        )}{' '}
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{inv.sourceType}</span>
                      </div>
                      {((inv.extraProductUnits ?? 0) > 0 || (inv.extraUserQty ?? 0) > 0 || (inv.extraBranchQty ?? 0) > 0) && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--primary)', marginTop: 2 }}>
                          {[
                            (inv.extraProductUnits ?? 0) > 0
                              ? `+${inv.extraProductUnits!.toLocaleString()} ${t('Products', 'ကုန်ပစ္စည်း')}`
                              : null,
                            (inv.extraUserQty ?? 0) > 0
                              ? `+${inv.extraUserQty} ${t('Users', 'ဝန်ထမ်း')}`
                              : null,
                            (inv.extraBranchQty ?? 0) > 0
                              ? `+${inv.extraBranchQty} ${t('Branches', 'ဆိုင်ခွဲ')}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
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
                        onClick={() => onSelectInvoice(inv)}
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
    </>
  );
}
