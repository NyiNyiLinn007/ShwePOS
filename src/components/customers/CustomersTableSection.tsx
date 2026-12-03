'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  Plus,
  Users,
  Star,
  CreditCard,
  Eye,
  Pencil,
  Trash2,
  FileText,
} from '@/components/ui/Icons';
import type { CustomerData } from '@/components/customers/CustomerModals';

interface CustomersTableSectionProps {
  filteredCount: number;
  paginatedCustomers: CustomerData[];
  search: string;
  canEdit: boolean;
  allowDelete: boolean;
  safePage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onAddCustomer: () => void;
  onSelectCustomer: (customer: CustomerData) => void;
  onEditCustomer: (customer: CustomerData) => void;
  onDeleteCustomer: (customer: CustomerData) => void;
  onRepayCustomer: (customer: CustomerData) => void;
  onOpenStatement: (customer: CustomerData) => void;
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

export function CustomersTableSection({
  filteredCount,
  paginatedCustomers,
  search,
  canEdit,
  allowDelete,
  safePage,
  totalPages,
  onPageChange,
  onAddCustomer,
  onSelectCustomer,
  onEditCustomer,
  onDeleteCustomer,
  onRepayCustomer,
  onOpenStatement,
}: CustomersTableSectionProps) {
  const { language, t } = useI18n();

  if (filteredCount === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">
          <Users size={28} strokeWidth={1.5} />
        </div>
        <div className="empty-state-title">
          {t('No customers found', 'ဖောက်သည်မတွေ့ပါ')}
        </div>
        <div className="empty-state-text">
          {search
            ? t('Try adjusting your search criteria', 'ရှာဖွေမှုကို ပြန်ပြင်ကြည့်ပါ')
            : t('Add your first customer to get started', 'စတင်ရန် ပထမဖောက်သည်ကိုထည့်ပါ')}
        </div>
        {!search && canEdit && (
          <button
            className="btn btn-primary"
            onClick={onAddCustomer}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={16} strokeWidth={2} />
            {t('Add Customer', 'ဖောက်သည်ထည့်ရန်')}
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>{t('Name', 'အမည်')}</th>
              <th>{t('phone')}</th>
              <th>{t('Address', 'လိပ်စာ')}</th>
              <th style={{ textAlign: 'right' }}>
                {t('Total Purchases', 'စုစုပေါင်းဝယ်ယူမှု')}
              </th>
              <th style={{ textAlign: 'right' }}>{t('Credit Due', 'ကြွေးကျန်')}</th>
              <th style={{ textAlign: 'right' }}>{t('Loyalty Points', 'အမှတ်စု')}</th>
              <th>{t('Last Purchase', 'နောက်ဆုံးဝယ်ယူမှု')}</th>
              <th style={{ width: 150 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
            </tr>
          </thead>
          <tbody>
            {paginatedCustomers.map((customer) => (
              <tr key={customer.id}>
                <td>
                  <div
                    style={{
                      fontWeight: 600,
                      cursor: 'pointer',
                      color: 'var(--primary)',
                    }}
                    onClick={() => onSelectCustomer(customer)}
                  >
                    {customer.name}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {customer.purchaseCount} {t('order')}
                    {language !== 'mm' && customer.purchaseCount !== 1 ? 's' : ''}
                  </div>
                </td>
                <td style={{ fontSize: 'var(--text-sm)' }}>
                  {customer.phone || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                </td>
                <td
                  style={{
                    fontSize: 'var(--text-sm)',
                    maxWidth: 180,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {customer.address || <span style={{ color: 'var(--text-muted)' }}>—</span>}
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
                  {formatCurrency(customer.totalPurchases)}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {(customer.creditBalance ?? 0) > 0 ? (
                    <span className="badge badge-danger">
                      {formatCurrency(customer.creditBalance ?? 0)}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>0 K</span>
                  )}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {customer.loyaltyPoints > 0 ? (
                    <span
                      className="badge badge-primary"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Star size={11} strokeWidth={1.75} />
                      {customer.loyaltyPoints}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>0</span>
                  )}
                </td>
                <td style={{ fontSize: 'var(--text-sm)' }}>
                  {customer.lastPurchaseDate ? (
                    formatDate(customer.lastPurchaseDate)
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>{t('Never', 'မရှိသေး')}</span>
                  )}
                </td>
                <td>
                  <div className="table-actions">
                    {(customer.creditBalance ?? 0) > 0 && (
                      <>
                        {canEdit && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => onRepayCustomer(customer)}
                            title={t('Repay Debt', 'အကြွေးဆပ်ရန်')}
                            style={{ color: 'var(--warning)' }}
                          >
                            <CreditCard size={15} strokeWidth={1.75} />
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenStatement(customer)}
                          title={t('Credit Statement', 'အကြွေးရှင်းတမ်း')}
                          style={{ color: 'var(--primary)' }}
                        >
                          <FileText size={15} strokeWidth={1.75} />
                        </button>
                      </>
                    )}
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => onSelectCustomer(customer)}
                      title={t('View details', 'အသေးစိတ်ကြည့်ရန်')}
                    >
                      <Eye size={15} strokeWidth={1.75} />
                    </button>
                    {canEdit && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => onEditCustomer(customer)}
                        title={t('Edit customer', 'ဖောက်သည်ပြင်ဆင်ရန်')}
                      >
                        <Pencil size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    {allowDelete && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => onDeleteCustomer(customer)}
                        title={t('Delete customer', 'ဖောက်သည်ဖျက်ရန်')}
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    )}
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
