'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  Plus,
  Users,
  Star,
  CreditCard,
  Eye,
  Pencil,
  Trash2,
  RefreshCw,
  FileText,
} from '@/components/ui/Icons';
import { CustomerCreditStatementModal } from '@/components/customers/CustomerCreditStatementModal';
import {
  CustomerData,
  CustomerFormInput,
  emptyCustomerForm,
  CustomerFormModal,
  CustomerDetailModal,
  CustomerRepayModal,
  CustomerDeleteModal,
} from '@/components/customers/CustomerModals';
import {
  DebtRepaymentReceiptModal,
  DebtRepaymentReceiptData,
} from '@/components/customers/DebtRepaymentReceiptModal';

const ITEMS_PER_PAGE = 12;

interface CustomersClientProps {
  initialCustomers: CustomerData[];
  userRole?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  canManageCredit?: boolean;
}

export function CustomersClient({
  initialCustomers,
  userRole = 'ADMIN',
  canEdit = true,
  canDelete,
  canManageCredit,
}: CustomersClientProps) {
  const allowDelete = canDelete ?? userRole === 'ADMIN';
  const allowCreditManage = canManageCredit ?? userRole !== 'CASHIER';
  const router = useRouter();
  const { addToast } = useToast();
  const { language, t } = useI18n();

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

  // Debt Repayment Modal State
  const [repayTarget, setRepayTarget] = useState<CustomerData | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'CASH' | 'CARD' | 'MOBILE_BANKING'>('CASH');
  const [repayReference, setRepayReference] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repaying, setRepaying] = useState(false);
  const [repaymentReceipt, setRepaymentReceipt] =
    useState<DebtRepaymentReceiptData | null>(null);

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

  function openRepayModal(customer: CustomerData) {
    setRepayTarget(customer);
    setRepayAmount(String(customer.creditBalance || 0));
    setRepayMethod('CASH');
    setRepayReference('');
    setRepayNotes('');
  }

  async function handleRepayDebt() {
    if (!repayTarget) return;
    const amt = parseFloat(repayAmount);
    if (!amt || amt <= 0) {
      addToast(
        t('Please enter a valid repayment amount', 'ပေးဆပ်မည့်ပမာဏ အမှန်ထည့်ပါ'),
        'error'
      );
      return;
    }

    setRepaying(true);
    try {
      const res = await fetch(`/api/customers/${repayTarget.id}/repay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          method: repayMethod,
          reference: repayReference.trim() || undefined,
          notes: repayNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(
          data.error || t('Failed to record repayment', 'အကြွေးဆပ်မှု မှတ်တမ်းတင်မရပါ'),
          'error'
        );
        return;
      }

      const updatedBalance =
        typeof data.newCreditBalance === 'number'
          ? data.newCreditBalance
          : Math.max(0, (repayTarget.creditBalance ?? 0) - amt);

      const newRepaymentEntry = {
        id: data.payment?.id || `PAY-${Date.now()}`,
        amount: amt,
        method: repayMethod,
        reference: repayReference.trim() || null,
        notes: repayNotes.trim() || null,
        createdAt: data.payment?.createdAt || new Date().toISOString(),
      };

      setCustomers((prev) =>
        prev.map((c) =>
          c.id === repayTarget.id
            ? {
                ...c,
                creditBalance: updatedBalance,
                repayments: [newRepaymentEntry, ...(c.repayments ?? [])],
              }
            : c
        )
      );
      if (selectedCustomer?.id === repayTarget.id) {
        setSelectedCustomer((prev) =>
          prev
            ? {
                ...prev,
                creditBalance: updatedBalance,
                repayments: [newRepaymentEntry, ...(prev.repayments ?? [])],
              }
            : null
        );
      }
      router.refresh();

      addToast(
        t('Debt repayment recorded successfully', 'အကြွေးဆပ်မှု မှတ်တမ်းတင်ပြီးပါပြီ'),
        'success'
      );
      setRepaymentReceipt({
        paymentId: data.payment?.id || `PAY-${Date.now()}`,
        customerName: repayTarget.name,
        customerPhone: repayTarget.phone,
        previousBalance:
          typeof data.previousBalance === 'number'
            ? data.previousBalance
            : repayTarget.creditBalance ?? amt,
        paidAmount: amt,
        newCreditBalance: updatedBalance,
        method: repayMethod,
        reference: repayReference.trim() || null,
        notes: repayNotes.trim() || null,
        receivedBy: data.receivedBy || 'Cashier',
        paidAt: data.payment?.createdAt || new Date().toISOString(),
      });
      setRepayTarget(null);
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setRepaying(false);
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
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Customers', 'ဖောက်သည်များ')}</h1>
          <p className="page-subtitle mm-text">
            {t('Customer Management', 'ဖောက်သည်စီမံခန့်ခွဲမှု')}
          </p>
        </div>
        <div className="page-actions" style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          {allowCreditManage && (
            <button
              className="btn btn-secondary"
              onClick={handleReconcileCredit}
              disabled={reconciling}
              title={t(
                'Recalculate customer credit balances from unpaid credit sales & repayments',
                'အကြွေးရောင်းဘောင်ချာနှင့် အကြွေးဆပ်မှတ်တမ်းများမှ ကြွေးကျန်များကို ပြန်လည်တိုက်ဆိုင်ရန်'
              )}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <RefreshCw size={15} strokeWidth={1.75} />
              {reconciling
                ? t('Syncing...', 'တိုက်ဆိုင်နေသည်...')
                : t('Sync Credit', 'အကြွေးတိုက်ဆိုင်ရန်')}
            </button>
          )}
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={openAddModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('Add Customer', 'ဖောက်သည်ထည့်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 'var(--space-md)',
            marginBottom: 'var(--space-lg)',
          }}
        >
          <div className="kpi-card">
            <div className="kpi-label">{t('Total Customers', 'စုစုပေါင်းဖောက်သည်')}</div>
            <div className="kpi-value">{customers.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t('Customers With Credit', 'အကြွေးရှိဖောက်သည်')}</div>
            <div
              className="kpi-value"
              style={{ color: creditSummary.debtorsCount > 0 ? 'var(--warning)' : undefined }}
            >
              {creditSummary.debtorsCount}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t('Total Credit Receivable', 'စုစုပေါင်း ရရန်အကြွေး')}</div>
            <div
              className="kpi-value"
              style={{ color: creditSummary.totalCreditDue > 0 ? 'var(--danger)' : 'var(--success)' }}
            >
              {formatCurrency(creditSummary.totalCreditDue)}
            </div>
          </div>
        </div>

        <div
          className="flex gap-md"
          style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap', alignItems: 'center' }}
        >
          <div style={{ flex: '1 1 300px', maxWidth: 400 }}>
            <input
              type="text"
              className="input input-search"
              placeholder={t('searchCustomerFields')}
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`btn btn-sm ${creditOnly ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setCreditOnly((prev) => !prev);
              setCurrentPage(1);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <CreditCard size={14} strokeWidth={1.75} />
            {t('Credit Due Only', 'အကြွေးရှိသူများသာ')} ({creditSummary.debtorsCount})
          </button>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
            {filteredCustomers.length} {t('customer', 'ဖောက်သည်')}
            {language !== 'mm' && filteredCustomers.length !== 1 ? 's' : ''}
          </div>
        </div>

        {filteredCustomers.length === 0 ? (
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
                onClick={openAddModal}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={16} strokeWidth={2} />
                {t('Add Customer', 'ဖောက်သည်ထည့်ရန်')}
              </button>
            )}
          </div>
        ) : (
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
                          onClick={() => setSelectedCustomer(customer)}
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
                                  onClick={() => openRepayModal(customer)}
                                  title={t('Repay Debt', 'အကြွေးဆပ်ရန်')}
                                  style={{ color: 'var(--warning)' }}
                                >
                                  <CreditCard size={15} strokeWidth={1.75} />
                                </button>
                              )}
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => setStatementCustomer(customer)}
                                title={t('Credit Statement', 'အကြွေးရှင်းတမ်း')}
                                style={{ color: 'var(--primary)' }}
                              >
                                <FileText size={15} strokeWidth={1.75} />
                              </button>
                            </>
                          )}
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setSelectedCustomer(customer)}
                            title={t('View details', 'အသေးစိတ်ကြည့်ရန်')}
                          >
                            <Eye size={15} strokeWidth={1.75} />
                          </button>
                          {canEdit && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEditModal(customer)}
                              title={t('Edit customer', 'ဖောက်သည်ပြင်ဆင်ရန်')}
                            >
                              <Pencil size={15} strokeWidth={1.75} />
                            </button>
                          )}
                          {allowDelete && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => setDeleteTarget(customer)}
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
                  onClick={() => setCurrentPage(safePage - 1)}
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
                      onClick={() => setCurrentPage(p)}
                    >
                      {p}
                    </button>
                  )
                )}
                <button
                  className="pagination-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage(safePage + 1)}
                >
                  ›
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <CustomerFormModal
        isOpen={showModal}
        isEditing={!!editingCustomer}
        formData={formData}
        formErrors={formErrors}
        saving={saving}
        canManageCredit={allowCreditManage}
        onChange={handleFormChange}
        onSave={handleSave}
        onClose={closeModal}
      />

      <CustomerDetailModal
        customer={selectedCustomer}
        canEdit={canEdit}
        onClose={() => setSelectedCustomer(null)}
        onEdit={openEditModal}
        onRepayDebt={openRepayModal}
      />

      <CustomerRepayModal
        customer={repayTarget}
        repayAmount={repayAmount}
        repayMethod={repayMethod}
        repayReference={repayReference}
        repayNotes={repayNotes}
        repaying={repaying}
        onChangeAmount={setRepayAmount}
        onChangeMethod={setRepayMethod}
        onChangeReference={setRepayReference}
        onChangeNotes={setRepayNotes}
        onSubmit={handleRepayDebt}
        onClose={() => setRepayTarget(null)}
      />

      <CustomerDeleteModal
        customer={deleteTarget}
        deleting={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <DebtRepaymentReceiptModal
        data={repaymentReceipt}
        onClose={() => setRepaymentReceipt(null)}
      />

      <CustomerCreditStatementModal
        customer={statementCustomer}
        onClose={() => setStatementCustomer(null)}
      />
    </>
  );
}
