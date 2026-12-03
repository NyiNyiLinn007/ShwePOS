'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/utils';
import {
  SaleRecord,
  buildReceiptDataFromSale,
  getPaymentMethodLabel,
  getSaleStatusBadgeClass,
  getSaleStatusLabel,
} from '@/lib/saleHelpers';
import {
  PaymentMethodIcon,
  Package,
  RotateCcw,
  Ban,
  Calendar,
  User,
  UserCog,
  FileSpreadsheet,
  FileText,
  Printer,
} from '@/components/ui/Icons';
import Receipt from '@/components/pos/Receipt';
import { SaleA4InvoiceModal } from '@/components/sales/SaleA4InvoiceModal';
import { SaleRefundModal, SaleRefundAction } from '@/components/sales/SaleRefundModal';
import { SaleDetailItemsTable } from '@/components/sales/SaleDetailItemsTable';
import { SaleDetailPaymentSummary } from '@/components/sales/SaleDetailPaymentSummary';

export function SaleDetailClient({
  sale: initialSale,
  userRole = 'CASHIER',
  canManageRefund: canManageRefundProp,
}: {
  sale: SaleRecord;
  userRole?: string;
  canManageRefund?: boolean;
}) {
  const { language, t } = useI18n();
  const [sale, setSale] = useState<SaleRecord>(initialSale);

  const [modalOpen, setModalOpen] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [showA4Invoice, setShowA4Invoice] = useState(false);
  const [actionType, setActionType] = useState<SaleRefundAction>('REFUNDED');

  const canManageRefund =
    canManageRefundProp ?? (userRole === 'ADMIN' || userRole === 'MANAGER');

  function openActionModal(type: SaleRefundAction) {
    setActionType(type);
    setModalOpen(true);
  }

  return (
    <div className="page-body">
      {/* Action Buttons (Print Receipt + Manager/Admin Refund/Void) */}
      <div
        className="flex gap-sm no-print"
        style={{ justifyContent: 'flex-end', marginBottom: 'var(--space-md)', flexWrap: 'wrap' }}
      >
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setShowReceipt(true)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Printer size={14} strokeWidth={1.75} />
          {t('Print Receipt', 'ဘောင်ချာ ပရင့်ထုတ်ရန်')}
        </button>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setShowA4Invoice(true)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <FileText size={14} strokeWidth={1.75} />
          {t('A4 Invoice / DO', 'A4 ဘောင်ချာ / ကုန်ပို့လွှာ')}
        </button>
        {canManageRefund &&
          (sale.status === 'COMPLETED' || sale.status === 'PARTIALLY_REFUNDED') && (
            <>
              <button
                className="btn btn-warning btn-sm"
                onClick={() => openActionModal('PARTIALLY_REFUNDED')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Package size={14} strokeWidth={1.75} />
                {t('Partial Refund', 'ပစ္စည်းအချို့ ပြန်အမ်းရန်')}
              </button>
              <button
                className="btn btn-warning btn-sm"
                onClick={() => openActionModal('REFUNDED')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <RotateCcw size={14} strokeWidth={1.75} />
                {t('Full Refund', 'ဘောင်ချာအပြည့် ပြန်အမ်းရန်')}
              </button>
              {sale.status === 'COMPLETED' && (
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => openActionModal('VOIDED')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Ban size={14} strokeWidth={1.75} />
                  {t('Void Sale', 'အရောင်းပယ်ဖျက်ရန်')}
                </button>
              )}
            </>
          )}
      </div>

      {/* Info Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 'var(--space-md)',
          marginBottom: 'var(--space-xl)',
        }}
      >
        <InfoCard
          label={t('Date & Time', 'ရက်စွဲနှင့်အချိန်')}
          value={formatDateTime(sale.createdAt)}
          icon={<Calendar size={14} strokeWidth={1.75} />}
        />
        <InfoCard
          label={t('customer')}
          value={sale.customer?.name || t('walkIn')}
          sub={sale.customer?.phone || undefined}
          icon={<User size={14} strokeWidth={1.75} />}
        />
        <InfoCard
          label={t('cashier')}
          value={sale.user?.name || '—'}
          icon={<UserCog size={14} strokeWidth={1.75} />}
        />
        <InfoCard
          label={t('Status', 'အခြေအနေ')}
          badge={
            <span className={`badge ${getSaleStatusBadgeClass(sale.status)}`}>
              {getSaleStatusLabel(sale.status, t)}
            </span>
          }
          icon={<FileSpreadsheet size={14} strokeWidth={1.75} />}
        />
        <InfoCard
          label={t('payment')}
          value={getPaymentMethodLabel(sale.paymentMethod, t)}
          icon={<PaymentMethodIcon method={sale.paymentMethod} size={14} />}
        />
      </div>

      {/* Items Table */}
      <SaleDetailItemsTable sale={sale} />

      {/* Payment Summary */}
      <SaleDetailPaymentSummary sale={sale} />

      {/* Notes */}
      {sale.notes && (
        <div
          style={{
            padding: 'var(--space-md) var(--space-lg)',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
            fontSize: 'var(--text-sm)',
            color: 'var(--text-secondary)',
            whiteSpace: 'pre-wrap',
          }}
        >
          <strong style={{ color: 'var(--text-primary)' }}>{t('notes')}:</strong>
          <div style={{ marginTop: 'var(--space-xs)' }}>{sale.notes}</div>
        </div>
      )}

      <SaleRefundModal
        sale={modalOpen ? sale : null}
        actionType={actionType}
        onClose={() => setModalOpen(false)}
        onSuccess={(updatedSale) => {
          setSale(updatedSale);
          setModalOpen(false);
        }}
      />

      {showReceipt && (
        <Receipt
          data={buildReceiptDataFromSale(sale, language)}
          onNewSale={() => setShowReceipt(false)}
          closeLabel={t('Close', 'ပိတ်ရန်')}
        />
      )}

      <SaleA4InvoiceModal
        sale={showA4Invoice ? sale : null}
        onClose={() => setShowA4Invoice(false)}
      />
    </div>
  );
}

/* ---------- Sub-Component ---------- */

function InfoCard({
  label,
  value,
  sub,
  icon,
  badge,
}: {
  label: string;
  value?: string;
  sub?: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div
      style={{
        padding: 'var(--space-md) var(--space-lg)',
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-color)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-xs)',
          fontSize: 'var(--text-xs)',
          color: 'var(--text-muted)',
          marginBottom: 'var(--space-xs)',
        }}
      >
        <span>{icon}</span>
        {label}
      </div>
      {badge || (
        <>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{value}</div>
          {sub && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{sub}</div>
          )}
        </>
      )}
    </div>
  );
}
