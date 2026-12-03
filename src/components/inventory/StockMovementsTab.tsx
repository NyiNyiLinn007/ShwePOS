'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatDateTime, formatQuantity, roundQuantity } from '@/lib/utils';
import { STOCK_MOVEMENT_TYPES } from '@/lib/constants';
import { StockMovementIcon, FileSpreadsheet, X } from '@/components/ui/Icons';
import { InventoryPagination } from '@/components/inventory/StockLevelsTab';

export interface MovementProduct {
  id: string;
  name: string;
  nameMm: string | null;
  sku: string;
  unit: string;
}

export interface MovementUser {
  id: string;
  name: string;
}

export interface StockMovementData {
  id: string;
  productId: string;
  userId: string;
  quantity: number;
  type: string;
  reason: string | null;
  previousStock: number;
  newStock: number;
  createdAt: string | Date;
  product?: MovementProduct;
  user?: MovementUser;
}

const stockMovementTranslationKeys: Record<string, string> = {
  IN: 'stockIn',
  OUT: 'stockOut',
  ADJUSTMENT: 'adjustment',
  RETURN: 'returnStock',
};

interface StockMovementsTabProps {
  movementTypeFilter: string;
  movementDateFrom: string;
  movementDateTo: string;
  loadingMovements: boolean;
  serverTotalMovements: number | null;
  filteredCount: number;
  paginatedMovements: StockMovementData[];
  safePage: number;
  totalPages: number;
  onTypeFilterChange: (value: string) => void;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onClearFilters: () => void;
  onPageChange: (page: number) => void;
}

export function StockMovementsTab({
  movementTypeFilter,
  movementDateFrom,
  movementDateTo,
  loadingMovements,
  serverTotalMovements,
  filteredCount,
  paginatedMovements,
  safePage,
  totalPages,
  onTypeFilterChange,
  onDateFromChange,
  onDateToChange,
  onClearFilters,
  onPageChange,
}: StockMovementsTabProps) {
  const { language, t } = useI18n();

  function getMovementTypeBadge(type: string): { label: string; className: string } {
    const found = STOCK_MOVEMENT_TYPES.find((movement) => movement.value === type);
    if (found) {
      let className = 'badge-primary';
      if (type === 'IN' || type === 'RETURN') className = 'badge-success';
      if (type === 'OUT') className = 'badge-danger';
      if (type === 'ADJUSTMENT') className = 'badge-warning';
      return { label: t(stockMovementTranslationKeys[type] ?? type), className };
    }
    return { label: type, className: 'badge-neutral' };
  }

  return (
    <>
      <div
        className="flex gap-md"
        style={{ marginBottom: 'var(--space-lg)', flexWrap: 'wrap', alignItems: 'flex-end' }}
      >
        <div style={{ minWidth: 180 }}>
          <select
            className="input"
            value={movementTypeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
          >
            <option value="">{t('All Types', 'အမျိုးအစားအားလုံး')}</option>
            {STOCK_MOVEMENT_TYPES.map((movement) => (
              <option key={movement.value} value={movement.value}>
                {t(stockMovementTranslationKeys[movement.value] ?? movement.value)}
              </option>
            ))}
          </select>
        </div>
        <div className="input-group" style={{ flex: '0 0 auto', margin: 0 }}>
          <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
            {t('From', 'မှ')}
          </label>
          <input
            type="date"
            className="input"
            value={movementDateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            style={{ width: 160 }}
          />
        </div>
        <div className="input-group" style={{ flex: '0 0 auto', margin: 0 }}>
          <label className="input-label" style={{ fontSize: 'var(--text-xs)' }}>
            {t('To', 'ထိ')}
          </label>
          <input
            type="date"
            className="input"
            value={movementDateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            style={{ width: 160 }}
          />
        </div>
        {(movementTypeFilter || movementDateFrom || movementDateTo) && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={onClearFilters}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <X size={13} strokeWidth={1.75} />
            {t('Clear', 'ရှင်းလင်းရန်')}
          </button>
        )}
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          {loadingMovements
            ? t('Loading...', 'ရှာနေသည်...')
            : serverTotalMovements !== null && serverTotalMovements > filteredCount
              ? `${filteredCount} / ${serverTotalMovements} ${t('movement', 'အဝင်အထွက်')}${language !== 'mm' ? 's' : ''}`
              : `${filteredCount} ${t('movement', 'အဝင်အထွက်')}${language !== 'mm' && filteredCount !== 1 ? 's' : ''}`}
        </div>
      </div>

      {filteredCount === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <FileSpreadsheet size={28} strokeWidth={1.5} />
          </div>
          <div className="empty-state-title">
            {t('No stock movements found', 'ကုန်ပစ္စည်းအဝင်အထွက်မတွေ့ပါ')}
          </div>
          <div className="empty-state-text">
            {t(
              'Stock movements will appear here when stock is adjusted',
              'ကုန်လက်ကျန်ချိန်ညှိသည့်အခါ ဤနေရာတွင် ပေါ်လာပါမည်'
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Date', 'ရက်စွဲ')}</th>
                  <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
                  <th>{t('Type', 'အမျိုးအစား')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Quantity', 'အရေအတွက်')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Previous', 'ယခင်')}</th>
                  <th style={{ textAlign: 'right' }}>{t('New Stock', 'အသစ်ကုန်လက်ကျန်')}</th>
                  <th>{t('Reason', 'အကြောင်းပြချက်')}</th>
                  <th>{t('User', 'အသုံးပြုသူ')}</th>
                </tr>
              </thead>
              <tbody>
                {paginatedMovements.map((movement) => {
                  const typeBadge = getMovementTypeBadge(movement.type);
                  const isIncrease = movement.type === 'IN' || movement.type === 'RETURN';
                  const adjustmentDelta = roundQuantity(
                    Number(movement.newStock) - Number(movement.previousStock)
                  );
                  const unit = movement.product?.unit;

                  return (
                    <tr key={movement.id}>
                      <td style={{ fontSize: 'var(--text-sm)' }}>
                        {formatDateTime(movement.createdAt)}
                      </td>
                      <td>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                            {movement.product?.name || '—'}
                          </div>
                          {movement.product?.sku && (
                            <div
                              style={{
                                fontSize: 'var(--text-xs)',
                                color: 'var(--text-muted)',
                                fontFamily: 'var(--font-mono)',
                              }}
                            >
                              {movement.product.sku}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${typeBadge.className}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <StockMovementIcon type={movement.type} size={13} />
                          {typeBadge.label}
                        </span>
                      </td>
                      <td
                        style={{
                          textAlign: 'right',
                          fontWeight: 700,
                          fontFamily: 'var(--font-mono)',
                          color:
                            movement.type === 'ADJUSTMENT'
                              ? adjustmentDelta < 0
                                ? 'var(--danger)'
                                : adjustmentDelta > 0
                                  ? 'var(--success)'
                                  : 'var(--warning)'
                              : isIncrease
                                ? 'var(--success)'
                                : 'var(--danger)',
                        }}
                      >
                        {movement.type === 'ADJUSTMENT'
                          ? `${adjustmentDelta > 0 ? '+' : ''}${formatQuantity(adjustmentDelta, unit)} (→ ${formatQuantity(movement.newStock, unit)})`
                          : isIncrease
                            ? `+${formatQuantity(movement.quantity, unit)}`
                            : `-${formatQuantity(movement.quantity, unit)}`}
                      </td>
                      <td
                        style={{
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 'var(--text-sm)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {movement.previousStock}
                      </td>
                      <td
                        style={{
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 'var(--text-sm)',
                          fontWeight: 600,
                        }}
                      >
                        {movement.newStock}
                      </td>
                      <td
                        style={{
                          fontSize: 'var(--text-sm)',
                          maxWidth: 200,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {movement.reason || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>
                      <td style={{ fontSize: 'var(--text-sm)' }}>{movement.user?.name || '—'}</td>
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
