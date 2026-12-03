'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency } from '@/lib/utils';
import {
  type CustomerData,
  type CustomerFormInput,
  type CustomerRepaymentRecord,
  emptyCustomerForm,
} from '@/components/customers/CustomerModals';

const ITEMS_PER_PAGE = 12;

interface UseCustomersManagerOptions {
  initialCustomers: CustomerData[];
  allowCreditManage: boolean;
}

export function useCustomersManager({
  initialCustomers,
  allowCreditManage,
}: UseCustomersManagerOptions) {
  const router = useRouter();
  const { addToast } = useToast();
  const { t } = useI18n();

  const [customers, setCustomers] = useState<CustomerData[]>(initialCustomers);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerData | null>(null);
  const [statementCustomer, setStatementCustomer] = useState<CustomerData | null>(null);

  useEffect(() => {
    setCustomers(initialCustomers);
    setSelectedCustomer((prev) =>
      prev ? (initialCustomers.find((c) => c.id === prev.id) ?? null) : null
    );
    setStatementCustomer((prev) =>
      prev ? (initialCustomers.find((c) => c.id === prev.id) ?? null) : null
    );
  }, [initialCustomers]);

  const [search, setSearch] = useState('');
  const [creditOnly, setCreditOnly] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerData | null>(null);
  const [formData, setFormData] = useState<CustomerFormInput>(emptyCustomerForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomerData | null>(null);
  const [deleting, setDeleting] = useState(false);

  const creditSummary = useMemo(() => {
    let debtorsCount = 0;
    let totalCreditDue = 0;
    for (const c of customers) {
      const bal = c.creditBalance ?? 0;
      if (bal > 0) {
        debtorsCount += 1;
        totalCreditDue += bal;
      }
    }
    return { debtorsCount, totalCreditDue };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    let list = customers;
    if (creditOnly) {
      list = list.filter((c) => (c.creditBalance ?? 0) > 0);
    }
    if (!search.trim()) return list;

    const q = search.toLowerCase();
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.includes(search)) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [customers, search, creditOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCustomers = filteredCustomers.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setCurrentPage(1);
  }, []);

  const toggleCreditOnly = useCallback(() => {
    setCreditOnly((prev) => !prev);
    setCurrentPage(1);
  }, []);

  async function handleReconcileCredit() {
    setReconciling(true);
    try {
      const res = await fetch('/api/customers/reconcile-credit', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        addToast(
          data.error || t('Failed to sync credit balances', 'အကြွေးစာရင်း တိုက်ဆိုင်မရပါ'),
          'error'
        );
        return;
      }
      addToast(
        t(
          `Credit synced: ${data.updatedCustomers} customer(s) updated, total due ${formatCurrency(data.totalOutstandingCredit)}`,
          `အကြွေးစာရင်း တိုက်ဆိုင်ပြီး (${data.updatedCustomers} ဦး ပြင်ဆင်ပြီး၊ စုစုပေါင်းကြွေးကျန် ${formatCurrency(data.totalOutstandingCredit)})`
        ),
        'success'
      );
      router.refresh();
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setReconciling(false);
    }
  }

  function openAddModal() {
    setEditingCustomer(null);
    setFormData(emptyCustomerForm);
    setFormErrors({});
    setShowModal(true);
  }

  function openEditModal(customer: CustomerData) {
    setEditingCustomer(customer);
    setFormData({
      name: customer.name,
      phone: customer.phone || '',
      email: customer.email || '',
      address: customer.address || '',
      creditLimit: String(customer.creditLimit ?? 0),
    });
    setFormErrors({});
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingCustomer(null);
    setFormData(emptyCustomerForm);
    setFormErrors({});
  }

  function handleFormChange(field: keyof CustomerFormInput, value: string) {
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
    if (!formData.name.trim()) {
      errors.name = t('Customer name is required', 'ဖောက်သည်အမည်ထည့်ရန်လိုပါသည်');
    }

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.email = t('Invalid email address', 'အီးမေးလ်လိပ်စာမှားနေပါသည်');
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave() {
    if (!validateForm()) return;
    setSaving(true);

    try {
      const parsedLimit = parseFloat(formData.creditLimit);
      const payload: Record<string, unknown> = {
        name: formData.name.trim(),
        phone: formData.phone.trim() || null,
        email: formData.email.trim() || null,
        address: formData.address.trim() || null,
      };
      if (allowCreditManage) {
        payload.creditLimit =
          Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : null;
      }

      const url = editingCustomer
        ? `/api/customers/${editingCustomer.id}`
        : '/api/customers';
      const method = editingCustomer ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to save customer', 'ဖောက်သည်သိမ်းမရပါ'), 'error');
        return;
      }

      if (editingCustomer) {
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === editingCustomer.id
              ? {
                  ...c,
                  name: data.name,
                  phone: data.phone,
                  email: data.email,
                  address: data.address,
                  creditLimit: data.creditLimit,
                  creditBalance: data.creditBalance,
                  updatedAt: data.updatedAt,
                }
              : c
          )
        );
        addToast(t('Customer updated successfully', 'ဖောက်သည်ပြင်ဆင်ပြီးပါပြီ'), 'success');
      } else {
        const newCustomer: CustomerData = {
          ...data,
          purchaseCount: 0,
          lastPurchaseDate: null,
          recentSales: [],
        };
        setCustomers((prev) => [newCustomer, ...prev]);
        addToast(t('Customer created successfully', 'ဖောက်သည်အသစ်ထည့်ပြီးပါပြီ'), 'success');
      }

      closeModal();
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/customers/${deleteTarget.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to delete customer', 'ဖောက်သည်ဖျက်မရပါ'), 'error');
        return;
      }

      setCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      addToast(t('Customer deleted successfully', 'ဖောက်သည်ဖျက်ပြီးပါပြီ'), 'success');
      setDeleteTarget(null);
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setDeleting(false);
    }
  }

  const applyRepaymentUpdate = useCallback(
    (customerId: string, updatedBalance: number, newEntry: CustomerRepaymentRecord) => {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? {
                ...c,
                creditBalance: updatedBalance,
                repayments: [newEntry, ...(c.repayments ?? [])],
              }
            : c
        )
      );
      setSelectedCustomer((prev) =>
        prev && prev.id === customerId
          ? {
              ...prev,
              creditBalance: updatedBalance,
              repayments: [newEntry, ...(prev.repayments ?? [])],
            }
          : prev
      );
    },
    []
  );

  return {
    customers,
    selectedCustomer,
    setSelectedCustomer,
    statementCustomer,
    setStatementCustomer,
    search,
    creditOnly,
    reconciling,
    safePage,
    totalPages,
    setCurrentPage,
    creditSummary,
    filteredCustomers,
    paginatedCustomers,
    showModal,
    editingCustomer,
    formData,
    formErrors,
    saving,
    deleteTarget,
    setDeleteTarget,
    deleting,
    handleSearchChange,
    toggleCreditOnly,
    handleReconcileCredit,
    openAddModal,
    openEditModal,
    closeModal,
    handleFormChange,
    handleSave,
    handleDelete,
    applyRepaymentUpdate,
  };
}
