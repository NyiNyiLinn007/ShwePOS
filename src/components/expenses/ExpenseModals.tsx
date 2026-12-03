'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { X } from '@/components/ui/Icons';
import {
  type Expense,
  type ExpenseFormData,
  EXPENSE_CATEGORIES,
  expenseCategoryTranslationKeys,
} from '@/components/expenses/expenseTypes';

interface ExpenseFormModalProps {
  isOpen: boolean;
  editingExpense: Expense | null;
  formData: ExpenseFormData;
  formErrors: Record<string, string>;
  saving: boolean;
  onChange: <K extends keyof ExpenseFormData>(field: K, value: ExpenseFormData[K]) => void;
  onSave: () => void;
  onClose: () => void;
}

export function ExpenseFormModal({
  isOpen,
  editingExpense,
  formData,
  formErrors,
  saving,
  onChange,
  onSave,
  onClose,
}: ExpenseFormModalProps) {
  const { t } = useI18n();
  if (!isOpen) return null;

  function getCategoryLabel(value: string): string {
    return t(expenseCategoryTranslationKeys[value] ?? value);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {editingExpense
              ? t('Edit Expense', 'ကုန်ကျစရိတ်ပြင်ဆင်ရန်')
              : t('Add Expense', 'ကုန်ကျစရိတ်ထည့်ရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          {/* Category */}
          <div className="input-group">
            <label className="input-label">
              {t('Category', 'အမျိုးအစား')} *
            </label>
            <select
              className={`input ${formErrors.category ? 'input-error' : ''}`}
              value={formData.category}
              onChange={(e) => onChange('category', e.target.value)}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {getCategoryLabel(cat.value)}
                </option>
              ))}
            </select>
            {formErrors.category && (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                {formErrors.category}
              </span>
            )}
          </div>

          {/* Amount */}
          <div className="input-group">
            <label className="input-label">
              {t('Amount (K)', 'ပမာဏ (K)')} *
            </label>
            <input
              type="number"
              min="0"
              step="any"
              className={`input ${formErrors.amount ? 'input-error' : ''}`}
              placeholder="0"
              value={formData.amount}
              onChange={(e) => onChange('amount', e.target.value)}
              style={{ fontFamily: 'var(--font-mono)' }}
            />
            {formErrors.amount && (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                {formErrors.amount}
              </span>
            )}
          </div>

          {/* Description */}
          <div className="input-group">
            <label className="input-label">
              {t('Description', 'ဖော်ပြချက်')}
            </label>
            <input
              type="text"
              className="input"
              placeholder={t('Optional description', 'ဖော်ပြချက် (မလိုအပ်)')}
              value={formData.description}
              onChange={(e) => onChange('description', e.target.value)}
            />
          </div>

          {/* Date */}
          <div className="input-group">
            <label className="input-label">
              {t('Date', 'ရက်စွဲ')} *
            </label>
            <input
              type="date"
              className={`input ${formErrors.date ? 'input-error' : ''}`}
              value={formData.date}
              onChange={(e) => onChange('date', e.target.value)}
            />
            {formErrors.date && (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                {formErrors.date}
              </span>
            )}
          </div>

          {/* Optional Cash Drawer Paid-Out Integration (on new expenses) */}
          {!editingExpense && (
            <div className="input-group" style={{ marginTop: 4 }}>
              <label
                className="input-label"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                <input
                  type="checkbox"
                  checked={formData.useCashDrawer}
                  onChange={(e) => onChange('useCashDrawer', e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                />
                {t(
                  'Deduct from my open Cash Drawer (Paid Out)',
                  'လက်ရှိဖွင့်ထားသော ငွေသေတ္တာ (Cash Drawer) မှ နှုတ်ယူမည်'
                )}
              </label>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            {t('Cancel', 'ပယ်ဖျက်ရန်')}
          </button>
          <button
            className="btn btn-primary"
            onClick={onSave}
            disabled={saving}
          >
            {saving
              ? t('Saving...', 'သိမ်းနေသည်...')
              : editingExpense
                ? t('Update', 'အပ်ဒိတ်လုပ်ရန်')
                : t('Add Expense', 'ကုန်ကျစရိတ်ထည့်ရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ExpenseDeleteModalProps {
  target: Expense | null;
  deleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ExpenseDeleteModal({
  target,
  deleting,
  onConfirm,
  onClose,
}: ExpenseDeleteModalProps) {
  const { t } = useI18n();
  if (!target) return null;

  function getCategoryLabel(value: string): string {
    return t(expenseCategoryTranslationKeys[value] ?? value);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {t('Delete Expense', 'ကုန်ကျစရိတ်ဖျက်ရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <p>
            {t(
              'Are you sure you want to delete this expense?',
              'ဤကုန်ကျစရိတ်ကိုဖျက်ရန်သေချာပါသလား?'
            )}
          </p>
          <div
            style={{
              marginTop: 'var(--space-md)',
              padding: 'var(--space-md)',
              background: 'var(--bg-tertiary)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <div style={{ fontWeight: 600 }}>
              {getCategoryLabel(target.category)} —{' '}
              <span style={{ color: 'var(--danger)' }}>
                {formatCurrency(target.amount)}
              </span>
            </div>
            {target.description && (
              <div
                style={{
                  fontSize: 'var(--text-sm)',
                  color: 'var(--text-muted)',
                  marginTop: 4,
                }}
              >
                {target.description}
              </div>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            {t('Cancel', 'ပယ်ဖျက်ရန်')}
          </button>
          <button
            className="btn btn-primary"
            style={{ background: 'var(--danger)' }}
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting
              ? t('Deleting...', 'ဖျက်နေသည်...')
              : t('Delete', 'ဖျက်ရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
