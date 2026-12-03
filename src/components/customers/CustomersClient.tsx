'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { Plus, CreditCard, RefreshCw } from '@/components/ui/Icons';
import { CustomerCreditStatementModal } from '@/components/customers/CustomerCreditStatementModal';
import {
  type CustomerData,
  CustomerFormModal,
  CustomerDetailModal,
  CustomerRepayModal,
  CustomerDeleteModal,
} from '@/components/customers/CustomerModals';
import { DebtRepaymentReceiptModal } from '@/components/customers/DebtRepaymentReceiptModal';
import { useCustomersManager } from '@/components/customers/useCustomersManager';
import { useCustomerRepayment } from '@/components/customers/useCustomerRepayment';
import { CustomersTableSection } from '@/components/customers/CustomersTableSection';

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
  const { language, t } = useI18n();

  const manager = useCustomersManager({ initialCustomers, allowCreditManage });
  const repayment = useCustomerRepayment({
    onRepaymentRecorded: manager.applyRepaymentUpdate,
  });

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
              onClick={manager.handleReconcileCredit}
              disabled={manager.reconciling}
              title={t(
                'Recalculate customer credit balances from unpaid credit sales & repayments',
                'အကြွေးရောင်းဘောင်ချာနှင့် အကြွေးဆပ်မှတ်တမ်းများမှ ကြွေးကျန်များကို ပြန်လည်တိုက်ဆိုင်ရန်'
              )}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <RefreshCw size={15} strokeWidth={1.75} />
              {manager.reconciling
                ? t('Syncing...', 'တိုက်ဆိုင်နေသည်...')
                : t('Sync Credit', 'အကြွေးတိုက်ဆိုင်ရန်')}
            </button>
          )}
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={manager.openAddModal}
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
            <div className="kpi-value">{manager.customers.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t('Customers With Credit', 'အကြွေးရှိဖောက်သည်')}</div>
            <div
              className="kpi-value"
              style={{ color: manager.creditSummary.debtorsCount > 0 ? 'var(--warning)' : undefined }}
            >
              {manager.creditSummary.debtorsCount}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t('Total Credit Receivable', 'စုစုပေါင်း ရရန်အကြွေး')}</div>
            <div
              className="kpi-value"
              style={{ color: manager.creditSummary.totalCreditDue > 0 ? 'var(--danger)' : 'var(--success)' }}
            >
              {formatCurrency(manager.creditSummary.totalCreditDue)}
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
              value={manager.search}
              onChange={(e) => manager.handleSearchChange(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`btn btn-sm ${manager.creditOnly ? 'btn-primary' : 'btn-secondary'}`}
            onClick={manager.toggleCreditOnly}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <CreditCard size={14} strokeWidth={1.75} />
            {t('Credit Due Only', 'အကြွေးရှိသူများသာ')} ({manager.creditSummary.debtorsCount})
          </button>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
            {manager.filteredCustomers.length} {t('customer', 'ဖောက်သည်')}
            {language !== 'mm' && manager.filteredCustomers.length !== 1 ? 's' : ''}
          </div>
        </div>

        <CustomersTableSection
          filteredCount={manager.filteredCustomers.length}
          paginatedCustomers={manager.paginatedCustomers}
          search={manager.search}
          canEdit={canEdit}
          allowDelete={allowDelete}
          safePage={manager.safePage}
          totalPages={manager.totalPages}
          onPageChange={manager.setCurrentPage}
          onAddCustomer={manager.openAddModal}
          onSelectCustomer={manager.setSelectedCustomer}
          onEditCustomer={manager.openEditModal}
          onDeleteCustomer={manager.setDeleteTarget}
          onRepayCustomer={repayment.openRepayModal}
          onOpenStatement={manager.setStatementCustomer}
        />
      </div>

      <CustomerFormModal
        isOpen={manager.showModal}
        isEditing={!!manager.editingCustomer}
        formData={manager.formData}
        formErrors={manager.formErrors}
        saving={manager.saving}
        canManageCredit={allowCreditManage}
        onChange={manager.handleFormChange}
        onSave={manager.handleSave}
        onClose={manager.closeModal}
      />

      <CustomerDetailModal
        customer={manager.selectedCustomer}
        canEdit={canEdit}
        onClose={() => manager.setSelectedCustomer(null)}
        onEdit={manager.openEditModal}
        onRepayDebt={repayment.openRepayModal}
      />

      <CustomerRepayModal
        customer={repayment.repayTarget}
        repayAmount={repayment.repayAmount}
        repayMethod={repayment.repayMethod}
        repayReference={repayment.repayReference}
        repayNotes={repayment.repayNotes}
        repaying={repayment.repaying}
        onChangeAmount={repayment.setRepayAmount}
        onChangeMethod={repayment.setRepayMethod}
        onChangeReference={repayment.setRepayReference}
        onChangeNotes={repayment.setRepayNotes}
        onSubmit={repayment.handleRepayDebt}
        onClose={() => repayment.setRepayTarget(null)}
      />

      <CustomerDeleteModal
        customer={manager.deleteTarget}
        deleting={manager.deleting}
        onConfirm={manager.handleDelete}
        onClose={() => manager.setDeleteTarget(null)}
      />

      <DebtRepaymentReceiptModal
        data={repayment.repaymentReceipt}
        onClose={() => repayment.setRepaymentReceipt(null)}
      />

      <CustomerCreditStatementModal
        customer={manager.statementCustomer}
        onClose={() => manager.setStatementCustomer(null)}
      />
    </>
  );
}
