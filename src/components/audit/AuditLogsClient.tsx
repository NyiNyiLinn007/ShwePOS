'use client';

import React, { useState, useCallback, useRef } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime, getMyanmarDateKey } from '@/lib/utils';
import { escapeCsvCell } from '@/lib/csv';
import { Download, RefreshCw } from '@/components/ui/Icons';
import type { AuditLogRecord } from '@/types';
import {
  ACTION_LABELS,
  ACTION_OPTIONS,
  AuditLogsTable,
  AuditLogMetadataModal,
  formatAuditRoleLabel,
  type AuditLogsPagination,
} from '@/components/audit/AuditLogsTableAndModal';

interface AuditLogsClientProps {
  initialLogs: AuditLogRecord[];
  initialPagination: AuditLogsPagination;
  users: Array<{ id: string; name: string; role: string }>;
  canExportData?: boolean;
}

export function AuditLogsClient({
  initialLogs,
  initialPagination,
  users,
  canExportData = true,
}: AuditLogsClientProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();
  const tRef = useRef(t);
  tRef.current = t;

  const getActionLabel = (action: string) =>
    ACTION_LABELS[action]?.[language] ?? action;

  const [logs, setLogs] = useState<AuditLogRecord[]>(initialLogs);
  const [pagination, setPagination] = useState<AuditLogsPagination>(initialPagination);
  const [loading, setLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogRecord | null>(null);

  const fetchLogs = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (actionFilter) params.set('action', actionFilter);
      if (userFilter) params.set('userId', userFilter);
      if (search.trim()) params.set('search', search.trim());
      params.set('page', String(Math.max(1, targetPage)));
      params.set('limit', '50');

      const res = await fetch(`/api/audit-logs?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } else {
        addToast(tRef.current('Failed to load audit logs', 'မှတ်တမ်းများ ဖတ်မရပါ'), 'error');
      }
    } catch {
      addToast(tRef.current('Failed to load audit logs', 'မှတ်တမ်းများ ဖတ်မရပါ'), 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, actionFilter, userFilter, search, addToast]);

  function handleExportCsv() {
    if (!canExportData) return;
    if (logs.length === 0) {
      addToast(t('No audit logs to export', 'ထုတ်ယူရန် မှတ်တမ်း မရှိပါ'), 'warning');
      return;
    }
    const header = ['Timestamp', 'User', 'Role', 'Action', 'Entity', 'Entity ID', 'Summary', 'Metadata']
      .map(escapeCsvCell)
      .join(',');
    const rows = logs.map((l) =>
      [
        formatDateTime(l.createdAt),
        l.user?.name || l.userId,
        l.user?.role || '',
        l.action,
        l.entityType,
        l.entityId || '',
        l.summary,
        l.metadata ? JSON.stringify(l.metadata) : '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shwepos-audit-logs-${getMyanmarDateKey()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast(t('Audit logs exported to CSV', 'Audit မှတ်တမ်းများ CSV ထုတ်ယူပြီးပါပြီ'), 'success');
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Security Audit Logs', 'လုံခြုံရေးနှင့် လုပ်ဆောင်ချက် မှတ်တမ်းများ')}</h1>
          <p className="page-subtitle mm-text">
            {t(
              'Immutable trail of voids, refunds, price overrides, stock adjustments & admin changes',
              'ဘောင်ချာပယ်ဖျက်ခြင်း၊ ဈေးပြင်ခြင်း၊ Stock ချိန်ညှိခြင်းနှင့် အရေးကြီးလုပ်ဆောင်ချက်မှတ်တမ်းများ'
            )}
          </p>
        </div>
        <div className="page-actions" style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          {canExportData && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportCsv}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Download size={15} strokeWidth={1.75} />
              {t('Export CSV', 'CSV ထုတ်ရန်')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void fetchLogs(1)}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={15} strokeWidth={1.75} />
            {loading ? t('Loading...', 'ရှာနေသည်...') : t('Apply Filters', 'စစ်ထုတ်မည်')}
          </button>
        </div>
      </div>

      <div className="page-body">
        <div
          className="glass-card"
          style={{
            marginBottom: 'var(--space-lg)',
            padding: 'var(--space-md)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-sm)',
            alignItems: 'flex-end',
          }}
        >
          <div className="input-group" style={{ margin: 0, flex: '1 1 200px' }}>
            <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
              {t('search')}
            </label>
            <input
              type="text"
              className="input"
              placeholder={t('Invoice, product, summary...', 'ဘောင်ချာ၊ ပစ္စည်းအမည် ရှာပါ...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="input-group" style={{ margin: 0 }}>
            <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
              {t('From', 'မှ')}
            </label>
            <input
              type="date"
              className="input"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ width: 150 }}
            />
          </div>
          <div className="input-group" style={{ margin: 0 }}>
            <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
              {t('To', 'ထိ')}
            </label>
            <input
              type="date"
              className="input"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ width: 150 }}
            />
          </div>
          <div className="input-group" style={{ margin: 0, minWidth: 190 }}>
            <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
              {t('Action Type', 'လုပ်ဆောင်ချက်အမျိုးအစား')}
            </label>
            <select
              className="input"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">{t('All Actions', 'လုပ်ဆောင်ချက်အားလုံး')}</option>
              {ACTION_OPTIONS.map((a) => (
                <option key={a} value={a}>
                  {getActionLabel(a)}
                </option>
              ))}
            </select>
          </div>
          <div className="input-group" style={{ margin: 0, minWidth: 160 }}>
            <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
              {t('Staff / User', 'ဝန်ထမ်း')}
            </label>
            <select
              className="input"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
            >
              <option value="">{t('All Users', 'အသုံးပြုသူအားလုံး')}</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({formatAuditRoleLabel(u.role, t)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <AuditLogsTable
          logs={logs}
          pagination={pagination}
          loading={loading}
          onSelectLog={setSelectedLog}
          onPageChange={(page) => void fetchLogs(page)}
        />
      </div>

      <AuditLogMetadataModal
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </>
  );
}
