'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatQuantity, getExpiryInfo } from '@/lib/utils';
import { Package, SlidersHorizontal, AlertTriangle, Clock } from '@/components/ui/Icons';

export interface ProductCategory {
  id: string;
  name: string;
  nameMm: string | null;
}

export interface InventoryProduct {
  id: string;
  name: string;
  nameMm: string | null;
  sku: string;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: string;
  batchNumber?: string | null;
  expiryDate?: string | Date | null;
  imageUrl: string | null;
  isActive: boolean;
  category: ProductCategory;
}

interface InventoryPaginationProps {
  safePage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

function getPageNumbers(safePage: number, totalPages: number): (number | '...')[] {
  const pages: (number | '...')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }
  return pages;
}

export function InventoryPagination({
  safePage,
  totalPages,
  onPageChange,
}: InventoryPaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div className="pagination">
      <button
        className="pagination-btn"
        disabled={safePage <= 1}
        onClick={() => onPageChange(safePage - 1)}
      >
        ‹
      </button>
      {getPageNumbers(safePage, totalPages).map((p, i) =>
        p === '...' ? (
          <span
            key={`dots-${i}`}
            style={{
              padding: '0 4px',
              color: 'var(--text-muted)',
              fontSize: 'var(--text-sm)',
            }}
          >
            …
          </span>
        ) : (
          <button
            key={p}
            className={`pagination-btn ${safePage === p ? 'active' : ''}`}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        )
      )}
      <button
        className="pagination-btn"
        disabled={safePage >= totalPages}
        onClick={() => onPageChange(safePage + 1)}
      >
        ›
      </button>
    </div>
  );
}

interface StockLevelsTabProps {
  stockFilter: 'all' | 'low' | 'out';
  filteredCount: number;
  paginatedProducts: InventoryProduct[];
  safePage: number;
  totalPages: number;
  canEdit: boolean;
  onStockFilterChange: (value: 'all' | 'low' | 'out') => void;
  onPageChange: (page: number) => void;
  onAdjustProduct: (product: InventoryProduct) => void;
}

export function StockLevelsTab({
  stockFilter,
  filteredCount,
  paginatedProducts,
  safePage,
  totalPages,
  canEdit,
  onStockFilterChange,
  onPageChange,
  onAdjustProduct,
}: StockLevelsTabProps) {
  const { language, t } = useI18n();

  function getStockStatus(product: InventoryProduct): { label: string; className: string } {
    if (product.stockQuantity <= 0) {
      return { label: t('outOfStock'), className: 'badge-danger' };
    }
    if (product.stockQuantity <= product.lowStockThreshold) {
      return { label: t('lowStock'), className: 'badge-warning' };
    }
    return { label: t('inStock'), className: 'badge-success' };
  }

  return (
    <>
      <div
        className="flex gap-md"
        style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap', alignItems: 'center' }}
      >
        <div style={{ minWidth: 200 }}>
          <select
            className="input"
            value={stockFilter}
            onChange={(e) => onStockFilterChange(e.target.value as 'all' | 'low' | 'out')}
          >
            <option value="all">{t('All Products', 'ကုန်ပစ္စည်းအားလုံး')}</option>
            <option value="low">{t('Low Stock Only', 'လက်ကျန်နည်းသောပစ္စည်းများသာ')}</option>
            <option value="out">{t('Out of Stock Only', 'ကုန်ပစ္စည်းကုန်သည်များသာ')}</option>
          </select>
        </div>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          {filteredCount} {t('product', 'ခု')}
          {language !== 'mm' && filteredCount !== 1 ? 's' : ''}
        </div>
      </div>

      {filteredCount === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Package size={28} strokeWidth={1.5} />
          </div>
          <div className="empty-state-title">{t('No products found', 'ကုန်ပစ္စည်းမတွေ့ပါ')}</div>
          <div className="empty-state-text">
            {stockFilter !== 'all'
              ? t('No products match the selected filter', 'ရွေးချယ်ထားသောစစ်ထုတ်မှုနှင့် ကိုက်ညီသောကုန်ပစ္စည်းမရှိပါ')
              : t('Add products to track their inventory', 'ကုန်ပစ္စည်းစာရင်းချိန်ထိန်ရန် ကုန်ပစ္စည်းများထည့်ပါ')}
          </div>
        </div>
      ) : (
        <>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
                  <th>{t('SKU', 'SKU')}</th>
                  <th>{t('Category', 'အမျိုးအစား')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Current Stock', 'လက်ရှိကုန်လက်ကျန်')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Low Threshold', 'ကုန်နည်းအဆင့်')}</th>
                  <th>{t('Unit', 'ယူနစ်')}</th>
                  <th>{t('Status', 'အခြေအနေ')}</th>
                  <th style={{ width: 120 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProducts.map((product) => {
                  const status = getStockStatus(product);
                  const expiryInfo = getExpiryInfo(product.expiryDate);

                  return (
                    <tr key={product.id}>
                      <td>
                        <div>
                          <div style={{ fontWeight: 600, marginBottom: 2 }}>{product.name}</div>
                          {product.nameMm && (
                            <div
                              className="mm-text"
                              style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}
                            >
                              {product.nameMm}
                            </div>
                          )}
                          <div className="flex gap-xs" style={{ marginTop: 2, flexWrap: 'wrap' }}>
                            {product.batchNumber && (
                              <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
                                Batch: {product.batchNumber}
                              </span>
                            )}
                            {expiryInfo && expiryInfo.status === 'expired' && (
                              <span
                                className="badge badge-danger"
                                style={{
                                  fontSize: '10px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <AlertTriangle size={10} strokeWidth={2} />
                                {t('Expired', 'သက်တမ်းကုန်')} ({formatDate(expiryInfo.date)})
                              </span>
                            )}
                            {expiryInfo && expiryInfo.status === 'expiring_soon' && (
                              <span
                                className="badge badge-warning"
                                style={{
                                  fontSize: '10px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <Clock size={10} strokeWidth={2} />
                                {t('Exp', 'သက်တမ်း')}: {formatDate(expiryInfo.date)} ({expiryInfo.diffDays}d)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <code
                          style={{
                            fontSize: 'var(--text-xs)',
                            fontFamily: 'var(--font-mono)',
                            background: 'var(--bg-tertiary)',
                            padding: '2px 6px',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          {product.sku}
                        </code>
                      </td>
                      <td>
                        <span className="badge badge-primary">{product.category?.name || '—'}</span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 'var(--text-base)',
                            fontFamily: 'var(--font-mono)',
                            color:
                              product.stockQuantity <= 0
                                ? 'var(--danger)'
                                : product.stockQuantity <= product.lowStockThreshold
                                  ? 'var(--warning)'
                                  : 'var(--success)',
                          }}
                        >
                          {formatQuantity(product.stockQuantity, product.unit)}
                        </span>
                      </td>
                      <td
                        style={{
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 'var(--text-sm)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {formatQuantity(product.lowStockThreshold, product.unit)}
                      </td>
                      <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                        {product.unit}
                      </td>
                      <td>
                        <span className={`badge ${status.className}`}>{status.label}</span>
                      </td>
                      <td>
                        {canEdit && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => onAdjustProduct(product)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            <SlidersHorizontal size={13} strokeWidth={1.75} />
                            {t('Adjust', 'ချိန်ညှိရန်')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <InventoryPagination
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </>
      )}
    </>
  );
}
