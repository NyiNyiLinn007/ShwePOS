'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { ClipboardCheck, Plus, Eye, Ban } from '@/components/ui/Icons';
import type { StocktakeSessionDTO } from '@/types';
import {
  getStocktakeStatusBadge,
  getStocktakeStatusLabel,
} from '@/components/stocktake/StocktakeItemsTable';

interface StocktakeSessionsTableProps {
  sessions: StocktakeSessionDTO[];
  canEdit: boolean;
  canDelete: boolean;
  canViewCost: boolean;
  loadingDetail: boolean;
  onOpenCreateModal: () => void;
  onOpenSession: (id: string) => void;
  onRequestCancel: (session: StocktakeSessionDTO) => void;
}

export function StocktakeSessionsTable({
  sessions,
  canEdit,
  canDelete,
  canViewCost,
  loadingDetail,
  onOpenCreateModal,
  onOpenSession,
  onRequestCancel,
}: StocktakeSessionsTableProps) {
  const { language, t } = useI18n();

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            {t('Stocktake / Physical Count', 'ကုန်လက်ကျန် စစ်ဆေးတိုက်ဆိုင်မှု')}
          </h1>
          <p className="page-subtitle mm-text">
            {t(
              'Verify physical shelf stock against system inventory and apply batch adjustments',
              'ဆိုင်တွင်းရှိ တကယ့်ကုန်ပစ္စည်းလက်ကျန်နှင့် စနစ်လက်ကျန်ကို တိုက်ဆိုင်စစ်ဆေးချိန်ညှိပါ'
            )}
          </p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={onOpenCreateModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('New Stocktake', 'စစ်ဆေးမှုအသစ် စတင်ရန်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        {sessions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <ClipboardCheck size={28} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">
              {t('No stocktake sessions yet', 'ကုန်လက်ကျန်စစ်ဆေးမှု မှတ်တမ်းမရှိသေးပါ')}
            </div>
            <div className="empty-state-text">
              {t(
                'Start a stocktake session to count products with barcode scanning and track shrinkage.',
                'ဘားကုဒ် Scan ဖတ်၍ ပစ္စည်းလက်ကျန်စစ်ဆေးရန် စစ်ဆေးမှုအသစ် စတင်ပါ။'
              )}
            </div>
            {canEdit && (
              <button
                className="btn btn-primary"
                onClick={onOpenCreateModal}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={16} strokeWidth={2} />
                {t('New Stocktake', 'စစ်ဆေးမှုအသစ် စတင်ရန်')}
              </button>
            )}
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Session #', 'အမှတ်စဉ်')}</th>
                  <th>{t('Scope', 'အမျိုးအစား')}</th>
                  <th>{t('Created By', 'စတင်သူ')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Items', 'ပစ္စည်းအရေအတွက်')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Variances', 'ကွာဟချက်')}</th>
                  {canViewCost && (
                    <th style={{ textAlign: 'right' }}>{t('Variance Value', 'ကွာဟတန်ဖိုး')}</th>
                  )}
                  <th>{t('Status', 'အခြေအနေ')}</th>
                  <th>{t('Date', 'ရက်စွဲ')}</th>
                  <th style={{ width: 110 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {s.sessionNumber}
                    </td>
                    <td>
                      {s.category
                        ? language === 'mm' && s.category.nameMm
                          ? s.category.nameMm
                          : s.category.name
                        : t('All Products', 'ကုန်ပစ္စည်းအားလုံး')}
                    </td>
                    <td>{s.user?.name || '—'}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      {s.totalItems}
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      {s.varianceItems}
                    </td>
                    {canViewCost && (
                      <td
                        style={{
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 600,
                          color:
                            s.totalVarianceValue < 0
                              ? 'var(--danger)'
                              : s.totalVarianceValue > 0
                                ? 'var(--success)'
                                : 'var(--text-muted)',
                        }}
                      >
                        {s.totalVarianceValue > 0 ? '+' : ''}
                        {formatCurrency(s.totalVarianceValue)}
                      </td>
                    )}
                    <td>
                      <span className={`badge ${getStocktakeStatusBadge(s.status)}`}>
                        {getStocktakeStatusLabel(s.status, t)}
                      </span>
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)' }}>{formatDateTime(s.createdAt)}</td>
                    <td>
                      <div className="table-actions">
                        <button
                          className="btn btn-ghost btn-sm"
                          disabled={loadingDetail}
                          onClick={() => onOpenSession(s.id)}
                          title={t('Open Session', 'ဖွင့်ကြည့်ရန်')}
                        >
                          <Eye size={15} strokeWidth={1.75} />
                        </button>
                        {canDelete && s.status === 'IN_PROGRESS' && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => onRequestCancel(s)}
                            title={t('Cancel', 'ပယ်ဖျက်ရန်')}
                            style={{ color: 'var(--danger)' }}
                          >
                            <Ban size={15} strokeWidth={1.75} />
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
      </div>
    </>
  );
}
