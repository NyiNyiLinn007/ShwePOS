'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { X } from '@/components/ui/Icons';
import type { StocktakeSessionDTO } from '@/types';
import type {
  StocktakeCategoryOption,
  StocktakeLiveMetrics,
} from '@/components/stocktake/StocktakeItemsTable';

interface StocktakeCreateModalProps {
  isOpen: boolean;
  categories: StocktakeCategoryOption[];
  categoryId: string;
  notes: string;
  creating: boolean;
  onCategoryChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onClose: () => void;
  onCreate: () => void;
}

export function StocktakeCreateModal({
  isOpen,
  categories,
  categoryId,
  notes,
  creating,
  onCategoryChange,
  onNotesChange,
  onClose,
  onCreate,
}: StocktakeCreateModalProps) {
  const { language, t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h2 className="modal-title">
            {t('Start Stocktake Session', 'ကုန်လက်ကျန်စစ်ဆေးမှု စတင်ရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <div className="input-group">
            <label className="input-label">
              {t('Category Scope (Optional)', 'စစ်ဆေးမည့် အမျိုးအစား (ရွေးချယ်)')}
            </label>
            <select
              className="input"
              value={categoryId}
              onChange={(e) => onCategoryChange(e.target.value)}
            >
              <option value="">{t('All Active Products', 'ကုန်ပစ္စည်းအားလုံး')}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {language === 'mm' && cat.nameMm ? `${cat.name} (${cat.nameMm})` : cat.name}
                </option>
              ))}
            </select>
          </div>
          <div className="input-group">
            <label className="input-label">{t('Notes', 'မှတ်စု')}</label>
            <textarea
              className="input"
              rows={2}
              placeholder={t('e.g. Month-end physical count', 'ဥပမာ လကုန် ကုန်လက်ကျန်စစ်ဆေးမှု')}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={creating}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-primary" onClick={onCreate} disabled={creating}>
            {creating
              ? t('Starting...', 'စတင်နေသည်...')
              : t('Start Counting', 'စတင်ရေတွက်ရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface StocktakeCancelModalProps {
  target: StocktakeSessionDTO | null;
  onClose: () => void;
  onConfirm: (id: string) => void;
}

export function StocktakeCancelModal({
  target,
  onClose,
  onConfirm,
}: StocktakeCancelModalProps) {
  const { t } = useI18n();
  if (!target) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 className="modal-title">{t('Cancel Stocktake Session', 'စစ်ဆေးမှု ပယ်ဖျက်ရန်')}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--text-sm)', margin: 0 }}>
            {t(
              `Are you sure you want to cancel stocktake ${target.sessionNumber}? No inventory quantities will be changed.`,
              `${target.sessionNumber} စစ်ဆေးမှုကို ပယ်ဖျက်ရန် သေချာပါသလား? ကုန်လက်ကျန်များ ပြောင်းလဲမည်မဟုတ်ပါ။`
            )}
          </p>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            {t('Keep Open', 'ဆက်ဖွင့်ထားမည်')}
          </button>
          <button className="btn btn-danger" onClick={() => onConfirm(target.id)}>
            {t('Cancel Stocktake', 'ပယ်ဖျက်မည်')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface StocktakeCompleteModalProps {
  isOpen: boolean;
  completing: boolean;
  canViewCost: boolean;
  liveMetrics: StocktakeLiveMetrics;
  onClose: () => void;
  onConfirm: () => void;
}

export function StocktakeCompleteModal({
  isOpen,
  completing,
  canViewCost,
  liveMetrics,
  onClose,
  onConfirm,
}: StocktakeCompleteModalProps) {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={() => !completing && onClose()}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h2 className="modal-title">
            {t('Confirm Stocktake Completion', 'ကုန်လက်ကျန်စစ်ဆေးမှု အတည်ပြုရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" disabled={completing} onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontSize: 'var(--text-sm)', margin: 0 }}>
            {t(
              "Applying this stocktake will adjust live inventory quantities by each item's counted variance and lock the session permanently.",
              'ဤစစ်ဆေးမှုကို အတည်ပြုပါက ရေတွက်ထားသော ကွာဟချက်အတိုင်း ကုန်လက်ကျန်များကို ချိန်ညှိပြီး စာရင်းကို အပြီးပိတ်သိမ်းပါမည်။'
            )}
          </p>
          <div
            style={{
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              fontSize: 'var(--text-sm)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div>
              {t('Counted Items', 'ရေတွက်ပြီးပစ္စည်း')}:{' '}
              <strong>
                {liveMetrics.counted} / {liveMetrics.total}
              </strong>
            </div>
            <div>
              {t('Items With Variance', 'ကွာဟသည့်ပစ္စည်း')}:{' '}
              <strong>{liveMetrics.varianceItems}</strong>
            </div>
            {canViewCost && (
              <div>
                {t('Net Variance Value', 'စုစုပေါင်းကွာဟတန်ဖိုး')}:{' '}
                <strong
                  style={{
                    color: liveMetrics.netVarianceVal < 0 ? 'var(--danger)' : 'var(--success)',
                  }}
                >
                  {liveMetrics.netVarianceVal > 0 ? '+' : ''}
                  {formatCurrency(liveMetrics.netVarianceVal)}
                </strong>
              </div>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" disabled={completing} onClick={onClose}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-primary" disabled={completing} onClick={onConfirm}>
            {completing
              ? t('Applying...', 'ချိန်ညှိနေသည်...')
              : t('Confirm & Apply Stock', 'အတည်ပြုပြီး Stock ချိန်ညှိမည်')}
          </button>
        </div>
      </div>
    </div>
  );
}
