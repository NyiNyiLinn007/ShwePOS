'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Plus, Wallet, Pencil, Trash2 } from '@/components/ui/Icons';
import {
  type Expense,
  EXPENSE_CATEGORIES,
  CATEGORY_COLORS,
  expenseCategoryTranslationKeys,
} from '@/components/expenses/expenseTypes';

interface ExpenseTableProps {
  filteredCount: number;
  paginatedExpenses: Expense[];
  categoryFilter: string;
  dateFilter: string;
  safePage: number;
  totalPages: number;
  canEdit: boolean;
  canDelete: boolean;
  onCategoryFilterChange: (value: string) => void;
  onDateFilterChange: (value: string) => void;
  onClearFilters: () => void;
  onPageChange: (page: number) => void;
  onOpenAdd: () => void;
  onOpenEdit: (expense: Expense) => void;
  onRequestDelete: (expense: Expense) => void;
}

export function ExpenseTable({
  filteredCount,
  paginatedExpenses,
  categoryFilter,
  dateFilter,
  safePage,
  totalPages,
  canEdit,
  canDelete,
  onCategoryFilterChange,
  onDateFilterChange,
  onClearFilters,
  onPageChange,
  onOpenAdd,
  onOpenEdit,
  onRequestDelete,
}: ExpenseTableProps) {
  const { language, t } = useI18n();

  function getCategoryLabel(value: string): string {
    return t(expenseCategoryTranslationKeys[value] ?? value);
  }

  function getPageNumbers(): (number | '...')[] {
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

  return (
    <>
      {/* Filters Bar */}
      <div
        className="flex gap-md"
        style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}
      >
        <div style={{ minWidth: 200 }}>
          <select
            className="input"
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
          >
            <option value="">{t('All Categories', 'အမျိုးအစားအားလုံး')}</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {getCategoryLabel(cat.value)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <input
            type="date"
            className="input"
            value={dateFilter}
            onChange={(e) => onDateFilterChange(e.target.value)}
            style={{ width: 180 }}
          />
        </div>
        {(categoryFilter || dateFilter) && (
          <button
            className="btn btn-secondary btn-sm"
            onClick={onClearFilters}
          >
            {t('Clear Filters', 'စစ်ထုတ်မှုရှင်းရန်')}
          </button>
        )}
        <div
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            marginLeft: 'auto',
          }}
        >
          {filteredCount} {t('expense', 'ကုန်ကျစရိတ်')}
          {language !== 'mm' && filteredCount !== 1 ? 's' : ''}
        </div>
      </div>

      {/* Expenses Table */}
      {filteredCount === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Wallet size={28} strokeWidth={1.5} />
          </div>
          <div className="empty-state-title">
            {t('No expenses found', 'ကုန်ကျစရိတ်ရှာမတွေ့ပါ')}
          </div>
          <div className="empty-state-text">
            {categoryFilter || dateFilter
              ? t(
                  'Try adjusting your filter criteria',
                  'စစ်ထုတ်မှုကိုပြင်ဆင်ကြည့်ပါ'
                )
              : t(
                  'Record your first expense to get started',
                  'ကုန်ကျစရိတ်ပထမဆုံးမှတ်တမ်းတင်ပါ'
                )}
          </div>
          {canEdit && !categoryFilter && !dateFilter && (
            <button
              className="btn btn-primary"
              onClick={onOpenAdd}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('Add Expense', 'ကုန်ကျစရိတ်ထည့်ရန်')}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Date', 'ရက်စွဲ')}</th>
                  <th>{t('Category', 'အမျိုးအစား')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Amount', 'ပမာဏ')}</th>
                  <th>{t('Description', 'ဖော်ပြချက်')}</th>
                  <th>{t('Recorded By', 'မှတ်တမ်းတင်သူ')}</th>
                  <th style={{ width: 100 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {paginatedExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td style={{ fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                      {formatDate(expense.date)}
                    </td>
                    <td>
                      <span
                        className="badge"
                        style={{
                          background: `${CATEGORY_COLORS[expense.category] || '#64748B'}20`,
                          color: CATEGORY_COLORS[expense.category] || '#64748B',
                          border: `1px solid ${CATEGORY_COLORS[expense.category] || '#64748B'}40`,
                        }}
                      >
                        {getCategoryLabel(expense.category)}
                      </span>
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        fontFamily: 'var(--font-mono)',
                        fontSize: 'var(--text-sm)',
                        color: 'var(--danger)',
                      }}
                    >
                      {formatCurrency(expense.amount)}
                    </td>
                    <td
                      style={{
                        fontSize: 'var(--text-sm)',
                        color: 'var(--text-secondary)',
                        maxWidth: 250,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {expense.description || '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)' }}>
                      {expense.user?.name || '—'}
                    </td>
                    <td>
                      <div className="table-actions">
                        {canEdit && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => onOpenEdit(expense)}
                            title={t('edit')}
                          >
                            <Pencil size={15} strokeWidth={1.75} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => onRequestDelete(expense)}
                            title={t('delete')}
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pagination">
              <button
                className="pagination-btn"
                disabled={safePage <= 1}
                onClick={() => onPageChange(safePage - 1)}
              >
                ‹
              </button>
              {getPageNumbers().map((p, i) =>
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
      )}
    </>
  );
}
