'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatQuantity } from '@/lib/utils';
import type { SaleRecord } from '@/lib/saleHelpers';
import { RotateCcw } from '@/components/ui/Icons';

interface SaleDetailItemsTableProps {
  sale: SaleRecord;
}

export function SaleDetailItemsTable({ sale }: SaleDetailItemsTableProps) {
  const { language, t } = useI18n();

  return (
    <div
      style={{
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-color)',
        overflow: 'hidden',
        marginBottom: 'var(--space-xl)',
      }}
    >
      <div
        style={{
          padding: 'var(--space-md) var(--space-lg)',
          borderBottom: '1px solid var(--border-color)',
          fontWeight: 700,
          fontSize: 'var(--text-sm)',
          color: 'var(--text-secondary)',
        }}
      >
        {t('items')} ({sale.items?.length || 0})
      </div>
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
              <th style={{ textAlign: 'center' }}>{t('Qty', 'အရေအတွက်')}</th>
              <th style={{ textAlign: 'right' }}>{t('Unit Price', 'တစ်ခုဈေး')}</th>
              <th style={{ textAlign: 'right' }}>{t('discount')}</th>
              <th style={{ textAlign: 'right' }}>{t('Total', 'စုစုပေါင်း')}</th>
            </tr>
          </thead>
          <tbody>
            {sale.items?.map((item, idx) => {
              const refunded = Number(item.refundedQuantity || 0);
              const soldUnit = item.unitName || item.product?.unit;
              const unitFactor = Number(item.unitFactor || 1);
              return (
                <tr key={item.id}>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                    {idx + 1}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                      {language === 'mm' && item.product?.nameMm
                        ? item.product.nameMm
                        : item.product?.name || 'Unknown Product'}
                    </div>
                    {item.product?.sku && (
                      <div
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--text-muted)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {item.product.sku}
                      </div>
                    )}
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600,
                    }}
                  >
                    <div>
                      {formatQuantity(item.quantity, soldUnit)}
                      {soldUnit ? ` ${soldUnit}` : ''}
                    </div>
                    {unitFactor > 1 && item.product?.unit && (
                      <div
                        style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 400 }}
                      >
                        ({formatQuantity(Number(item.quantity) * unitFactor, item.product.unit)}{' '}
                        {item.product.unit})
                      </div>
                    )}
                    {refunded > 0 && (
                      <div
                        style={{
                          fontSize: '11px',
                          color: 'var(--warning)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <RotateCcw size={11} strokeWidth={1.75} />
                        {t('Refunded', 'ပြန်အမ်းပြီး')}:{' '}
                        {formatQuantity(refunded, soldUnit)}
                        {soldUnit ? ` ${soldUnit}` : ''}
                      </div>
                    )}
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {formatCurrency(item.unitPrice)}
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {item.discount > 0 ? (
                      <span style={{ color: 'var(--danger)' }}>
                        -{formatCurrency(item.discount)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontWeight: 600,
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {formatCurrency(item.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
