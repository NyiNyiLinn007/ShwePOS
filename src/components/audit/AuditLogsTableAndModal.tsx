'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/utils';
import {
  ShieldCheck,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
} from '@/components/ui/Icons';
import type { AuditLogRecord } from '@/types';

export const ACTION_LABELS: Record<string, { en: string; mm: string }> = {
  SALE_VOID: { en: 'Sale Voided', mm: 'အရောင်းပယ်ဖျက်ခြင်း' },
  SALE_REFUND: { en: 'Full Refund', mm: 'ဘောင်ချာအပြည့် ပြန်အမ်းခြင်း' },
  SALE_PARTIAL_REFUND: { en: 'Partial Refund', mm: 'ပစ္စည်းအချို့ ပြန်အမ်းခြင်း' },
  PRICE_OVERRIDE: { en: 'POS Price Override', mm: 'POS ဈေးနှုန်းပြင်ရောင်းခြင်း' },
  PRODUCT_PRICE_CHANGE: { en: 'Product Price Changed', mm: 'ကုန်ပစ္စည်းဈေးနှုန်း ပြောင်းလဲခြင်း' },
  STOCK_ADJUSTMENT: { en: 'Stock Adjustment', mm: 'ကုန်လက်ကျန် ချိန်ညှိခြင်း' },
  PURCHASE_ORDER_CREATED: { en: 'Purchase Order Received', mm: 'ကုန်အဝယ် လက်ခံသွင်းခြင်း' },
  PURCHASE_ORDER_CANCELLED: { en: 'Purchase Order Cancelled', mm: 'ကုန်အဝယ် ပယ်ဖျက်ခြင်း' },
  SUPPLIER_DEBT_REPAYMENT: { en: 'Supplier Debt Paid', mm: 'ပေးသွင်းသူအကြွေး ပေးချေခြင်း' },
  CUSTOMER_DEBT_REPAYMENT: { en: 'Customer Debt Received', mm: 'ဖောက်သည်အကြွေး လက်ခံခြင်း' },
  SHIFT_CLOSED: { en: 'Shift Closed', mm: 'အဆိုင်းပိတ်ခြင်း' },
  USER_CREATED: { en: 'User Account Created', mm: 'ဝန်ထမ်းအကောင့် ဖန်တီးခြင်း' },
  USER_UPDATED: { en: 'User Account Updated', mm: 'ဝန်ထမ်းအကောင့် ပြင်ဆင်ခြင်း' },
  SETTINGS_UPDATED: { en: 'Settings Updated', mm: 'ဆိုင်ဆက်တင် ပြင်ဆင်ခြင်း' },
  DATA_MIGRATION_IMPORT: { en: 'Excel Data Imported', mm: 'Excel ဒေတာ သွင်းယူခြင်း' },
  DATA_MIGRATION_EXPORT: { en: 'Excel Data Exported', mm: 'Excel ဒေတာ ထုတ်ယူခြင်း' },
  CUSTOMER_CREDIT_RECONCILED: { en: 'Customer Credit Reconciled', mm: 'ဖောက်သည်အကြွေးစာရင်း တိုက်ဆိုင်ပြင်ဆင်ခြင်း' },
  STOCKTAKE_COMPLETED: { en: 'Stocktake Completed', mm: 'ကုန်လက်ကျန်စစ်ဆေးမှု အတည်ပြုခြင်း' },
  PROMOTION_UPDATED: { en: 'Promotion Saved', mm: 'ပရိုမိုးရှင်း သိမ်းဆည်းခြင်း' },
  QUOTATION_CREATED: { en: 'Quotation Created', mm: 'ဈေးနှုန်းကမ်းလှမ်းလွှာ ဖန်တီးခြင်း' },
  EXPENSE_CREATED: { en: 'Expense Recorded', mm: 'အသုံးစရိတ် မှတ်တမ်းတင်ခြင်း' },
  EXPENSE_UPDATED: { en: 'Expense Updated', mm: 'အသုံးစရိတ် ပြင်ဆင်ခြင်း' },
  EXPENSE_DELETED: { en: 'Expense Deleted', mm: 'အသုံးစရိတ် ဖျက်ခြင်း' },
  ROLE_CREATED: { en: 'Custom Role Created', mm: 'စိတ်ကြိုက်ရာထူး ဖန်တီးခြင်း' },
  ROLE_UPDATED: { en: 'Role Permissions Updated', mm: 'ရာထူးခွင့်ပြုချက် ပြင်ဆင်ခြင်း' },
  ROLE_DELETED: { en: 'Custom Role Deleted', mm: 'စိတ်ကြိုက်ရာထူး ဖျက်ခြင်း' },
  STORE_CREATED: { en: 'Store Branch Created', mm: 'ဆိုင်ခွဲအသစ် ဖွင့်လှစ်ခြင်း' },
  SUBSCRIPTION_SLIP_SUBMITTED: { en: 'Payment Slip Submitted', mm: 'ငွေလွှဲဘောင်ချာ တင်သွင်းခြင်း' },
  VOUCHER_REDEEMED: { en: 'Voucher Redeemed', mm: 'Voucher ကုဒ် အသုံးပြုခြင်း' },
  DEMO_DATA_LOADED: { en: 'Sample Demo Data Loaded', mm: 'နမူနာဒေတာ ထည့်သွင်းခြင်း' },
  DEMO_DATA_CLEARED: { en: 'Sample Demo Data Cleared', mm: 'နမူနာဒေတာ ရှင်းလင်းခြင်း' },
};

export const ENTITY_LABELS: Record<string, { en: string; mm: string }> = {
  SALE: { en: 'Sale', mm: 'အရောင်း' },
  PRODUCT: { en: 'Product', mm: 'ကုန်ပစ္စည်း' },
  INVENTORY: { en: 'Inventory', mm: 'ကုန်လက်ကျန်' },
  CUSTOMER: { en: 'Customer', mm: 'ဖောက်သည်' },
  SUPPLIER: { en: 'Supplier', mm: 'ပေးသွင်းသူ' },
  PURCHASE_ORDER: { en: 'Purchase Order', mm: 'ကုန်အဝယ်' },
  SHIFT: { en: 'Shift', mm: 'အဆိုင်း' },
  USER: { en: 'User', mm: 'ဝန်ထမ်း' },
  ROLE: { en: 'Store Role', mm: 'ဝန်ထမ်းရာထူး' },
  STORE: { en: 'Store', mm: 'ဆိုင်' },
  SUBSCRIPTION: { en: 'Subscription', mm: 'Plan စာရင်းသွင်းမှု' },
  SETTINGS: { en: 'Settings', mm: 'ဆက်တင်' },
  DATA_MIGRATION: { en: 'Data Migration', mm: 'ဒေတာကူးပြောင်းမှု' },
  STOCKTAKE: { en: 'Stocktake', mm: 'ကုန်လက်ကျန်စစ်ဆေးမှု' },
  PROMOTION: { en: 'Promotion', mm: 'ပရိုမိုးရှင်း' },
  QUOTATION: { en: 'Quotation', mm: 'ဈေးနှုန်းကမ်းလှမ်းလွှာ' },
  EXPENSE: { en: 'Expense', mm: 'အသုံးစရိတ်' },
};

export const ACTION_OPTIONS = Object.keys(ACTION_LABELS);

export interface AuditLogsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function getActionBadgeClass(action: string): string {
  if (action.includes('VOID') || action.includes('CANCELLED') || action.includes('DELETED')) return 'badge-danger';
  if (action.includes('REFUND') || action.includes('OVERRIDE') || action.includes('PRICE')) {
    return 'badge-warning';
  }
  if (action.includes('PURCHASE') || action.includes('REPAYMENT') || action.includes('CREATED')) return 'badge-success';
  return 'badge-primary';
}

export function formatAuditRoleLabel(
  role: string | null | undefined,
  t: (keyOrEn: string, mmFallback?: string) => string
): string {
  if (!role) return '';
  const lower = role.toLowerCase();
  if (lower === 'admin' || lower === 'manager' || lower === 'cashier' || lower === 'owner') {
    return lower === 'owner' ? t('Owner', 'ဆိုင်ပိုင်ရှင်') : t(lower);
  }
  return role;
}

interface AuditLogsTableProps {
  logs: AuditLogRecord[];
  pagination: AuditLogsPagination;
  loading: boolean;
  onSelectLog: (log: AuditLogRecord) => void;
  onPageChange: (page: number) => void;
}

export function AuditLogsTable({
  logs,
  pagination,
  loading,
  onSelectLog,
  onPageChange,
}: AuditLogsTableProps) {
  const { language, t } = useI18n();

  const getActionLabel = (action: string) =>
    ACTION_LABELS[action]?.[language] ?? action;

  const getEntityLabel = (entityType: string) =>
    ENTITY_LABELS[entityType]?.[language] ?? entityType;

  if (logs.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">
          <ShieldCheck size={28} strokeWidth={1.5} />
        </div>
        <div className="empty-state-title">{t('No audit records found', 'လုပ်ဆောင်ချက်မှတ်တမ်း မတွေ့ပါ')}</div>
        <div className="empty-state-text">
          {t(
            'Sensitive actions such as voids, refunds, price overrides, and stock adjustments will appear here automatically.',
            'ဘောင်ချာပယ်ဖျက်ခြင်း၊ ဈေးပြင်ရောင်းခြင်းနှင့် Stock ချိန်ညှိမှုများ လုပ်ဆောင်ပါက ဤနေရာတွင် အလိုအလျောက် မှတ်တမ်းတင်ပါမည်။'
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="table-container">
      <table className="table">
        <thead>
          <tr>
            <th>{t('Date & Time', 'ရက်စွဲနှင့်အချိန်')}</th>
            <th>{t('User', 'ဝန်ထမ်း')}</th>
            <th>{t('Action', 'လုပ်ဆောင်ချက်')}</th>
            <th>{t('Entity', 'အမျိုးအစား')}</th>
            <th>{t('Summary', 'အကျဉ်းချုပ်')}</th>
            <th style={{ width: 60 }}>{t('Details', 'အသေးစိတ်')}</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr key={log.id}>
              <td style={{ fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
                {formatDateTime(log.createdAt)}
              </td>
              <td>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {log.user?.name || '—'}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  {formatAuditRoleLabel(log.user?.role, t)}
                </div>
              </td>
              <td>
                <span
                  className={`badge ${getActionBadgeClass(log.action)}`}
                  style={{ fontSize: '11px' }}
                  title={log.action}
                >
                  {getActionLabel(log.action)}
                </span>
              </td>
              <td style={{ fontSize: 'var(--text-xs)' }}>
                {getEntityLabel(log.entityType)}
              </td>
              <td style={{ fontSize: 'var(--text-sm)', maxWidth: 420 }}>
                {log.summary}
              </td>
              <td>
                {log.metadata && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onSelectLog(log)}
                    title={t('Inspect metadata', 'အသေးစိတ်ကြည့်ရန်')}
                  >
                    <Eye size={15} strokeWidth={1.75} />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'var(--space-sm) var(--space-md)',
          borderTop: '1px solid var(--border-color)',
          fontSize: 'var(--text-xs)',
          color: 'var(--text-muted)',
        }}
      >
        <span>
          {t('Showing page', 'စာမျက်နှာ')} {pagination.page} / {pagination.totalPages} · {pagination.total.toLocaleString()} {t('records', 'မှတ်တမ်း')}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading || pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <ChevronLeft size={14} strokeWidth={1.75} />
            {t('Previous', 'ရှေ့သို့')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading || pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            {t('Next', 'နောက်သို့')}
            <ChevronRight size={14} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}

interface AuditLogMetadataModalProps {
  log: AuditLogRecord | null;
  onClose: () => void;
}

export function AuditLogMetadataModal({ log, onClose }: AuditLogMetadataModalProps) {
  const { language, t } = useI18n();

  if (!log) return null;

  const actionLabel = ACTION_LABELS[log.action]?.[language] ?? log.action;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <h2 className="modal-title">{actionLabel}</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 'var(--text-sm)' }}>
            <strong>{t('Summary', 'အကျဉ်းချုပ်')}:</strong> {log.summary}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {log.user?.name} ({formatAuditRoleLabel(log.user?.role, t)}) · {formatDateTime(log.createdAt)}
          </div>
          <pre
            style={{
              background: 'var(--bg-secondary)',
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              fontSize: 12,
              fontFamily: 'var(--font-mono)',
              overflowX: 'auto',
              maxHeight: 320,
            }}
          >
            {JSON.stringify(log.metadata, null, 2)}
          </pre>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
