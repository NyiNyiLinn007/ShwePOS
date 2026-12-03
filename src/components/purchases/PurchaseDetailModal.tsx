'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime, formatQuantity } from '@/lib/utils';
import { getPaymentMethodLabel } from '@/lib/saleHelpers';
import { X } from '@/components/ui/Icons';

export interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: string;
  status: string;
  notes: string | null;
  createdAt: string | Date;
  supplier: { id: string; name: string; phone: string | null };
  user: { id: string; name: string };
  items: Array<{
    id: string;
    quantity: number;
    unitCost: number;
    total: number;
    batchNumber: string | null;
    product: { id: string; name: string; nameMm: string | null; sku: string; unit: string };
  }>;
}

interface PurchaseDetailModalProps {
  order: PurchaseOrderRecord | null;
  canViewCost: boolean;
  onClose: () => void;
}

export function PurchaseDetailModal({
  order,
  canViewCost,
  onClose,
}: PurchaseDetailModalProps) {
  const { t } = useI18n();
  if (!order) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <h2 className="modal-title">{order.poNumber}</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 'var(--text-sm)' }}>
            <div><strong>{t('Supplier', 'ပေးသွင်းသူ')}:</strong> {order.supplier.name}</div>
            <div><strong>{t('Received By', 'လက်ခံသူ')}:</strong> {order.user.name}</div>
            <div><strong>{t('Date', 'ရက်စွဲ')}:</strong> {formatDateTime(order.createdAt)}</div>
            <div><strong>{t('Payment', 'ငွေပေးချေမှု')}:</strong> {getPaymentMethodLabel(order.paymentMethod, t)}</div>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Qty', 'အရေအတွက်')}</th>
                  {canViewCost && (
                    <>
                      <th style={{ textAlign: 'right' }}>{t('Unit Cost', 'အရင်းဈေး')}</th>
                      <th style={{ textAlign: 'right' }}>{t('Total', 'စုစုပေါင်း')}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.product.name}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {item.product.sku} {item.batchNumber ? `· Batch: ${item.batchNumber}` : ''}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      {formatQuantity(item.quantity, item.product.unit)} {item.product.unit}
                    </td>
                    {canViewCost && (
                      <>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                          {formatCurrency(item.unitCost)}
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                          {formatCurrency(item.total)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {order.notes && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              <strong>{t('notes')}:</strong> {order.notes}
            </div>
          )}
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
