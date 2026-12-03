'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { getMyanmarDateKey, getMyanmarDateParts } from '@/lib/utils';
import { Plus } from '@/components/ui/Icons';
import {
  type UserRef,
  type Expense,
  type ExpenseSummary,
  type ExpenseFormData,
  ITEMS_PER_PAGE,
  createEmptyForm,
  computeExpenseSummary,
} from '@/components/expenses/expenseTypes';
import { ExpenseSummaryAndChart } from '@/components/expenses/ExpenseSummaryAndChart';
import { ExpenseTable } from '@/components/expenses/ExpenseTable';
import { ExpenseFormModal, ExpenseDeleteModal } from '@/components/expenses/ExpenseModals';

interface ExpensesClientProps {
  initialExpenses: Expense[];
  users?: UserRef[];
  initialSummary: ExpenseSummary;
  canEdit?: boolean;
  canDelete?: boolean;
}

export function ExpensesClient({
  initialExpenses,
  initialSummary,
  canEdit = true,
  canDelete = true,
}: ExpensesClientProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  // State
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [summary, setSummary] = useState<ExpenseSummary>(initialSummary);
  useEffect(() => {
    setExpenses(initialExpenses);
  }, [initialExpenses]);
  useEffect(() => {
    setSummary(initialSummary);
  }, [initialSummary]);

  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [formData, setFormData] = useState<ExpenseFormData>(createEmptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Filtered & paginated
  const filteredExpenses = useMemo(() => {
    let result = expenses;
    if (categoryFilter) {
      result = result.filter((e) => e.category === categoryFilter);
    }
    if (dateFilter) {
      result = result.filter((e) => {
        const expDate = getMyanmarDateKey(e.date);
        return expDate === dateFilter;
      });
    }
    return result;
  }, [expenses, categoryFilter, dateFilter]);

  const displayedSummary = useMemo(() => {
    if (!categoryFilter && !dateFilter) return summary;
    return computeExpenseSummary(filteredExpenses);
  }, [categoryFilter, dateFilter, filteredExpenses, summary]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedExpenses = filteredExpenses.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleCategoryFilterChange = useCallback((value: string) => {
    setCategoryFilter(value);
    setCurrentPage(1);
  }, []);

  const handleDateFilterChange = useCallback((value: string) => {
    setDateFilter(value);
    setCurrentPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    setCategoryFilter('');
    setDateFilter('');
    setCurrentPage(1);
  }, []);

  const recalcSummary = useCallback((expenseList: Expense[]) => {
    setSummary(computeExpenseSummary(expenseList));
  }, []);

  // Monthly comparison data for chart (Myanmar timezone)
  const monthlyData = useMemo(() => {
    const monthMap = new Map<string, number>();
    for (const exp of expenses) {
      const { year, month } = getMyanmarDateParts(exp.date);
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;
      monthMap.set(key, (monthMap.get(key) || 0) + (Number(exp.amount) || 0));
    }
    return Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, amount]) => {
        const [year, m] = month.split('-');
        const date = new Date(Date.UTC(Number(year), Number(m) - 1, 15));
        return {
          month: date.toLocaleDateString('en-US', {
            month: 'short',
            year: '2-digit',
            timeZone: 'Asia/Yangon',
          }),
          amount: Math.round(amount),
        };
      });
  }, [expenses]);

  /* ---- Modal handlers ---- */

  function openAddModal() {
    setEditingExpense(null);
    setFormData(createEmptyForm());
    setFormErrors({});
    setShowModal(true);
  }

  function openEditModal(expense: Expense) {
    setEditingExpense(expense);
    setFormData({
      category: expense.category,
      amount: String(Number(expense.amount) || 0),
      description: expense.description || '',
      date: getMyanmarDateKey(expense.date),
      useCashDrawer: false,
    });
    setFormErrors({});
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingExpense(null);
    setFormData(createEmptyForm());
    setFormErrors({});
  }

  function handleFormChange<K extends keyof ExpenseFormData>(field: K, value: ExpenseFormData[K]) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    if (!formData.category) {
      errors.category = t('Category is required', 'အမျိုးအစား ရွေးချယ်ရန်လိုအပ်ပါသည်');
    }
    const amount = Number(formData.amount);
    if (!formData.amount || isNaN(amount) || amount <= 0) {
      errors.amount = t('Amount must be a positive number', 'ပမာဏသည် သုညထက်ကြီးရပါမည်');
    }
    if (!formData.date) {
      errors.date = t('Date is required', 'ရက်စွဲ ထည့်ရန်လိုအပ်ပါသည်');
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave() {
    if (!validateForm()) return;
    setSaving(true);

    try {
      const payload = {
        category: formData.category,
        amount: Number(formData.amount),
        description: formData.description.trim() || null,
        date: formData.date,
        ...(!editingExpense ? { useCashDrawer: formData.useCashDrawer } : {}),
      };

      const url = editingExpense
        ? `/api/expenses/${editingExpense.id}`
        : '/api/expenses';
      const method = editingExpense ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to save expense', 'ကုန်ကျစရိတ် သိမ်းမရပါ'), 'error');
        return;
      }

      if (editingExpense) {
        const updated = expenses.map((e) =>
          e.id === editingExpense.id ? data : e
        );
        setExpenses(updated);
        recalcSummary(updated);
        addToast(t('Expense updated successfully', 'ကုန်ကျစရိတ်အောင်မြင်စွာပြင်ဆင်ပြီး'), 'success');
      } else {
        const updated = [data, ...expenses];
        setExpenses(updated);
        recalcSummary(updated);
        addToast(t('Expense added successfully', 'ကုန်ကျစရိတ်အောင်မြင်စွာထည့်ပြီး'), 'success');
      }

      closeModal();
    } catch {
      addToast(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/expenses/${deleteTarget.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to delete expense', 'ကုန်ကျစရိတ် ဖျက်မရပါ'), 'error');
        return;
      }

      const updated = expenses.filter((e) => e.id !== deleteTarget.id);
      setExpenses(updated);
      recalcSummary(updated);
      addToast(t('Expense deleted successfully', 'ကုန်ကျစရိတ်အောင်မြင်စွာဖျက်ပြီး'), 'success');
      setDeleteTarget(null);
    } catch {
      addToast(t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Expenses', 'ကုန်ကျစရိတ်များ')}</h1>
          <p className="page-subtitle mm-text">
            {t('Track business expenses', 'လုပ်ငန်းကုန်ကျစရိတ်များခြေရာခံ')}
          </p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={openAddModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('Add Expense', 'ကုန်ကျစရိတ်ထည့်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        <ExpenseSummaryAndChart
          summary={displayedSummary}
          monthlyData={monthlyData}
        />

        <ExpenseTable
          filteredCount={filteredExpenses.length}
          paginatedExpenses={paginatedExpenses}
          categoryFilter={categoryFilter}
          dateFilter={dateFilter}
          safePage={safePage}
          totalPages={totalPages}
          canEdit={canEdit}
          canDelete={canDelete}
          onCategoryFilterChange={handleCategoryFilterChange}
          onDateFilterChange={handleDateFilterChange}
          onClearFilters={handleClearFilters}
          onPageChange={setCurrentPage}
          onOpenAdd={openAddModal}
          onOpenEdit={openEditModal}
          onRequestDelete={setDeleteTarget}
        />
      </div>

      <ExpenseFormModal
        isOpen={showModal}
        editingExpense={editingExpense}
        formData={formData}
        formErrors={formErrors}
        saving={saving}
        onChange={handleFormChange}
        onSave={handleSave}
        onClose={closeModal}
      />

      <ExpenseDeleteModal
        target={deleteTarget}
        deleting={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
