'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { PAYMENT_METHODS, SALE_STATUSES } from '@/lib/constants';
import { getPaymentMethodLabel, getSaleStatusLabel } from '@/lib/saleHelpers';
import { Search, X } from '@/components/ui/Icons';

interface SalesSummary {
  totalCount: number;
  completedCount: number;
  totalRevenue: number;
}

interface SalesFilterSectionProps {
  summary: SalesSummary;
  totalRawSalesCount: number;
  filteredCount: number;
  loadingRemote: boolean;
  searchQuery: string;
  dateFrom: string;
  dateTo: string;
  paymentFilter: string;
  statusFilter: string;
  onSearchQueryChange: (value: string) => void;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onPaymentFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onClearFilters: () => void;
}

export function SalesFilterSection({
  summary,
  totalRawSalesCount,
  filteredCount,
  loadingRemote,
  searchQuery,
  dateFrom,
  dateTo,
  paymentFilter,
  statusFilter,
  onSearchQueryChange,
  onDateFromChange,
  onDateToChange,
  onPaymentFilterChange,
  onStatusFilterChange,
  onClearFilters,
}: SalesFilterSectionProps) {
  const { language, t } = useI18n();
  const hasFilters = Boolean(searchQuery.trim() || dateFrom || dateTo || paymentFilter || statusFilter);

  return (
    <>
      <div
        className="flex gap-md"
        style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}
      >
        <div
          style={{
            flex: '1 1 200px',
            padding: 'var(--space-lg)',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('totalSales')}
          </div>
          <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, color: 'var(--text-primary)' }}>
            {summary.totalCount}
          </div>
        </div>
        <div
          style={{
            flex: '1 1 200px',
            padding: 'var(--space-lg)',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Completed', 'ပြီးမြောက်')}
          </div>
          <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, color: 'var(--success)' }}>
            {summary.completedCount}
          </div>
        </div>
        <div
          style={{
            flex: '1 1 200px',
            padding: 'var(--space-lg)',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
            {t('Total Revenue', 'စုစုပေါင်းဝင်ငွေ')}
          </div>
          <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, color: 'var(--primary)' }}>
            {formatCurrency(summary.totalRevenue)}
          </div>
        </div>
      </div>

      {totalRawSalesCount >= 500 && (
        <div
          style={{
            marginBottom: 'var(--space-md)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-muted)',
          }}
        >
          {t(
            'Showing the latest 500 sales. Use the date range filter above to inspect older records.',
            'နောက်ဆုံး အရောင်းဘောင်ချာ ၅၀၀ ကိုသာ ပြသထားပါသည်။ အဟောင်းများ ကြည့်ရှုရန် ရက်စွဲစစ်ထုတ်မှု သုံးပါ။'
          )}
        </div>
      )}

      <div
        className="flex gap-md"
        style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap', alignItems: 'flex-end' }}
      >
        <div className="input-group" style={{ flex: '1 1 220px', minWidth: 200, maxWidth: 280, margin: 0 }}>
          <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
            {t('Search Invoice / Customer', 'ဘောင်ချာ / ဖောက်သည် ရှာရန်')}
          </label>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              strokeWidth={1.75}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="search"
              className="input"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={t('INV-..., customer name or phone', 'INV-..., ဖောက်သည်အမည် သို့ ဖုန်း')}
              style={{ paddingLeft: 32 }}
            />
          </div>
        </div>
        <div className="input-group" style={{ flex: '0 0 auto', margin: 0 }}>
          <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
            {t('From', 'မှ')}
          </label>
          <input
            type="date"
            className="input"
            value={dateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            style={{ width: 160 }}
          />
        </div>
        <div className="input-group" style={{ flex: '0 0 auto', margin: 0 }}>
          <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
            {t('To', 'ထိ')}
          </label>
          <input
            type="date"
            className="input"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            style={{ width: 160 }}
          />
        </div>
        <div style={{ minWidth: 180 }}>
          <select
            className="input"
            value={paymentFilter}
            onChange={(e) => onPaymentFilterChange(e.target.value)}
          >
            <option value="">{t('All Payments', 'ငွေပေးချေမှုအားလုံး')}</option>
            {PAYMENT_METHODS.map((pm) => (
              <option key={pm.value} value={pm.value}>
                {getPaymentMethodLabel(pm.value, t)}
              </option>
            ))}
          </select>
        </div>
        <div style={{ minWidth: 160 }}>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
          >
            <option value="">{t('All Status', 'အခြေအနေအားလုံး')}</option>
            {SALE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {getSaleStatusLabel(s.value, t)}
              </option>
            ))}
          </select>
        </div>
        {hasFilters && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={onClearFilters}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <X size={13} strokeWidth={1.75} />
            {t('Clear Filters', 'စစ်ထုတ်မှုရှင်းရန်')}
          </button>
        )}
        <div
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {loadingRemote
            ? t('Loading...', 'ရှာနေသည်...')
            : `${filteredCount} ${t('sale', 'ခု')}${language !== 'mm' && filteredCount !== 1 ? 's' : ''}`}
        </div>
      </div>
    </>
  );
}
