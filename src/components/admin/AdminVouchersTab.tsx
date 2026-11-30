'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatDate } from '@/lib/utils';
import { escapeCsvCell } from '@/lib/csv';
import type { PlanConfigDTO } from '@/lib/planHelpers';
import { Copy, Download, Loader2, Plus, Tag } from '@/components/ui/Icons';

interface AdminVoucherRow {
  id: string;
  code: string;
  planCode: string;
  durationDays: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  batchLabel: string | null;
  redeemedAt: string | null;
  redeemedByStore: { id: string; name: string; slug: string } | null;
  redeemedStores?: Array<{ id: string; name: string; slug: string }>;
  createdByName: string;
  createdAt: string;
}

interface AdminVouchersTabProps {
  plans: PlanConfigDTO[];
}

export function AdminVouchersTab({ plans }: AdminVouchersTabProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const paidPlans = plans.filter((p) => p.code !== 'FREE' && p.isActive);
  const [planCode, setPlanCode] = useState(paidPlans[0]?.code ?? 'PRO');
  const resolvedPlanCode = paidPlans.some((p) => p.code === planCode)
    ? planCode
    : (paidPlans[0]?.code ?? '');
  const [durationDays, setDurationDays] = useState(30);
  const [quantity, setQuantity] = useState(5);
  const [maxUses, setMaxUses] = useState(1);
  const [expiresAt, setExpiresAt] = useState('');
  const [batchLabel, setBatchLabel] = useState('');
  const [prefix, setPrefix] = useState('SHWE');
  const [generating, setGenerating] = useState(false);
  const [recentCodes, setRecentCodes] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [vouchers, setVouchers] = useState<AdminVoucherRow[]>([]);
  const [batchFilter, setBatchFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchVouchers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '50' });
      if (batchFilter.trim()) qs.set('batchLabel', batchFilter.trim());
      const res = await fetch(`/api/admin/vouchers?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to fetch vouchers', 'Voucher စာရင်း ဖတ်မရပါ'), 'error');
        return;
      }
      setVouchers(json.vouchers ?? []);
      setTotalPages(json.pagination?.totalPages ?? 1);
      if (typeof json.pagination?.page === 'number' && json.pagination.page !== page) {
        setPage(json.pagination.page);
      }
    } catch {
      addToast(t('Network error loading vouchers', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setLoading(false);
    }
  }, [batchFilter, page, addToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchVouchers();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchVouchers]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch('/api/admin/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planCode: resolvedPlanCode,
          durationDays: Number(durationDays) || 30,
          quantity: Number(quantity) || 1,
          maxUses: Number(maxUses) || 1,
          expiresAt: expiresAt || null,
          batchLabel: batchLabel.trim() || null,
          prefix: prefix.trim() || 'SHWE',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to generate vouchers', 'Voucher ထုတ်လုပ်မရပါ'), 'error');
        return;
      }
      const generatedCodes = (json.codes ?? []).map((c: { code: string }) => c.code);
      setRecentCodes(generatedCodes);
      addToast(
        t(
          `Generated ${generatedCodes.length} prepaid voucher code(s)`,
          `Prepaid Voucher ကုဒ် ${generatedCodes.length} ခု ထုတ်လုပ်ပြီးပါပြီ`
        ),
        'success'
      );
      await fetchVouchers();
    } catch {
      addToast(t('Network error generating vouchers', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function toggleVoucher(v: AdminVoucherRow) {
    try {
      const res = await fetch(`/api/admin/vouchers/${encodeURIComponent(v.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !v.isActive }),
      });
      if (!res.ok) {
        const json = await res.json();
        addToast(json.error || t('Failed to update voucher', 'ပြင်ဆင်မရပါ'), 'error');
        return;
      }
      await fetchVouchers();
    } catch {
      addToast(t('Network error updating voucher', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    }
  }

  function copyText(text: string) {
    navigator.clipboard.writeText(text).then(
      () => addToast(t('Copied to clipboard', 'ကူးယူပြီးပါပြီ'), 'success'),
      () => addToast(t('Copy failed', 'ကူးယူမရပါ'), 'error')
    );
  }

  function exportCsv() {
    const header = ['Code', 'Plan', 'DurationDays', 'Used', 'MaxUses', 'Active', 'Batch', 'ExpiresAt', 'RedeemedStore'];
    const lines = [
      header.map(escapeCsvCell).join(','),
      ...vouchers.map((v) =>
        [
          v.code,
          v.planCode,
          v.durationDays,
          v.usedCount,
          v.maxUses,
          v.isActive ? 'YES' : 'NO',
          v.batchLabel ?? '',
          v.expiresAt ? formatDate(v.expiresAt) : '',
          (v.redeemedStores && v.redeemedStores.length > 0
            ? v.redeemedStores.map((s) => s.name).join('; ')
            : v.redeemedByStore?.name) ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shwepos-vouchers.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      {/* Batch Generator Form */}
      <form onSubmit={handleGenerate} className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-md)' }}>
          <Tag size={17} style={{ color: 'var(--primary)' }} />
          {t('Generate Prepaid Voucher Batch', 'Prepaid Voucher ကုဒ်အသစ်များ ထုတ်လုပ်ရန်')}
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 'var(--space-md)',
          }}
        >
          <div className="input-group">
            <label className="input-label">{t('Target Plan', 'Plan အမျိုးအစား')}</label>
            <select
              className="input"
              value={resolvedPlanCode}
              onChange={(e) => setPlanCode(e.target.value)}
              disabled={paidPlans.length === 0}
            >
              {paidPlans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} ({p.nameEn})
                </option>
              ))}
            </select>
          </div>

          <div className="input-group">
            <label className="input-label">{t('Duration (Days)', 'သက်တမ်း (ရက်)')}</label>
            <input
              type="number"
              min={1}
              max={3650}
              className="input"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={durationDays}
              onChange={(e) => setDurationDays(Math.max(1, Number(e.target.value) || 30))}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Quantity (1–50)', 'အရေအတွက် (၁–၅၀)')}</label>
            <input
              type="number"
              min={1}
              max={50}
              className="input"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={quantity}
              onChange={(e) => setQuantity(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Max Uses / Code', 'ကုဒ်တစ်ခု သုံးနိုင်ကြိမ်')}</label>
            <input
              type="number"
              min={1}
              max={1000}
              className="input"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={maxUses}
              onChange={(e) => setMaxUses(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Prefix', 'ရှေ့ဆက်စာလုံး')}</label>
            <input
              type="text"
              maxLength={10}
              className="input"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Batch Label (Optional)', 'အုပ်စုအမည်')}</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Yangon-Reseller-Nov"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
            />
          </div>

          <div className="input-group">
            <label className="input-label">{t('Expires At (Optional)', 'ကုဒ်သက်တမ်းကုန်ရက်')}</label>
            <input
              type="date"
              className="input"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 'var(--space-md)' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {[30, 90, 180, 365].map((d) => (
              <button
                key={d}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDurationDays(d)}
              >
                {d}d
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={generating || paidPlans.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={15} />
            {generating ? t('Generating...', 'ထုတ်လုပ်နေသည်...') : t('Generate Vouchers', 'Voucher ထုတ်လုပ်မည်')}
          </button>
        </div>

        {recentCodes.length > 0 && (
          <div
            style={{
              marginTop: 'var(--space-md)',
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 'var(--text-xs)' }}>
                {t('Newly Generated Codes', 'အသစ်ထုတ်လုပ်ထားသော ကုဒ်များ')} ({recentCodes.length})
              </strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyText(recentCodes.join('\n'))}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Copy size={13} />
                {t('Copy All', 'အားလုံးကူးမည်')}
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {recentCodes.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="badge badge-primary"
                  onClick={() => copyText(c)}
                  style={{ fontFamily: 'var(--font-mono)', cursor: 'pointer', border: 'none' }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Vouchers Table */}
      <div className="glass-card" style={{ padding: 'var(--space-md)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 'var(--space-md)' }}>
          <input
            type="text"
            className="input"
            style={{ maxWidth: 260 }}
            value={batchFilter}
            onChange={(e) => {
              setPage(1);
              setBatchFilter(e.target.value);
            }}
            placeholder={t('Filter by batch label...', 'အုပ်စုအမည်ဖြင့် ရှာရန်...')}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={exportCsv}
            disabled={vouchers.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <Download size={14} />
            {t('Export CSV', 'CSV ထုတ်မည်')}
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 36 }}>
            <Loader2 size={22} className="spin" />
          </div>
        ) : vouchers.length === 0 ? (
          <div className="empty-state" style={{ padding: 36 }}>
            <div className="empty-state-title">{t('No vouchers created yet', 'Voucher ကုဒ် မရှိသေးပါ')}</div>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Code', 'ကုဒ်')}</th>
                  <th>{t('Plan / Days', 'Plan / ရက်')}</th>
                  <th>{t('Uses', 'အသုံးပြုကြိမ်')}</th>
                  <th>{t('Expires', 'သက်တမ်းကုန်ရက်')}</th>
                  <th>{t('Batch / Redeemed By', 'အုပ်စု / သုံးစွဲဆိုင်')}</th>
                  <th>{t('Status', 'အခြေအနေ')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Action', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => {
                  const exhausted = v.usedCount >= v.maxUses;
                  const expired = Boolean(v.expiresAt && new Date(v.expiresAt).getTime() < Date.now());
                  return (
                    <tr key={v.id}>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => copyText(v.code)}
                          style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, padding: '2px 6px', gap: 5 }}
                        >
                          {v.code}
                          <Copy size={12} />
                        </button>
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        <span className="badge badge-neutral">{v.planCode}</span> • {v.durationDays}d
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 'var(--text-xs)' }}>
                        {v.usedCount} / {v.maxUses}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 'var(--text-xs)' }}>
                        {v.expiresAt ? formatDate(v.expiresAt) : t('No expiry', 'သက်တမ်းမရှိ')}
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        <div>{v.batchLabel || '—'}</div>
                        {(v.redeemedStores && v.redeemedStores.length > 0
                          ? v.redeemedStores
                          : v.redeemedByStore
                            ? [v.redeemedByStore]
                            : []
                        ).length > 0 && (
                          <div style={{ color: 'var(--text-muted)' }}>
                            {(v.redeemedStores && v.redeemedStores.length > 0
                              ? v.redeemedStores
                              : v.redeemedByStore
                                ? [v.redeemedByStore]
                                : []
                            )
                              .map((s) => s.name)
                              .join(', ')}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            exhausted
                              ? 'badge-neutral'
                              : expired
                                ? 'badge-warning'
                                : v.isActive
                                  ? 'badge-success'
                                  : 'badge-danger'
                          }`}
                        >
                          {exhausted
                            ? t('Used', 'သုံးပြီး')
                            : expired
                              ? t('Expired', 'သက်တမ်းကုန်')
                              : v.isActive
                                ? t('Active', 'ဖွင့်ထား')
                                : t('Disabled', 'ပိတ်ထား')}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {!exhausted && !expired && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void toggleVoucher(v)}
                          >
                            {v.isActive ? t('Disable', 'ပိတ်မည်') : t('Enable', 'ဖွင့်မည်')}
                          </button>
                        )}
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
    </div>
  );
}
