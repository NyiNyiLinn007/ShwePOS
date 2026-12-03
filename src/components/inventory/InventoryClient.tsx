'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { parseMyanmarDateBoundary } from '@/lib/utils';
import { Boxes, FileSpreadsheet } from '@/components/ui/Icons';
import {
  StockLevelsTab,
  type InventoryProduct,
} from '@/components/inventory/StockLevelsTab';
import {
  StockMovementsTab,
  type StockMovementData,
} from '@/components/inventory/StockMovementsTab';
import { StockAdjustmentModal } from '@/components/inventory/StockAdjustmentModal';

const ITEMS_PER_PAGE = 15;

interface InventoryClientProps {
  initialProducts: InventoryProduct[];
  initialMovements: StockMovementData[];
  canEdit?: boolean;
}

export function InventoryClient({
  initialProducts,
  initialMovements,
  canEdit = true,
}: InventoryClientProps) {
  const router = useRouter();
  const { addToast } = useToast();
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  const [products, setProducts] = useState<InventoryProduct[]>(initialProducts);
  const [baseMovements, setBaseMovements] = useState<StockMovementData[]>(initialMovements);
  const [movements, setMovements] = useState<StockMovementData[]>(initialMovements);
  const [serverTotalMovements, setServerTotalMovements] = useState<number | null>(null);
  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);
  useEffect(() => {
    setBaseMovements(initialMovements);
  }, [initialMovements]);

  const [activeTab, setActiveTab] = useState<'levels' | 'movements'>('levels');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [movementDateFrom, setMovementDateFrom] = useState('');
  const [movementDateTo, setMovementDateTo] = useState('');
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [adjustTarget, setAdjustTarget] = useState<InventoryProduct | null>(null);

  useEffect(() => {
    const hasFilter = Boolean(movementTypeFilter || movementDateFrom || movementDateTo);
    if (!hasFilter) {
      setMovements(baseMovements);
      setServerTotalMovements(null);
      setLoadingMovements(false);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (movementTypeFilter) params.set('type', movementTypeFilter);
    if (movementDateFrom) params.set('startDate', movementDateFrom);
    if (movementDateTo) params.set('endDate', movementDateTo);
    params.set('limit', '500');

    setLoadingMovements(true);
    fetch(`/api/inventory?${params.toString()}`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .then((data) => {
        if (Array.isArray(data?.movements)) {
          setMovements(data.movements);
          setServerTotalMovements(
            typeof data?.pagination?.total === 'number' ? data.pagination.total : null
          );
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          addToast(
            tRef.current('Failed to fetch stock movements', 'ကုန်ပစ္စည်းအဝင်အထွက် ဖတ်မရပါ'),
            'error'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingMovements(false);
        }
      });

    return () => controller.abort();
  }, [movementTypeFilter, movementDateFrom, movementDateTo, baseMovements, addToast]);

  const handleTabChange = useCallback((tab: 'levels' | 'movements') => {
    setActiveTab(tab);
    setCurrentPage(1);
  }, []);

  const filteredProducts = useMemo(() => {
    switch (stockFilter) {
      case 'low':
        return products.filter(
          (p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold
        );
      case 'out':
        return products.filter((p) => p.stockQuantity <= 0);
      default:
        return products;
    }
  }, [products, stockFilter]);

  const filteredMovements = useMemo(() => {
    let result = movements;

    if (movementTypeFilter) {
      result = result.filter((m) => m.type === movementTypeFilter);
    }
    if (movementDateFrom) {
      const from = parseMyanmarDateBoundary(movementDateFrom, false);
      if (from) result = result.filter((m) => new Date(m.createdAt) >= from);
    }
    if (movementDateTo) {
      const to = parseMyanmarDateBoundary(movementDateTo, true);
      if (to) result = result.filter((m) => new Date(m.createdAt) <= to);
    }

    return result;
  }, [movements, movementTypeFilter, movementDateFrom, movementDateTo]);

  const currentDataLength =
    activeTab === 'levels' ? filteredProducts.length : filteredMovements.length;
  const totalPages = Math.max(1, Math.ceil(currentDataLength / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * ITEMS_PER_PAGE;
  const pageEnd = safePage * ITEMS_PER_PAGE;
  const paginatedProducts = filteredProducts.slice(pageStart, pageEnd);
  const paginatedMovements = filteredMovements.slice(pageStart, pageEnd);

  const stockSummary = useMemo(() => {
    const lowStock = products.filter(
      (p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold
    ).length;
    const outOfStock = products.filter((p) => p.stockQuantity <= 0).length;
    return {
      total: products.length,
      inStock: products.length - lowStock - outOfStock,
      lowStock,
      outOfStock,
    };
  }, [products]);

  function handleStockAdjusted(productId: string, movement: StockMovementData) {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, stockQuantity: movement.newStock } : p))
    );
    setBaseMovements((prev) => [movement, ...prev]);
    setMovements((prev) => [movement, ...prev]);
    addToast(t('Stock adjusted successfully', 'ကုန်လက်ကျန်ချိန်ညှိပြီးပါပြီ'), 'success');
    useAppStore.getState().triggerLowStockRefresh();
    router.refresh();
  }

  const summaryCards: Array<{
    label: string;
    value: number;
    color?: string;
    filter: 'all' | 'low' | 'out';
  }> = [
    { label: t('Total Products', 'စုစုပေါင်းကုန်ပစ္စည်း'), value: stockSummary.total, filter: 'all' },
    {
      label: t('In Stock', 'ကုန်လက်ကျန်ရှိ'),
      value: stockSummary.inStock,
      color: 'var(--success)',
      filter: 'all',
    },
    {
      label: t('Low Stock', 'ကုန်လက်ကျန်နည်း'),
      value: stockSummary.lowStock,
      color: 'var(--warning)',
      filter: 'low',
    },
    {
      label: t('Out of Stock', 'ကုန်ပစ္စည်းကုန်'),
      value: stockSummary.outOfStock,
      color: 'var(--danger)',
      filter: 'out',
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Inventory', 'ကုန်ပစ္စည်းစာရင်း')}</h1>
          <p className="page-subtitle mm-text">{t('Stock Management', 'ကုန်လက်ကျန်စီမံခန့်ခွဲမှု')}</p>
        </div>
      </div>

      <div className="page-body">
        <div className="flex gap-md" style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}>
          {summaryCards.map((card) => (
            <div
              key={card.label}
              style={{
                flex: '1 1 150px',
                padding: 'var(--space-md)',
                background: 'var(--bg-secondary)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
              }}
              onClick={() => {
                setStockFilter(card.filter);
                handleTabChange('levels');
              }}
            >
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 2 }}>
                {card.label}
              </div>
              <div style={{ fontSize: 'var(--text-xl)', fontWeight: 700, color: card.color }}>
                {card.value}
              </div>
            </div>
          ))}
        </div>

        <div
          className="flex gap-sm"
          style={{
            marginBottom: 'var(--space-lg)',
            borderBottom: '1px solid var(--border-color)',
            paddingBottom: 0,
          }}
        >
          <button
            className="btn btn-ghost"
            style={{
              borderBottom: activeTab === 'levels' ? '2px solid var(--primary)' : '2px solid transparent',
              borderRadius: 0,
              color: activeTab === 'levels' ? 'var(--primary)' : 'var(--text-muted)',
              fontWeight: activeTab === 'levels' ? 700 : 400,
              paddingBottom: 'var(--space-sm)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
            onClick={() => handleTabChange('levels')}
          >
            <Boxes size={15} strokeWidth={1.75} />
            {t('Stock Levels', 'ကုန်လက်ကျန်အဆင့်')}
          </button>
          <button
            className="btn btn-ghost"
            style={{
              borderBottom: activeTab === 'movements' ? '2px solid var(--primary)' : '2px solid transparent',
              borderRadius: 0,
              color: activeTab === 'movements' ? 'var(--primary)' : 'var(--text-muted)',
              fontWeight: activeTab === 'movements' ? 700 : 400,
              paddingBottom: 'var(--space-sm)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
            onClick={() => handleTabChange('movements')}
          >
            <FileSpreadsheet size={15} strokeWidth={1.75} />
            {t('Stock Movements', 'ကုန်ပစ္စည်းအဝင်အထွက်')}
          </button>
        </div>

        {activeTab === 'levels' && (
          <StockLevelsTab
            stockFilter={stockFilter}
            filteredCount={filteredProducts.length}
            paginatedProducts={paginatedProducts}
            safePage={safePage}
            totalPages={totalPages}
            canEdit={canEdit}
            onStockFilterChange={(value) => {
              setStockFilter(value);
              setCurrentPage(1);
            }}
            onPageChange={setCurrentPage}
            onAdjustProduct={setAdjustTarget}
          />
        )}

        {activeTab === 'movements' && (
          <StockMovementsTab
            movementTypeFilter={movementTypeFilter}
            movementDateFrom={movementDateFrom}
            movementDateTo={movementDateTo}
            loadingMovements={loadingMovements}
            serverTotalMovements={serverTotalMovements}
            filteredCount={filteredMovements.length}
            paginatedMovements={paginatedMovements}
            safePage={safePage}
            totalPages={totalPages}
            onTypeFilterChange={(value) => {
              setMovementTypeFilter(value);
              setCurrentPage(1);
            }}
            onDateFromChange={(value) => {
              setMovementDateFrom(value);
              setCurrentPage(1);
            }}
            onDateToChange={(value) => {
              setMovementDateTo(value);
              setCurrentPage(1);
            }}
            onClearFilters={() => {
              setMovementTypeFilter('');
              setMovementDateFrom('');
              setMovementDateTo('');
              setCurrentPage(1);
            }}
            onPageChange={setCurrentPage}
          />
        )}
      </div>

      {adjustTarget && (
        <StockAdjustmentModal
          key={adjustTarget.id}
          product={adjustTarget}
          onClose={() => setAdjustTarget(null)}
          onAdjusted={handleStockAdjusted}
        />
      )}
    </>
  );
}
