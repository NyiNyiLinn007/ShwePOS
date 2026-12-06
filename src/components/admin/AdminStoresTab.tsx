'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatDate } from '@/lib/utils';
import type { PlanConfigDTO } from '@/lib/planHelpers';
import {
  Ban,
  CheckCircle2,
  Loader2,
  Search,
  SlidersHorizontal,
  X,
} from '@/components/ui/Icons';

interface AdminStoreRow {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  phone: string | null;
  planCode: string;
  effectivePlanCode: string;
  subscriptionStatus: string;
  effectiveStatus: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  graceEndsAt: string | null;
  extraProductSlots: number;
  extraProductSlotsEndsAt: string | null;
  extraUserSlots: number;
  extraUserSlotsEndsAt: string | null;
  extraBranchSlots: number;
  extraBranchSlotsEndsAt: string | null;
  isActive: boolean;
  suspendedReason: string | null;
  createdAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    emailVerifiedAt: string | null;
  } | null;
  usage: {
    products: number;
    users: number;
    monthlySales: number;
  };
}

interface AdminStoresTabProps {
  plans: PlanConfigDTO[];
  initialSearch?: string;
  onStoreMutated: () => void;
}

function statusBadge(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'badge-success';
    case 'TRIALING':
      return 'badge-primary';
    case 'PAST_DUE':
      return 'badge-warning';
    case 'SUSPENDED':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

export function AdminStoresTab({
  plans,
  initialSearch = '',
  onStoreMutated,
}: AdminStoresTabProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [search, setSearch] = useState(initialSearch);
  const [planFilter, setPlanFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AdminStoreRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [editing, setEditing] = useState<AdminStoreRow | null>(null);
  const [editPlan, setEditPlan] = useState('FREE');
  const [editStatus, setEditStatus] = useState('ACTIVE');
  const [extendDays, setExtendDays] = useState('');
  const [editExtraProducts, setEditExtraProducts] = useState(0);
  const [editExtraUsers, setEditExtraUsers] = useState(0);
  const [editExtraBranches, setEditExtraBranches] = useState(0);
  const [extendAddonDays, setExtendAddonDays] = useState('');
  const [createGrantInvoice, setCreateGrantInvoice] = useState(true);
  const [suspendedReason, setSuspendedReason] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);

  const fetchStores = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (planFilter !== 'ALL') qs.set('planCode', planFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);

      const res = await fetch(`/api/admin/stores?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to fetch stores', 'ဆိုင်စာရင်း ဖတ်မရပါ'), 'error');
        return;
      }
      setRows(json.stores ?? []);
      setTotal(json.pagination?.total ?? 0);
      setTotalPages(json.pagination?.totalPages ?? 1);
      if (typeof json.pagination?.page === 'number' && json.pagination.page !== page) {
        setPage(json.pagination.page);
      }
    } catch {
      addToast(t('Network error loading stores', 'ဆိုင်စာရင်း ဖတ်စဉ် ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, planFilter, statusFilter, addToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchStores();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchStores]);

  function openManage(store: AdminStoreRow) {
    setEditing(store);
    setEditPlan(store.effectivePlanCode);
    setEditStatus(store.isActive ? store.effectiveStatus : 'SUSPENDED');
    setExtendDays('');
    setEditExtraProducts(store.extraProductSlots ?? 0);
    setEditExtraUsers(store.extraUserSlots ?? 0);
    setEditExtraBranches(store.extraBranchSlots ?? 0);
    setExtendAddonDays('');
    setCreateGrantInvoice(true);
    setSuspendedReason(store.suspendedReason ?? '');
    setNote('');
  }

  async function saveStoreUpdate(extra?: {
    isActive?: boolean;
    verifyOwnerEmail?: boolean;
  }) {
    if (!editing) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        note: note.trim() || undefined,
      };

      if (extra?.verifyOwnerEmail) {
        // Standalone quick action: verify owner email without mutating plan/status (M-13)
        payload.verifyOwnerEmail = true;
      } else if (extra?.isActive === false) {
        // Standalone quick action: suspend store cleanly without applying extendDays (H-15)
        payload.isActive = false;
        payload.subscriptionStatus = 'SUSPENDED';
        payload.suspendedReason = suspendedReason.trim() || 'Suspended by platform administrator';
      } else if (extra?.isActive === true) {
        // Standalone Unsuspend: restore active flag cleanly so updateAdminStore derives status from dates (C-8)
        payload.isActive = true;
      } else {
        const currentEffectiveStatus = editing.isActive ? editing.effectiveStatus : 'SUSPENDED';
        if (editPlan !== editing.effectivePlanCode || editing.effectivePlanCode !== editing.planCode) {
          payload.planCode = editPlan;
        }
        if (
          editStatus !== currentEffectiveStatus ||
          editing.effectiveStatus !== editing.subscriptionStatus
        ) {
          payload.subscriptionStatus = editStatus;
        }
        if (editStatus === 'SUSPENDED') {
          payload.isActive = false;
          payload.suspendedReason = suspendedReason.trim() || 'Suspended by platform administrator';
        } else {
          const parsedExtend = Number.parseInt(extendDays, 10);
          if (Number.isFinite(parsedExtend) && parsedExtend > 0 && editPlan !== 'FREE') {
            payload.extendDays = parsedExtend;
            payload.createGrantInvoice = createGrantInvoice;
          }
          if (editExtraProducts !== (editing.extraProductSlots ?? 0)) {
            payload.extraProductSlots = Math.max(0, editExtraProducts);
          }
          if (editExtraUsers !== (editing.extraUserSlots ?? 0)) {
            payload.extraUserSlots = Math.max(0, editExtraUsers);
          }
          if (editExtraBranches !== (editing.extraBranchSlots ?? 0)) {
            payload.extraBranchSlots = Math.max(0, editExtraBranches);
          }
          const parsedAddonDays = Number.parseInt(extendAddonDays, 10);
          if (Number.isFinite(parsedAddonDays) && parsedAddonDays > 0) {
            payload.extendAddonDays = parsedAddonDays;
          }
        }
      }

      const res = await fetch(`/api/admin/stores/${encodeURIComponent(editing.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to update store', 'ဆိုင်အချက်အလက် ပြင်ဆင်မရပါ'), 'error');
        return;
      }
      addToast(
        t(`Updated "${editing.name}" successfully`, `"${editing.name}" ကို ပြင်ဆင်ပြီးပါပြီ`),
        'success'
      );
      setEditing(null);
      await fetchStores();
      onStoreMutated();
    } catch {
      addToast(t('Network error updating store', 'ဆိုင်ပြင်ဆင်စဉ် ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
      {/* Filter Bar */}
      <div
        className="glass-card"
        style={{
          padding: 'var(--space-md)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-sm)',
          alignItems: 'center',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            className="input"
            style={{ paddingLeft: 32 }}
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder={t('Search store name, slug, owner email...', 'ဆိုင်အမည်၊ ပိုင်ရှင်အီးမေးလ် ရှာရန်...')}
          />
        </div>

        <select
          className="input"
          style={{ width: 150 }}
          value={planFilter}
          onChange={(e) => {
            setPage(1);
            setPlanFilter(e.target.value);
          }}
        >
          <option value="ALL">{t('All Plans', 'Plan အားလုံး')}</option>
          {plans.map((p) => (
            <option key={p.code} value={p.code}>
              {p.code}
              {!p.isActive ? ` (${t('Inactive', 'ပိတ်ထား')})` : ''}
            </option>
          ))}
        </select>

        <select
          className="input"
          style={{ width: 160 }}
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
        >
          <option value="ALL">{t('All Statuses', 'အခြေအနေ အားလုံး')}</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="TRIALING">TRIALING</option>
          <option value="PAST_DUE">PAST_DUE</option>
          <option value="EXPIRED">EXPIRED</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>

        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginLeft: 'auto' }}>
          {total.toLocaleString()} {t('stores', 'ဆိုင်')}
        </span>
      </div>

      {/* Table */}
      <div className="glass-card" style={{ padding: 'var(--space-md)' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 36 }}>
            <Loader2 size={22} className="spin" />
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state" style={{ padding: 36 }}>
            <div className="empty-state-title">{t('No stores matched your filters', 'ကိုက်ညီသော ဆိုင်မရှိပါ')}</div>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Store', 'ဆိုင်')}</th>
                  <th>{t('Owner', 'ပိုင်ရှင်')}</th>
                  <th>{t('Plan / Status', 'Plan / အခြေအနေ')}</th>
                  <th>{t('Period End', 'သက်တမ်းကုန်ရက်')}</th>
                  <th>{t('Usage (P / U / Bills)', 'အသုံးပြုမှု')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Action', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const expiry =
                    s.effectiveStatus === 'TRIALING'
                      ? s.trialEndsAt
                      : s.effectiveStatus === 'PAST_DUE'
                        ? (s.graceEndsAt ?? s.currentPeriodEnd)
                        : (s.currentPeriodEnd ?? s.trialEndsAt);
                  return (
                    <tr key={s.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{s.name}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {s.slug} • {s.businessType}
                        </div>
                      </td>
                      <td>
                        <div>{s.owner?.name ?? '—'}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span>{s.owner?.email ?? '—'}</span>
                          {s.owner && !s.owner.emailVerifiedAt && (
                            <span className="badge badge-warning" style={{ fontSize: 10 }}>
                              {t('Unverified', 'အတည်မပြုရသေး')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-neutral">{s.effectivePlanCode}</span>
                          <span className={`badge ${statusBadge(s.effectiveStatus)}`}>
                            {s.effectiveStatus}
                          </span>
                          {(s.extraProductSlots > 0 || s.extraUserSlots > 0 || s.extraBranchSlots > 0) && (
                            <span className="badge badge-primary" style={{ fontSize: 10 }}>
                              {[
                                s.extraProductSlots > 0 ? `+${s.extraProductSlots}p` : null,
                                s.extraUserSlots > 0 ? `+${s.extraUserSlots}u` : null,
                                s.extraBranchSlots > 0 ? `+${s.extraBranchSlots}b` : null,
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)', fontVariantNumeric: 'tabular-nums' }}>
                        {expiry ? (
                          formatDate(expiry)
                        ) : s.effectivePlanCode !== 'FREE' && s.effectiveStatus === 'ACTIVE' ? (
                          <span className="badge badge-success" style={{ fontSize: 10 }}>
                            {t('Indefinite', 'သက်တမ်းမကန့်သတ်')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)', fontVariantNumeric: 'tabular-nums' }}>
                        {s.usage.products} / {s.usage.users} / {s.usage.monthlySales}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openManage(s)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <SlidersHorizontal size={13} />
                          {t('Manage', 'စီမံ')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'var(--space-md)' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t('Previous', 'ရှေ့')}
            </button>
            <span style={{ fontSize: 'var(--text-xs)', alignSelf: 'center', color: 'var(--text-muted)' }}>
              {page} / {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              {t('Next', 'နောက်')}
            </button>
          </div>
        )}
      </div>

      {/* Manage Store Modal */}
      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 560, width: '95vw' }}
          >
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 className="heading-4">{editing.name}</h3>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {editing.owner?.email ?? editing.slug}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setEditing(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
                <div className="input-group">
                  <label className="input-label">{t('Plan Tier', 'Plan အမျိုးအစား')}</label>
                  <select
                    className="input"
                    value={editPlan}
                    onChange={(e) => setEditPlan(e.target.value)}
                  >
                    {plans.map((p) => (
                      <option
                        key={p.code}
                        value={p.code}
                        disabled={p.code !== 'FREE' && !p.isActive && p.code !== editPlan}
                      >
                        {p.code} ({p.nameEn}){!p.isActive ? ` — ${t('Inactive', 'ပိတ်ထား')}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="input-group">
                  <label className="input-label">{t('Subscription Status', 'အခြေအနေ')}</label>
                  <select
                    className="input"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIALING">TRIALING</option>
                    <option value="PAST_DUE">PAST_DUE</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
              </div>

              <div className="input-group">
                <label className="input-label">
                  {t('Extend Subscription / Trial (Days)', 'သက်တမ်းတိုးမည့် ရက်အရေအတွက်')}
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    className="input"
                    style={{ width: 120, fontFamily: 'var(--font-mono)' }}
                    value={extendDays}
                    onChange={(e) => setExtendDays(e.target.value)}
                    placeholder="e.g. 30"
                  />
                  {[14, 30, 90, 365].map((days) => (
                    <button
                      key={days}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setExtendDays(String(days))}
                    >
                      +{days}d
                    </button>
                  ))}
                </div>
                {Number.parseInt(extendDays, 10) > 0 && editPlan !== 'FREE' && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', marginTop: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={createGrantInvoice}
                      onChange={(e) => setCreateGrantInvoice(e.target.checked)}
                    />
                    {t('Record Admin Grant invoice in billing ledger', 'Admin Grant ပြေစာ မှတ်တမ်းတင်မည်')}
                  </label>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 'var(--space-sm)' }}>
                <div className="input-group">
                  <label className="input-label">{t('Extra Products', 'ကုန်ပစ္စည်းအပို')}</label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    step={50}
                    className="input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    value={editExtraProducts}
                    onChange={(e) => setEditExtraProducts(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">{t('Extra Users', 'ဝန်ထမ်းအပို')}</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    className="input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    value={editExtraUsers}
                    onChange={(e) => setEditExtraUsers(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">{t('Extra Branches', 'ဆိုင်ခွဲအပို')}</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    className="input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    value={editExtraBranches}
                    onChange={(e) => setEditExtraBranches(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">{t('Add-On +Days', 'Add-On +ရက်')}</label>
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    className="input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    placeholder="30"
                    value={extendAddonDays}
                    onChange={(e) => setExtendAddonDays(e.target.value)}
                  />
                </div>
              </div>

              {(editStatus === 'SUSPENDED' || !editing.isActive) && (
                <div className="input-group">
                  <label className="input-label">{t('Suspension Reason', 'ရပ်ဆိုင်းရသည့် အကြောင်းရင်း')}</label>
                  <input
                    type="text"
                    className="input"
                    value={suspendedReason}
                    onChange={(e) => setSuspendedReason(e.target.value)}
                    placeholder={t('Reason shown to store owner', 'ဆိုင်ပိုင်ရှင်ထံ ပြသမည့် အကြောင်းရင်း')}
                  />
                </div>
              )}

              <div className="input-group">
                <label className="input-label">{t('Audit Note (Optional)', 'မှတ်ချက် (မထည့်လည်းရ)')}</label>
                <input
                  type="text"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('Internal reason for this change', 'ပြောင်းလဲရသည့် မှတ်ချက်')}
                />
              </div>

              {/* Quick actions */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  paddingTop: 'var(--space-sm)',
                  borderTop: '1px solid var(--border-subtle)',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {editing.owner && !editing.owner.emailVerifiedAt && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={saving}
                      onClick={() => void saveStoreUpdate({ verifyOwnerEmail: true })}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <CheckCircle2 size={14} />
                      {t('Verify Email', 'Email အတည်ပြု')}
                    </button>
                  )}
                  {editing.isActive ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={saving}
                      onClick={() => void saveStoreUpdate({ isActive: false })}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <Ban size={14} />
                      {t('Suspend', 'ရပ်ဆိုင်း')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={saving}
                      onClick={() => void saveStoreUpdate({ isActive: true })}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--success)' }}
                    >
                      <CheckCircle2 size={14} />
                      {t('Unsuspend', 'ပြန်ဖွင့်')}
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setEditing(null)}
                  >
                    {t('Cancel', 'မလုပ်တော့ပါ')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving}
                    onClick={() => void saveStoreUpdate()}
                  >
                    {saving ? t('Saving...', 'သိမ်းနေသည်...') : t('Save Changes', 'သိမ်းမည်')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
