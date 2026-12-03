'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import {
  SaleRecord,
  getPaymentMethodLabel,
  getSaleStatusBadgeClass,
  getSaleStatusLabel,
} from '@/lib/saleHelpers';
import {
  PaymentMethodIcon,
  Receipt as ReceiptIcon,
  Eye,
  Printer,
} from '@/components/ui/Icons';

interface SalesHistoryTableProps {
  paginatedSales: SaleRecord[];
  totalFilteredCount: number;
  hasActiveFilters: boolean;
  safePage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSelectSale: (sale: SaleRecord) => void;
  onPrintSale: (sale: SaleRecord) => void;
}

function getPageNumbers(safePage: number, totalPages: number): (number | '...')[] {
  const pages: (number | '...')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }
  return pages;
}

export function SalesHistoryTable({
  paginatedSales,
  totalFilteredCount,
  hasActiveFilters,
  safePage,
  totalPages,
  onPageChange,
  onSelectSale,
  onPrintSale,
}: SalesHistoryTableProps) {
  const { t } = useI18n();

  if (totalFilteredCount === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">
          <ReceiptIcon size={28} strokeWidth={1.5} />
        </div>
        <div className="empty-state-title">{t('No sales found', 'အရောင်းမတွေ့ပါ')}</div>
        <div className="empty-state-text">
          {hasActiveFilters
            ? t('Try adjusting your filter criteria', 'စစ်ထုတ်မှုကို ပြန်ပြင်ကြည့်ပါ')
            : t(
                'Sales will appear here after transactions are completed',
                'အရောင်းပြီးမြောက်ပါက ဤနေရာတွင်ပေါ်ပါမည်'
              )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>{t('invoiceNumber')}</th>
              <th>{t('Date & Time', 'ရက်စွဲနှင့်အချိန်')}</th>
              <th>{t('customer')}</th>
              <th style={{ textAlign: 'center' }}>{t('items')}</th>
              <th style={{ textAlign: 'right' }}>{t('subtotal')}</th>
              <th style={{ textAlign: 'right' }}>{t('discount')}</th>
              <th style={{ textAlign: 'right' }}>{t('Total', 'စုစုပေါင်း')}</th>
              <th>{t('payment')}</th>
              <th>{t('Status', 'အခြေအနေ')}</th>
              <th style={{ width: 80 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
            </tr>
          </thead>
          <tbody>
            {paginatedSales.map((sale) => (
              <tr
                key={sale.id}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectSale(sale)}
              >
                <td>
                  <code
                    style={{
                      fontSize: 'var(--text-xs)',
                      fontFamily: 'var(--font-mono)',
                      background: 'var(--bg-tertiary)',
                      padding: '2px 6px',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    {sale.invoiceNumber}
                  </code>
                </td>
                <td style={{ fontSize: 'var(--text-sm)' }}>{formatDateTime(sale.createdAt)}</td>
                <td>
                  {sale.customer ? (
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                        {sale.customer.name}
                      </div>
                      {sale.customer.phone && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {sale.customer.phone}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                      {t('walkIn')}
                    </span>
                  )}
                </td>
                <td
                  style={{
                    textAlign: 'center',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {sale.items?.length || 0}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {formatCurrency(sale.subtotal)}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {sale.discountAmount > 0 ? (
                    <span style={{ color: 'var(--danger)' }}>
                      -{formatCurrency(sale.discountAmount)}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  )}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    fontWeight: 700,
                    color: 'var(--primary)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {formatCurrency(sale.totalAmount)}
                </td>
                <td>
                  <span
                    className="badge badge-primary"
                    style={{
                      fontSize: 'var(--text-xs)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <PaymentMethodIcon method={sale.paymentMethod} size={13} />
                    {getPaymentMethodLabel(sale.paymentMethod, t)}
                  </span>
                </td>
                <td>
                  <span className={`badge ${getSaleStatusBadgeClass(sale.status)}`}>
                    {getSaleStatusLabel(sale.status, t)}
                  </span>
                </td>
                <td>
                  <div className="table-actions">
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPrintSale(sale);
                      }}
                      title={t('Print Receipt', 'ဘောင်ချာ ပရင့်ထုတ်ရန်')}
                    >
                      <Printer size={15} strokeWidth={1.75} />
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSale(sale);
                      }}
                      title={t('View details', 'အသေးစိတ်ကြည့်ရန်')}
                    >
                      <Eye size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pagination">
          <button
            className="pagination-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            ‹
          </button>
          {getPageNumbers(safePage, totalPages).map((p, i) =>
            p === '...' ? (
              <span
                key={`dots-${i}`}
                style={{
                  padding: '0 4px',
                  color: 'var(--text-muted)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                …
              </span>
            ) : (
              <button
                key={p}
                className={`pagination-btn ${safePage === p ? 'active' : ''}`}
                onClick={() => onPageChange(p)}
              >
                {p}
              </button>
            )
          )}
          <button
            className="pagination-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            ›
          </button>
        </div>
      )}
    </>
  );
}
