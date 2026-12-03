'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency } from '@/lib/utils';
import { Plus } from '@/components/ui/Icons';
import {
  SupplierRecord,
  SupplierFormInput,
  emptySupplierForm,
  SupplierFormModal,
  SupplierRepayModal,
  SupplierDetailModal,
} from '@/components/suppliers/SupplierModals';
import { SuppliersTable } from '@/components/suppliers/SuppliersTable';

interface SuppliersClientProps {
  initialSuppliers: SupplierRecord[];
  userRole: string;
  canEdit?: boolean;
  canDelete?: boolean;
}

export function SuppliersClient({
  initialSuppliers,
  userRole,
  canEdit = true,
  canDelete,
}: SuppliersClientProps) {
  const allowDelete = canDelete ?? userRole === 'ADMIN';
  const router = useRouter();
  const { t } = useI18n();
  const { addToast } = useToast();

  const [suppliers, setSuppliers] = useState<SupplierRecord[]>(initialSuppliers);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [formData, setFormData] = useState<SupplierFormInput>(emptySupplierForm);
  const [saving, setSaving] = useState(false);

  const [detailTarget, setDetailTarget] = useState<SupplierRecord | null>(null);
  const [repayTarget, setRepayTarget] = useState<SupplierRecord | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'MOBILE_BANKING'>('CASH');
  const [repayRef, setRepayRef] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repayUseDrawer, setRepayUseDrawer] = useState(false);
  const [repaying, setRepaying] = useState(false);

  // Keep client state & open Detail modal synced after server router.refresh()
  useEffect(() => {
    setSuppliers(initialSuppliers);
    setDetailTarget((prev) =>
      prev ? (initialSuppliers.find((s) => s.id === prev.id) ?? null) : null
    );
  }, [initialSuppliers]);

  const filtered = useMemo(() => {
    const base = showInactive ? suppliers : suppliers.filter((s) => s.isActive !== false);
    if (!search.trim()) return base;
    const q = search.toLowerCase();
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson && s.contactPerson.toLowerCase().includes(q)) ||
        (s.phone && s.phone.includes(search))
    );
  }, [suppliers, search, showInactive]);

  const activeSupplierCount = useMemo(
    () => suppliers.filter((s) => s.isActive !== false).length,
    [suppliers]
  );

  const totalPayables = useMemo(
    () => suppliers.reduce((sum, s) => sum + (s.creditBalance || 0), 0),
    [suppliers]
  );

  function openAdd() {
    setEditing(null);
    setFormData(emptySupplierForm);
    setShowForm(true);
  }

  function openEdit(s: SupplierRecord) {
    setEditing(s);
    setFormData({
      name: s.name,
      contactPerson: s.contactPerson || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      notes: s.notes || '',
    });
    setShowForm(true);
  }

  function openRepay(s: SupplierRecord) {
    setRepayTarget(s);
    setRepayAmount(String(s.creditBalance || 0));
    setRepayMethod('CASH');
    setRepayRef('');
    setRepayNotes('');
    setRepayUseDrawer(false);
  }

  async function handleSave() {
    if (!formData.name.trim()) {
      addToast(t('Supplier name is required', 'ပေးသွင်းသူအမည် ထည့်ပါ'), 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        contactPerson: formData.contactPerson.trim() || null,
        phone: formData.phone.trim() || null,
        email: formData.email.trim() || null,
        address: formData.address.trim() || null,
        notes: formData.notes.trim() || null,
      };
      const url = editing ? `/api/suppliers/${editing.id}` : '/api/suppliers';
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to save supplier', 'ပေးသွင်းသူ သိမ်းမရပါ'), 'error');
        return;
      }

      if (editing) {
        setSuppliers((prev) =>
          prev.map((s) => (s.id === editing.id ? { ...s, ...data } : s))
        );
        addToast(t('Supplier updated', 'ပေးသွင်းသူ ပြင်ဆင်ပြီးပါပြီ'), 'success');
      } else {
        setSuppliers((prev) => [data, ...prev]);
        addToast(t('Supplier added', 'ပေးသွင်းသူအသစ် ထည့်ပြီးပါပြီ'), 'success');
      }
      setShowForm(false);
      router.refresh();
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRepay() {
    if (!repayTarget) return;
    const amt = parseFloat(repayAmount);
    if (!amt || amt <= 0) {
      addToast(t('Enter a valid amount', 'ပမာဏအမှန်ထည့်ပါ'), 'error');
      return;
    }
    setRepaying(true);
    try {
      const res = await fetch(`/api/suppliers/${repayTarget.id}/repay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          method: repayMethod,
          reference: repayRef.trim() || null,
          notes: repayNotes.trim() || null,
          useCashDrawer: repayMethod === 'CASH' ? repayUseDrawer : false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to record payment', 'ငွေပေးချေမှု မှတ်တမ်းတင်မရပါ'), 'error');
        return;
      }
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === repayTarget.id
            ? {
                ...s,
                creditBalance: data.newCreditBalance,
                payments: [data.payment, ...(s.payments || [])],
              }
            : s
        )
      );
      addToast(t('Supplier payment recorded', 'ပေးသွင်းသူသို့ ငွေပေးချေမှု မှတ်တမ်းတင်ပြီးပါပြီ'), 'success');
      setRepayTarget(null);
      router.refresh();
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setRepaying(false);
    }
  }

  async function handleDeactivate(supplier: SupplierRecord) {
    if (!window.confirm(t(`Deactivate supplier "${supplier.name}"?`, `"${supplier.name}" ကို ရပ်ဆိုင်းလိုပါသလား?`))) {
      return;
    }
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to deactivate supplier', 'ရပ်ဆိုင်းမရပါ'), 'error');
        return;
      }
      setSuppliers((prev) =>
        prev.map((s) => (s.id === supplier.id ? { ...s, isActive: false } : s))
      );
      addToast(t('Supplier deactivated', 'ပေးသွင်းသူ ရပ်ဆိုင်းပြီးပါပြီ'), 'success');
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    }
  }

  async function handleReactivate(supplier: SupplierRecord) {
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to reactivate supplier', 'ပြန်ဖွင့်မရပါ'), 'error');
        return;
      }
      setSuppliers((prev) =>
        prev.map((s) => (s.id === supplier.id ? { ...s, isActive: true } : s))
      );
      addToast(t('Supplier reactivated', 'ပေးသွင်းသူ ပြန်လည်အသက်သွင်းပြီးပါပြီ'), 'success');
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Suppliers', 'ပေးသွင်းသူများ')}</h1>
          <p className="page-subtitle mm-text">
            {t('Vendor Directory & Accounts Payable', 'ပေးသွင်းသူစာရင်းနှင့် ပေးရန်ကျန်အကြွေးစီမံခန့်ခွဲမှု')}
          </p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openAdd}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('Add Supplier', 'ပေးသွင်းသူထည့်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        <div className="flex gap-md" style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}>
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
              {t('Active Suppliers', 'လက်ရှိပေးသွင်းသူ')}
            </div>
            <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700 }}>{activeSupplierCount}</div>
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
              {t('Total Accounts Payable', 'ပေးရန်ကျန် စုစုပေါင်း')}
            </div>
            <div
              style={{
                fontSize: 'var(--text-2xl)',
                fontWeight: 700,
                color: totalPayables > 0 ? 'var(--danger)' : 'var(--success)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {formatCurrency(totalPayables)}
            </div>
          </div>
        </div>

        <SuppliersTable
          suppliers={filtered}
          search={search}
          showInactive={showInactive}
          canEdit={canEdit}
          allowDelete={allowDelete}
          onSearchChange={setSearch}
          onShowInactiveChange={setShowInactive}
          onRepay={openRepay}
          onViewDetail={setDetailTarget}
          onEdit={openEdit}
          onDeactivate={handleDeactivate}
          onReactivate={handleReactivate}
        />
      </div>

      <SupplierFormModal
        isOpen={showForm}
        isEditing={!!editing}
        formData={formData}
        saving={saving}
        onChange={(f, v) => setFormData((prev) => ({ ...prev, [f]: v }))}
        onSave={handleSave}
        onClose={() => setShowForm(false)}
      />

      <SupplierDetailModal
        supplier={detailTarget}
        onClose={() => setDetailTarget(null)}
        onPay={openRepay}
      />

      <SupplierRepayModal
        supplier={repayTarget}
        amount={repayAmount}
        method={repayMethod}
        reference={repayRef}
        notes={repayNotes}
        useCashDrawer={repayUseDrawer}
        submitting={repaying}
        onChangeAmount={setRepayAmount}
        onChangeMethod={(m) => {
          setRepayMethod(m);
          if (m !== 'CASH') setRepayUseDrawer(false);
        }}
        onChangeReference={setRepayRef}
        onChangeNotes={setRepayNotes}
        onChangeUseCashDrawer={setRepayUseDrawer}
        onSubmit={handleRepay}
        onClose={() => setRepayTarget(null)}
      />
    </>
  );
}
