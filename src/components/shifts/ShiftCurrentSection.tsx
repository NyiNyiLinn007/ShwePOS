'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { ArrowDownToLine, ArrowUpFromLine, Banknote, Printer } from '@/components/ui/Icons';
import { ShiftCashMovementsSection } from '@/components/shifts/ShiftCashMovementsSection';

export interface ShiftSummary {
  cashSales: number;
  refunds: number;
  paidIn: number;
  paidOut: number;
  expectedCash: number;
  movementCount: number;
}

export interface CashMovement {
  id: string;
  type: string;
  amount: number;
  reason: string | null;
  createdAt: string;
}

export interface Shift {
  id: string;
  userId: string;
  user: { id: string; name: string; email: string };
  openingCash: number;
  closingCash: number | null;
  expectedCash: number;
  actualCash: number | null;
  variance: number | null;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt: string | null;
  notes: string | null;
  summary: ShiftSummary;
  movements?: CashMovement[];
}

interface ShiftCurrentSectionProps {
  current: Shift | null;
  canEditShifts: boolean;
  canCloseCurrent: boolean;
  saving: boolean;
  openingCash: string;
  onOpeningCashChange: (value: string) => void;
  openingNotes: string;
  onOpeningNotesChange: (value: string) => void;
  onOpenShift: () => void;
  actualCash: string;
  onActualCashChange: (value: string) => void;
  closingNotes: string;
  onClosingNotesChange: (value: string) => void;
  variancePreview: number | null;
  showCloseForm: boolean;
  onShowCloseFormChange: (open: boolean) => void;
  onCloseShift: () => void;
  movementMode: 'PAID_IN' | 'PAID_OUT' | null;
  onMovementModeChange: (mode: 'PAID_IN' | 'PAID_OUT' | null) => void;
  movementAmount: string;
  onMovementAmountChange: (value: string) => void;
  movementReason: string;
  onMovementReasonChange: (value: string) => void;
  onSubmitCashMovement: () => void;
  onOpenReport: (shift: Shift) => void;
}

export function ShiftCurrentSection({
  current,
  canEditShifts,
  canCloseCurrent,
  saving,
  openingCash,
  onOpeningCashChange,
  openingNotes,
  onOpeningNotesChange,
  onOpenShift,
  actualCash,
  onActualCashChange,
  closingNotes,
  onClosingNotesChange,
  variancePreview,
  showCloseForm,
  onShowCloseFormChange,
  onCloseShift,
  movementMode,
  onMovementModeChange,
  movementAmount,
  onMovementAmountChange,
  movementReason,
  onMovementReasonChange,
  onSubmitCashMovement,
  onOpenReport,
}: ShiftCurrentSectionProps) {
  const { t } = useI18n();

  if (!current) {
    return (
      <section className="glass-card shift-open-card" aria-labelledby="open-shift-title">
        <div className="shift-open-icon" aria-hidden="true">
          <Banknote size={22} strokeWidth={1.75} />
        </div>
        <div>
          <h2 id="open-shift-title" className="heading-4">
            {t('openYourShift')}
          </h2>
          <p className="shift-muted">
            {t(
              'A shift connects cash sales to your drawer and lets you reconcile the cash at closing.',
              'အလုပ်ချိန်ဖွင့်ထားခြင်းဖြင့် လက်ငင်းငွေအရောင်းများကို သင့်ငွေသေတ္တာနှင့် ချိတ်ဆက်ပြီး အပိတ်တွင် ငွေစာရင်းကိုက်ညှိနိုင်ပါသည်။'
            )}
          </p>
        </div>
        <div className="shift-open-form">
          <div className="input-group">
            <label className="input-label" htmlFor="opening-cash">
              {t('Opening cash', 'အဖွင့်ငွေ')}
            </label>
            <input
              id="opening-cash"
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={openingCash}
              onChange={(event) => onOpeningCashChange(event.target.value)}
            />
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="opening-notes">
              {t('Note (optional)', 'မှတ်ချက် (ရွေးချယ်ရန်)')}
            </label>
            <input
              id="opening-notes"
              className="input"
              value={openingNotes}
              onChange={(event) => onOpeningNotesChange(event.target.value)}
              maxLength={500}
              placeholder={t(
                'Morning float, drawer number…',
                'မနက်ခင်းအဖွင့်ငွေ၊ ငွေသေတ္တာနံပါတ်…'
              )}
            />
          </div>
          <button
            className="btn btn-primary btn-lg"
            type="button"
            onClick={onOpenShift}
            disabled={saving || !canEditShifts}
          >
            {saving ? t('openingShift') : t('openShift')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="glass-card shift-current-card" aria-labelledby="current-shift-title">
      <div className="shift-card-header">
        <div>
          <span className="badge badge-success">{t('openStatus')}</span>
          <h2 id="current-shift-title" className="heading-4">
            {t('currentCashDrawer')}
          </h2>
          <p className="shift-muted">
            {t('opened')}: {formatDateTime(current.openedAt)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenReport(current)}
          >
            <Printer size={14} strokeWidth={1.75} /> {t('Print X-Report', 'ကြားဖြတ်စာရင်းပရင့်')}
          </button>
          {canCloseCurrent && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onShowCloseFormChange(false);
                  onMovementModeChange(movementMode === 'PAID_IN' ? null : 'PAID_IN');
                }}
              >
                <ArrowDownToLine size={14} strokeWidth={1.75} /> {t('Paid In', 'ငွေသွင်း')}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onShowCloseFormChange(false);
                  onMovementModeChange(movementMode === 'PAID_OUT' ? null : 'PAID_OUT');
                }}
              >
                <ArrowUpFromLine size={14} strokeWidth={1.75} /> {t('Paid Out', 'ငွေထုတ်')}
              </button>
            </>
          )}
          <Link className="btn btn-primary btn-sm" href="/pos">
            {t('continueSelling')}
          </Link>
        </div>
      </div>

      <div className="shift-stat-grid">
        <div className="shift-stat">
          <span>{t('openingCash')}</span>
          <strong>{formatCurrency(current.openingCash)}</strong>
        </div>
        <div className="shift-stat">
          <span>{t('cashSales')}</span>
          <strong>{formatCurrency(current.summary.cashSales)}</strong>
        </div>
        <div className="shift-stat">
          <span>{t('Paid In / Out', 'ငွေသွင်း / ငွေထုတ်')}</span>
          <strong>
            +{formatCurrency(current.summary.paidIn)} / −{formatCurrency(current.summary.paidOut)}
          </strong>
        </div>
        <div className="shift-stat">
          <span>{t('Refunds', 'ပြန်အမ်းငွေ')}</span>
          <strong className="text-danger">−{formatCurrency(current.summary.refunds)}</strong>
        </div>
        <div className="shift-stat">
          <span>{t('expectedCash')}</span>
          <strong>{formatCurrency(current.expectedCash)}</strong>
        </div>
        <div className="shift-stat">
          <span>{t('transactions')}</span>
          <strong>{current.summary.movementCount}</strong>
        </div>
      </div>

      <ShiftCashMovementsSection
        movements={current.movements}
        saving={saving}
        movementMode={movementMode}
        onMovementModeChange={onMovementModeChange}
        movementAmount={movementAmount}
        onMovementAmountChange={onMovementAmountChange}
        movementReason={movementReason}
        onMovementReasonChange={onMovementReasonChange}
        onSubmitCashMovement={onSubmitCashMovement}
      />

      {showCloseForm ? (
        <div className="shift-close-form">
          <div className="input-group">
            <label className="input-label" htmlFor="actual-cash">
              {t('Actual cash counted', 'ရေတွက်ထားသော အမှန်တကယ်ငွေ')}
            </label>
            <input
              id="actual-cash"
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={actualCash}
              onChange={(event) => onActualCashChange(event.target.value)}
              autoFocus
            />
            {variancePreview !== null && (
              <span
                className={`shift-variance ${
                  variancePreview === 0
                    ? 'is-even'
                    : variancePreview > 0
                      ? 'is-over'
                      : 'is-short'
                }`}
              >
                {variancePreview === 0
                  ? t('balanced')
                  : `${variancePreview > 0 ? '+' : ''}${formatCurrency(variancePreview)} ${
                      variancePreview > 0 ? t('over') : t('short')
                    }`}
              </span>
            )}
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="closing-notes">
              {t('Closing note (optional)', 'အပိတ်မှတ်ချက် (ရွေးချယ်ရန်)')}
            </label>
            <textarea
              id="closing-notes"
              className="input shift-notes"
              value={closingNotes}
              onChange={(event) => onClosingNotesChange(event.target.value)}
              maxLength={500}
              placeholder={t(
                'Explain any difference…',
                'ငွေကွာဟမှုရှိပါက အကြောင်းပြချက်ရေးပါ…'
              )}
            />
          </div>
          <div className="shift-form-actions">
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => onShowCloseFormChange(false)}
              disabled={saving}
            >
              {t('cancel')}
            </button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={onCloseShift}
              disabled={saving}
            >
              {saving ? t('closingShift') : t('confirmCloseShift')}
            </button>
          </div>
        </div>
      ) : (
        <div className="shift-card-footer">
          <span className="shift-muted">
            {canCloseCurrent
              ? t(
                  'When your selling session ends, count the drawer and close this shift.',
                  'အရောင်းပြီးပါက ငွေသေတ္တာရှိ ငွေကို ရေတွက်ပြီး ဤအလုပ်ချိန်ကို ပိတ်ပါ။'
                )
              : t(
                  'This shift belongs to another cashier.',
                  'ဤအလုပ်ချိန်သည် အခြားငွေကိုင်၏ အလုပ်ချိန်ဖြစ်ပါသည်။'
                )}
          </span>
          {canCloseCurrent && (
            <button
              className="btn btn-danger"
              type="button"
              onClick={() => {
                onMovementModeChange(null);
                onShowCloseFormChange(true);
              }}
            >
              {t('closeShift')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
