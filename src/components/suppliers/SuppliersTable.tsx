'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { Truck, CreditCard, Eye, Pencil, Trash2 } from '@/components/ui/Icons';
import type { SupplierRecord } from '@/components/suppliers/SupplierModals';

interface SuppliersTableProps {
  suppliers: SupplierRecord[];
  search: string;
  showInactive: boolean;
  canEdit: boolean;
  allowDelete: boolean;
  onSearchChange: (value: string) => void;
  onShowInactiveChange: (checked: boolean) => void;
  onRepay: (supplier: SupplierRecord) => void;
  onViewDetail: (supplier: SupplierRecord) => void;
  onEdit: (supplier: SupplierRecord) => void;
  onDeactivate: (supplier: SupplierRecord) => void;
  onReactivate: (supplier: SupplierRecord) => void;
}

export function SuppliersTable({
  suppliers,
  search,
  showInactive,
  canEdit,
  allowDelete,
  onSearchChange,
  onShowInactiveChange,
  onRepay,
  onViewDetail,
  onEdit,
  onDeactivate,
  onReactivate,
}: SuppliersTableProps) {
  const { t } = useI18n();

  return (
    <>
      <div
        className="flex gap-md"
        style={{ marginBottom: 'var(--space-lg)', alignItems: 'center', flexWrap: 'wrap' }}
      >
        <div style={{ flex: '1 1 280px', maxWidth: 400 }}>
          <input
            type="text"
            className="input input-search"
            placeholder={t('Search supplier by name, contact, phone...', 'ပေးသွင်းသူအမည်၊ ဖုန်းဖြင့် ရှာပါ...')}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 'var(--text-sm)',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => onShowInactiveChange(e.target.checked)}
            style={{ width: 15, height: 15, accentColor: 'var(--primary)' }}
          />
          {t('Show inactive suppliers', 'ပိတ်ထားသော ပေးသွင်းသူများ ပြသရန်')}
        </label>
      </div>

      {suppliers.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Truck size={28} strokeWidth={1.5} />
          </div>
          <div className="empty-state-title">{t('No suppliers found', 'ပေးသွင်းသူ မတွေ့ပါ')}</div>
          <div className="empty-state-text">
            {t('Add your distributors and wholesalers to track purchase orders and payables', 'ကုန်အဝယ်မှတ်တမ်းနှင့် အကြွေးစာရင်းထိန်းရန် ပေးသွင်းသူများ ထည့်သွင်းပါ')}
          </div>
        </div>
      ) : (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{t('Supplier', 'ပေးသွင်းသူ')}</th>
                <th>{t('Contact', 'ဆက်သွယ်သူ')}</th>
                <th>{t('phone')}</th>
                <th style={{ textAlign: 'center' }}>{t('Orders', 'အဝယ်အရေအတွက်')}</th>
                <th style={{ textAlign: 'right' }}>{t('Payable Due', 'ပေးရန်ကျန်ငွေ')}</th>
                <th style={{ width: 170 }}>{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id} style={s.isActive === false ? { opacity: 0.65 } : undefined}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                      <span>{s.name}</span>
                      {s.isActive === false && (
                        <span className="badge badge-neutral" style={{ fontSize: 10 }}>
                          {t('Inactive', 'ပိတ်ထားသည်')}
                        </span>
                      )}
                    </div>
                    {s.address && (
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {s.address}
                      </div>
                    )}
                  </td>
                  <td style={{ fontSize: 'var(--text-sm)' }}>{s.contactPerson || '—'}</td>
                  <td style={{ fontSize: 'var(--text-sm)' }}>{s.phone || '—'}</td>
                  <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                    {s.purchaseOrderCount ?? 0}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                    {s.creditBalance > 0 ? (
                      <span className="badge badge-danger">{formatCurrency(s.creditBalance)}</span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>0 K</span>
                    )}
                  </td>
                  <td>
                    <div className="table-actions">
                      {canEdit && s.creditBalance > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onRepay(s)}
                          title={t('Pay Supplier Debt', 'အကြွေးပေးချေရန်')}
                          style={{ color: 'var(--warning)' }}
                        >
                          <CreditCard size={15} strokeWidth={1.75} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onViewDetail(s)}
                        title={t('View History', 'မှတ်တမ်းကြည့်ရန်')}
                      >
                        <Eye size={15} strokeWidth={1.75} />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onEdit(s)}
                          title={t('edit')}
                        >
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                      )}
                      {allowDelete && s.isActive !== false && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onDeactivate(s)}
                          title={t('deactivate')}
                          style={{ color: 'var(--danger)' }}
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      )}
                      {allowDelete && s.isActive === false && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onReactivate(s)}
                          style={{ fontSize: 11, padding: '2px 8px' }}
                        >
                          {t('Restore', 'ပြန်ဖွင့်ရန်')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
