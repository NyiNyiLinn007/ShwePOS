'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { parseMyanmarDateBoundary } from '@/lib/utils';
import { SaleRecord, buildReceiptDataFromSale, downloadSalesCsv } from '@/lib/saleHelpers';
import { Download } from '@/components/ui/Icons';
import type { SaleRefundAction } from '@/components/sales/SaleRefundModal';
import { SalesFilterSection } from '@/components/sales/SalesFilterSection';
import { SalesHistoryTable } from '@/components/sales/SalesHistoryTable';

const Receipt = dynamic(() => import('@/components/pos/Receipt'), { ssr: false });
const SaleRefundModal = dynamic(
  () => import('@/components/sales/SaleRefundModal').then((m) => m.SaleRefundModal),
  { ssr: false }
);
const SaleQuickViewModal = dynamic(
  () => import('@/components/sales/SaleQuickViewModal').then((m) => m.SaleQuickViewModal),
  { ssr: false }
);

const ITEMS_PER_PAGE = 15;

interface SalesClientProps {
  initialSales: SaleRecord[];
  canProcessRefund?: boolean;
  canExportData?: boolean;
}

export function SalesClient({
  initialSales,
  canProcessRefund = false,
  canExportData = false,
}: SalesClientProps) {
  const router = useRouter();
  const { addToast } = useToast();
  const { language, t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  const [baseSales, setBaseSales] = useState<SaleRecord[]>(initialSales);
  const [sales, setSales] = useState<SaleRecord[]>(initialSales);
  const [loadingRemote, setLoadingRemote] = useState(false);
  useEffect(() => {
    setBaseSales(initialSales);
  }, [initialSales]);

  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [printTargetSale, setPrintTargetSale] = useState<SaleRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<SaleRecord | null>(null);
  const [voidAction, setVoidAction] = useState<SaleRefundAction>('VOIDED');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Query server when filters are active so sales beyond the initial 500 SSR cap are never hidden
  useEffect(() => {
    const hasFilter = Boolean(dateFrom || dateTo || paymentFilter || statusFilter || debouncedSearch);
    if (!hasFilter) {
      setSales(baseSales);
      setLoadingRemote(false);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (dateFrom) params.set('startDate', dateFrom);
    if (dateTo) params.set('endDate', dateTo);
    if (paymentFilter) params.set('paymentMethod', paymentFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (debouncedSearch) params.set('search', debouncedSearch);
    params.set('limit', '500');

    setLoadingRemote(true);
    fetch(`/api/sales?${params.toString()}`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .then((data) => {
        if (Array.isArray(data?.sales)) {
          setSales(data.sales);
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          addToast(
            tRef.current('Failed to fetch filtered sales', 'အရောင်းမှတ်တမ်း စစ်ထုတ်မရပါ'),
            'error'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingRemote(false);
        }
      });

    return () => controller.abort();
  }, [dateFrom, dateTo, paymentFilter, statusFilter, debouncedSearch, baseSales, addToast]);

  const filteredSales = useMemo(() => {
    let result = sales;

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (s) =>
          s.invoiceNumber.toLowerCase().includes(q) ||
          (s.customer?.name?.toLowerCase().includes(q) ?? false) ||
          (s.customer?.phone?.toLowerCase().includes(q) ?? false) ||
          (s.paymentReference?.toLowerCase().includes(q) ?? false) ||
          (s.payments?.some((p) => p.reference?.toLowerCase().includes(q)) ?? false)
      );
    }

    if (dateFrom) {
      const from = parseMyanmarDateBoundary(dateFrom, false);
      if (from) result = result.filter((s) => new Date(s.createdAt) >= from);
    }

    if (dateTo) {
      const to = parseMyanmarDateBoundary(dateTo, true);
      if (to) result = result.filter((s) => new Date(s.createdAt) <= to);
    }

    if (paymentFilter) {
      result = result.filter((s) => s.paymentMethod === paymentFilter);
    }

    if (statusFilter) {
      result = result.filter((s) => s.status === statusFilter);
    }

    return result;
  }, [sales, searchQuery, dateFrom, dateTo, paymentFilter, statusFilter]);

  const summary = useMemo(() => {
    const completed = filteredSales.filter(
      (s) => s.status === 'COMPLETED' || s.status === 'PARTIALLY_REFUNDED'
    );
    return {
      totalCount: filteredSales.length,
      completedCount: completed.length,
      totalRevenue: completed.reduce((sum, s) => sum + s.totalAmount, 0),
    };
  }, [filteredSales]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedSales = filteredSales.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleFilterChange = useCallback(() => {
    setCurrentPage(1);
  }, []);

  function handleExportSalesCsv() {
    if (filteredSales.length === 0) {
      addToast(t('No sales to export', 'ထုတ်ယူရန် အရောင်းမှတ်တမ်း မရှိပါ'), 'warning');
      return;
    }
    downloadSalesCsv(filteredSales);
    addToast(t('Sales exported to CSV', 'အရောင်းစာရင်း CSV ထုတ်ယူပြီးပါပြီ'), 'success');
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Sales History', 'ရောင်းချမှတ်တမ်း')}</h1>
          <p className="page-subtitle mm-text">
            {t('Transaction Records', 'ငွေသွင်းငွေထုတ်မှတ်တမ်းများ')}
          </p>
        </div>
        <div className="page-actions">
          {canExportData && (
            <button
              className="btn btn-secondary"
              onClick={handleExportSalesCsv}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Download size={15} strokeWidth={1.75} />
              {t('Export CSV', 'CSV ထုတ်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        <SalesFilterSection
          summary={summary}
          totalRawSalesCount={sales.length}
          filteredCount={filteredSales.length}
          loadingRemote={loadingRemote}
          searchQuery={searchQuery}
          dateFrom={dateFrom}
          dateTo={dateTo}
          paymentFilter={paymentFilter}
          statusFilter={statusFilter}
          onSearchQueryChange={(value) => {
            setSearchQuery(value);
            handleFilterChange();
          }}
          onDateFromChange={(value) => {
            setDateFrom(value);
            handleFilterChange();
          }}
          onDateToChange={(value) => {
            setDateTo(value);
            handleFilterChange();
          }}
          onPaymentFilterChange={(value) => {
            setPaymentFilter(value);
            handleFilterChange();
          }}
          onStatusFilterChange={(value) => {
            setStatusFilter(value);
            handleFilterChange();
          }}
          onClearFilters={() => {
            setSearchQuery('');
            setDebouncedSearch('');
            setDateFrom('');
            setDateTo('');
            setPaymentFilter('');
            setStatusFilter('');
            setCurrentPage(1);
          }}
        />

        <SalesHistoryTable
          paginatedSales={paginatedSales}
          totalFilteredCount={filteredSales.length}
          hasActiveFilters={Boolean(searchQuery.trim() || dateFrom || dateTo || paymentFilter || statusFilter)}
          safePage={safePage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onSelectSale={setSelectedSale}
          onPrintSale={setPrintTargetSale}
        />
      </div>

      <SaleQuickViewModal
        sale={selectedSale}
        canProcessRefund={canProcessRefund}
        onClose={() => setSelectedSale(null)}
        onPrint={(sale) => setPrintTargetSale(sale)}
        onRequestAction={(sale, action) => {
          setVoidTarget(sale);
          setVoidAction(action);
        }}
      />

      <SaleRefundModal
        sale={voidTarget}
        actionType={voidAction}
        onClose={() => setVoidTarget(null)}
        onSuccess={(updatedSale) => {
          setBaseSales((prev) => prev.map((s) => (s.id === updatedSale.id ? updatedSale : s)));
          setSales((prev) => prev.map((s) => (s.id === updatedSale.id ? updatedSale : s)));
          setVoidTarget(null);
          setSelectedSale(null);
          router.refresh();
        }}
      />

      {printTargetSale && (
        <Receipt
          data={buildReceiptDataFromSale(printTargetSale, language)}
          onNewSale={() => setPrintTargetSale(null)}
          closeLabel={t('Close', 'ပိတ်ရန်')}
        />
      )}
    </>
  );
}
