'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
  isFractionalUnit,
  roundQuantity,
} from '@/lib/utils';
import type { StocktakeItemDTO, StocktakeSessionDTO } from '@/types';

export interface StocktakeCategoryOption {
  id: string;
  name: string;
  nameMm: string | null;
}

export interface StocktakeLiveMetrics {
  total: number;
  counted: number;
  varianceItems: number;
  netVarianceVal: number;
}

export function parseDraftCount(raw: string | undefined): { valid: boolean; value: number | null } {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '') return { valid: true, value: null };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, value: null };
  }
  return { valid: true, value: roundQuantity(parsed) };
}

export function getStocktakeStatusBadge(status: string): string {
  if (status === 'COMPLETED') return 'badge-success';
  if (status === 'CANCELLED') return 'badge-danger';
  return 'badge-warning';
}

export function getStocktakeStatusLabel(
  status: string,
  t: (en: string, mm?: string) => string
): string {
  if (status === 'COMPLETED') return t('Completed', 'ပြီးစီးပြီး');
  if (status === 'CANCELLED') return t('Cancelled', 'ပယ်ဖျက်ပြီး');
  return t('In Progress', 'စစ်ဆေးနေဆဲ');
}

function resolveItemRowMetrics(
  item: StocktakeItemDTO,
  isCompleted: boolean,
  rawDraftCount: string | undefined
) {
  const parsed = parseDraftCount(rawDraftCount);
  const hasCount = isCompleted
    ? item.countedQty !== null && item.countedQty !== undefined
    : parsed.valid && parsed.value !== null;
  const countedVal = isCompleted
    ? (item.countedQty ?? null)
    : hasCount
      ? parsed.value
      : null;
  const diff = isCompleted
    ? item.varianceQty
    : countedVal === null
      ? 0
      : roundQuantity(countedVal - item.systemQty);
  const diffVal = isCompleted
    ? Math.round(item.varianceValue)
    : countedVal === null
      ? 0
      : Math.round(diff * item.unitCost);

  return { parsed, hasCount, countedVal, diff, diffVal };
}

interface StocktakeItemsTableProps {
  items: StocktakeItemDTO[];
  sessionStatus: string;
  isEditable: boolean;
  canViewCost: boolean;
  draftCounts: Record<string, string>;
  draftNotes: Record<string, string>;
  onCountChange: (itemId: string, value: string) => void;
  onNoteChange: (itemId: string, value: string) => void;
}

export function StocktakeItemsTable({
  items,
  sessionStatus,
  isEditable,
  canViewCost,
  draftCounts,
  draftNotes,
  onCountChange,
  onNoteChange,
}: StocktakeItemsTableProps) {
  const { language, t } = useI18n();
  const isCompleted = sessionStatus === 'COMPLETED';

  return (
    <div className="table-container">
      <table className="table">
        <thead>
          <tr>
            <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
            <th>SKU / Barcode</th>
            <th style={{ textAlign: 'right' }}>{t('System Qty', 'စနစ်လက်ကျန်')}</th>
            <th style={{ textAlign: 'right', width: 130 }}>{t('Counted Qty', 'ရေတွက်ရရှိ')}</th>
            <th style={{ textAlign: 'right' }}>{t('Variance', 'ကွာဟချက်')}</th>
            {canViewCost && (
              <th style={{ textAlign: 'right' }}>{t('Variance Value', 'ကွာဟတန်ဖိုး')}</th>
            )}
            <th>{t('Notes', 'မှတ်စု')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const { parsed, hasCount, countedVal, diff, diffVal } = resolveItemRowMetrics(
              item,
              isCompleted,
              draftCounts[item.id]
            );
            const fractional = isFractionalUnit(item.product?.unit);

            return (
              <tr key={item.id}>
                <td>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                    {language === 'mm' && item.product?.nameMm
                      ? item.product.nameMm
                      : item.product?.name}
                  </div>
                  {item.product?.category && (
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      {item.product.category.name}
                    </div>
                  )}
                </td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)' }}>
                  <div>{item.product?.sku}</div>
                  {item.product?.barcode && (
                    <div style={{ color: 'var(--text-muted)' }}>{item.product.barcode}</div>
                  )}
                </td>
                <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                  {formatQuantity(item.systemQty, item.product?.unit)} {item.product?.unit}
                </td>
                <td style={{ textAlign: 'right' }}>
                  {isEditable ? (
                    <input
                      type="number"
                      min="0"
                      step={fractional ? '0.01' : '1'}
                      className={`input${!parsed.valid ? ' input-error' : ''}`}
                      style={{
                        width: 104,
                        textAlign: 'right',
                        marginLeft: 'auto',
                        fontFamily: 'var(--font-mono)',
                      }}
                      placeholder="—"
                      value={draftCounts[item.id] ?? ''}
                      onChange={(e) => onCountChange(item.id, e.target.value)}
                    />
                  ) : (
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {countedVal === null
                        ? '—'
                        : `${formatQuantity(countedVal, item.product?.unit)} ${item.product?.unit || ''}`}
                    </span>
                  )}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    color:
                      !hasCount || Math.abs(diff) < 0.0001
                        ? 'var(--text-muted)'
                        : diff < 0
                          ? 'var(--danger)'
                          : 'var(--success)',
                  }}
                >
                  {!hasCount
                    ? '—'
                    : `${diff > 0 ? '+' : ''}${formatQuantity(diff, item.product?.unit)}`}
                </td>
                {canViewCost && (
                  <td
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                      color:
                        !hasCount || diffVal === 0
                          ? 'var(--text-muted)'
                          : diffVal < 0
                            ? 'var(--danger)'
                            : 'var(--success)',
                    }}
                  >
                    {!hasCount
                      ? '—'
                      : `${diffVal > 0 ? '+' : ''}${formatCurrency(diffVal)}`}
                  </td>
                )}
                <td>
                  {isEditable ? (
                    <input
                      type="text"
                      className="input"
                      style={{ fontSize: 'var(--text-xs)', minWidth: 120 }}
                      placeholder={t('Reason...', 'မှတ်ချက်...')}
                      value={draftNotes[item.id] ?? ''}
                      onChange={(e) => onNoteChange(item.id, e.target.value)}
                    />
                  ) : (
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      {item.notes || '—'}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface StocktakePrintReportProps {
  session: StocktakeSessionDTO;
  businessName: string;
  liveMetrics: StocktakeLiveMetrics;
  canViewCost: boolean;
  draftCounts: Record<string, string>;
  draftNotes: Record<string, string>;
}

export function StocktakePrintReport({
  session,
  businessName,
  liveMetrics,
  canViewCost,
  draftCounts,
  draftNotes,
}: StocktakePrintReportProps) {
  const { language, t } = useI18n();
  const isCompleted = session.status === 'COMPLETED';

  return (
    <div style={{ display: 'none' }} aria-hidden="true">
      <div id="stocktake-print-area" style={{ fontFamily: 'Arial, sans-serif', fontSize: 12, color: '#000' }}>
        <div style={{ borderBottom: '2px solid #000', paddingBottom: 8, marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{businessName} — Stocktake Variance Report</h2>
          <div style={{ fontSize: 11, marginTop: 4 }}>
            {session.sessionNumber} · {getStocktakeStatusLabel(session.status, t)} ·{' '}
            {formatDateTime(session.createdAt)}
          </div>
          <div style={{ fontSize: 11, marginTop: 2 }}>
            {t('Counted', 'ရေတွက်ပြီး')}: {liveMetrics.counted}/{liveMetrics.total} ·{' '}
            {t('Variances', 'ကွာဟသည့်ပစ္စည်း')}: {liveMetrics.varianceItems}
            {canViewCost && (
              <>
                {' '}· {t('Net Variance', 'ကွာဟတန်ဖိုး')}: {liveMetrics.netVarianceVal > 0 ? '+' : ''}
                {formatCurrency(liveMetrics.netVarianceVal)}
              </>
            )}
          </div>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #000', background: '#f1f5f9' }}>
              <th style={{ padding: 5, textAlign: 'left' }}>{t('Product', 'ကုန်ပစ္စည်း')}</th>
              <th style={{ padding: 5, textAlign: 'left' }}>SKU</th>
              <th style={{ padding: 5, textAlign: 'right' }}>{t('System Qty', 'စနစ်လက်ကျန်')}</th>
              <th style={{ padding: 5, textAlign: 'right' }}>{t('Counted Qty', 'ရေတွက်ရရှိ')}</th>
              <th style={{ padding: 5, textAlign: 'right' }}>{t('Variance', 'ကွာဟချက်')}</th>
              {canViewCost && (
                <th style={{ padding: 5, textAlign: 'right' }}>{t('Variance Value', 'ကွာဟတန်ဖိုး')}</th>
              )}
              <th style={{ padding: 5, textAlign: 'left' }}>{t('Notes', 'မှတ်စု')}</th>
            </tr>
          </thead>
          <tbody>
            {(session.items ?? []).map((item) => {
              const { hasCount, countedVal, diff, diffVal } = resolveItemRowMetrics(
                item,
                isCompleted,
                draftCounts[item.id]
              );
              return (
                <tr key={item.id} style={{ borderBottom: '1px solid #cbd5e1' }}>
                  <td style={{ padding: 5 }}>
                    {language === 'mm' && item.product?.nameMm
                      ? item.product.nameMm
                      : item.product?.name}
                  </td>
                  <td style={{ padding: 5, fontFamily: 'monospace' }}>{item.product?.sku}</td>
                  <td style={{ padding: 5, textAlign: 'right', fontFamily: 'monospace' }}>
                    {formatQuantity(item.systemQty, item.product?.unit)} {item.product?.unit}
                  </td>
                  <td style={{ padding: 5, textAlign: 'right', fontFamily: 'monospace' }}>
                    {countedVal === null
                      ? '—'
                      : `${formatQuantity(countedVal, item.product?.unit)} ${item.product?.unit || ''}`}
                  </td>
                  <td style={{ padding: 5, textAlign: 'right', fontFamily: 'monospace' }}>
                    {!hasCount
                      ? '—'
                      : `${diff > 0 ? '+' : ''}${formatQuantity(diff, item.product?.unit)}`}
                  </td>
                  {canViewCost && (
                    <td style={{ padding: 5, textAlign: 'right', fontFamily: 'monospace' }}>
                      {!hasCount
                        ? '—'
                        : `${diffVal > 0 ? '+' : ''}${formatCurrency(diffVal)}`}
                    </td>
                  )}
                  <td style={{ padding: 5 }}>{draftNotes[item.id]?.trim() || item.notes || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
