'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { formatCurrency, formatDate, formatQuantity } from '@/lib/utils';
import { printElementById } from '@/lib/print';
import { Printer, ShoppingCart, X } from '@/components/ui/Icons';
import type { QuotationDTO } from '@/types';
import { isQuotationExpired } from '@/components/quotations/quotationHelpers';

interface QuotationPrintModalProps {
  quotation: QuotationDTO | null;
  onLoadToPos: (quote: QuotationDTO) => void;
  onClose: () => void;
}

export function QuotationPrintModal({
  quotation,
  onLoadToPos,
  onClose,
}: QuotationPrintModalProps) {
  const { language, t } = useI18n();
  const businessName = useSettingsStore((s) => s.businessName);
  const businessNameMm = useSettingsStore((s) => s.businessNameMm);
  const businessAddress = useSettingsStore((s) => s.address);
  const businessPhone = useSettingsStore((s) => s.phone);

  if (!quotation) return null;

  const hasItemDiscounts = (quotation.items ?? []).some(
    (it) => Number(it.discount || 0) > 0
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 740 }}>
        <div className="modal-header">
          <h2 className="modal-title">
            {t('Proforma Quotation', 'ဈေးနှုန်းကမ်းလှမ်းလွှာ')} — {quotation.quoteNumber}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <div
            id="quotation-a4-print"
            style={{
              background: '#ffffff',
              color: '#000000',
              padding: 28,
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #0f172a', paddingBottom: 14, marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>
                  {businessName} {businessNameMm ? `(${businessNameMm})` : ''}
                </div>
                {businessAddress && <div style={{ fontSize: 12, color: '#334155' }}>{businessAddress}</div>}
                {businessPhone && <div style={{ fontSize: 12, color: '#334155' }}>Tel: {businessPhone}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#b45309' }}>
                  {t('QUOTATION / PROFORMA', 'ဈေးနှုန်းကမ်းလှမ်းလွှာ')}
                </div>
                <div style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 700 }}>{quotation.quoteNumber}</div>
                <div style={{ fontSize: 11, color: '#475569' }}>
                  {t('Date', 'ရက်စွဲ')}: {formatDate(quotation.createdAt)} ·{' '}
                  {t('Valid Until', 'သက်တမ်း')}: {formatDate(quotation.validUntil)}
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 14, fontSize: 12 }}>
              <strong>{t('Prepared For', 'လက်ခံသူ')}:</strong>{' '}
              {quotation.customer?.name || quotation.customerName || t('Walk-in Customer', 'ဝယ်ယူသူ')}
              {(quotation.customer?.phone || quotation.customerPhone) &&
                ` (${quotation.customer?.phone || quotation.customerPhone})`}
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 16 }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #0f172a' }}>
                  <th style={{ padding: 6, textAlign: 'left' }}>#</th>
                  <th style={{ padding: 6, textAlign: 'left' }}>{t('Item Description', 'ပစ္စည်းအမည်')}</th>
                  <th style={{ padding: 6, textAlign: 'right' }}>{t('Qty', 'အရေအတွက်')}</th>
                  <th style={{ padding: 6, textAlign: 'right' }}>{t('Unit Price', 'တစ်ခုဈေး')}</th>
                  {hasItemDiscounts && (
                    <th style={{ padding: 6, textAlign: 'right' }}>{t('Discount', 'လျှော့ဈေး')}</th>
                  )}
                  <th style={{ padding: 6, textAlign: 'right' }}>{t('Total', 'စုစုပေါင်း')}</th>
                </tr>
              </thead>
              <tbody>
                {(quotation.items ?? []).map((item, i) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: 6 }}>{i + 1}</td>
                    <td style={{ padding: 6 }}>
                      <div style={{ fontWeight: 600 }}>
                        {language === 'mm' && item.product?.nameMm
                          ? item.product.nameMm
                          : item.product?.name}
                      </div>
                      {item.product?.sku && (
                        <div style={{ fontSize: 10, color: '#64748b' }}>{item.product.sku}</div>
                      )}
                    </td>
                    <td style={{ padding: 6, textAlign: 'right', fontFamily: 'monospace' }}>
                      {formatQuantity(item.quantity, item.unitName || item.product?.unit)}{' '}
                      {item.unitName || item.product?.unit}
                    </td>
                    <td style={{ padding: 6, textAlign: 'right', fontFamily: 'monospace' }}>
                      {formatCurrency(item.unitPrice)}
                    </td>
                    {hasItemDiscounts && (
                      <td style={{ padding: 6, textAlign: 'right', fontFamily: 'monospace', color: Number(item.discount || 0) > 0 ? '#b91c1c' : '#64748b' }}>
                        {Number(item.discount || 0) > 0 ? `−${formatCurrency(item.discount)}` : '—'}
                      </td>
                    )}
                    <td style={{ padding: 6, textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                      {formatCurrency(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ maxWidth: 280, marginLeft: 'auto', fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                <span>{t('Subtotal', 'စုစုပေါင်း')}</span>
                <span style={{ fontFamily: 'monospace' }}>{formatCurrency(quotation.subtotal)}</span>
              </div>
              {quotation.discountAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', color: '#b91c1c' }}>
                  <span>{t('Discount', 'လျှော့ဈေး')}</span>
                  <span style={{ fontFamily: 'monospace' }}>−{formatCurrency(quotation.discountAmount)}</span>
                </div>
              )}
              {quotation.taxAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                  <span>{t('Tax', 'အခွန်')}</span>
                  <span style={{ fontFamily: 'monospace' }}>{formatCurrency(quotation.taxAmount)}</span>
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0 0',
                  marginTop: 6,
                  borderTop: '2px solid #0f172a',
                  fontSize: 15,
                  fontWeight: 800,
                }}
              >
                <span>{t('GRAND TOTAL', 'စုစုပေါင်းကျသင့်ငွေ')}</span>
                <span style={{ fontFamily: 'monospace' }}>{formatCurrency(quotation.totalAmount)}</span>
              </div>
            </div>

            {quotation.notes && (
              <div style={{ marginTop: 16, fontSize: 11, color: '#334155', borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}>
                <strong>{t('Terms / Notes', 'စည်းကမ်းချက် / မှတ်စု')}:</strong> {quotation.notes}
              </div>
            )}
          </div>
        </div>
        <div className="modal-footer">
          {quotation.status !== 'CONVERTED' &&
            quotation.status !== 'CANCELLED' &&
            !isQuotationExpired(quotation) && (
            <button
              className="btn btn-success"
              onClick={() => onLoadToPos(quotation)}
              style={{ marginRight: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ShoppingCart size={15} />
              {t('Load to POS Cart', 'POS ဈေးခြင်းထဲ ထည့်ရောင်းရန်')}
            </button>
          )}
          <button className="btn btn-secondary" onClick={onClose}>
            {t('Close', 'ပိတ်ရန်')}
          </button>
          <button
            className="btn btn-primary"
            onClick={() =>
              printElementById('quotation-a4-print', {
                title: `${quotation.quoteNumber} - Quotation`,
                paperSize: 'A4',
              })
            }
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={15} />
            {t('Print A4', 'A4 ပရင့်ထုတ်ရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
