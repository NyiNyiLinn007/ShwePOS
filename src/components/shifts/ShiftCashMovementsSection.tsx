'use client';

import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { ArrowDownToLine, ArrowUpFromLine } from '@/components/ui/Icons';
import type { CashMovement } from '@/components/shifts/ShiftCurrentSection';

interface ShiftCashMovementsSectionProps {
  movements?: CashMovement[];
  saving: boolean;
  movementMode: 'PAID_IN' | 'PAID_OUT' | null;
  onMovementModeChange: (mode: 'PAID_IN' | 'PAID_OUT' | null) => void;
  movementAmount: string;
  onMovementAmountChange: (value: string) => void;
  movementReason: string;
  onMovementReasonChange: (value: string) => void;
  onSubmitCashMovement: () => void;
}

export function ShiftCashMovementsSection({
  movements,
  saving,
  movementMode,
  onMovementModeChange,
  movementAmount,
  onMovementAmountChange,
  movementReason,
  onMovementReasonChange,
  onSubmitCashMovement,
}: ShiftCashMovementsSectionProps) {
  const { language, t } = useI18n();

  const getDrawerMovementLabel = (type: string): string => {
    const labels: Record<string, { en: string; mm: string }> = {
      OPENING: { en: 'Opening Cash', mm: 'အဖွင့်ငွေ' },
      CASH_SALE: { en: 'Cash Sale', mm: 'ငွေသားအရောင်း' },
      PAID_IN: { en: 'Paid In', mm: 'ငွေသွင်း' },
      PAID_OUT: { en: 'Paid Out', mm: 'ငွေထုတ်' },
      REFUND: { en: 'Refund', mm: 'ပြန်အမ်းငွေ' },
      VOID: { en: 'Void', mm: 'ပယ်ဖျက်ငွေ' },
      CLOSING: { en: 'Closing Cash', mm: 'အပိတ်ငွေ' },
    };
    return labels[type]?.[language] ?? type;
  };

  return (
    <>
      {movementMode && (
        <div className="shift-close-form" style={{ marginTop: 'var(--space-md)' }}>
          <h3
            className="heading-4"
            style={{
              marginBottom: 'var(--space-sm)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {movementMode === 'PAID_IN' ? (
              <>
                <ArrowDownToLine size={16} strokeWidth={1.75} style={{ color: 'var(--success)' }} />
                {t('Record Cash Paid-In (Add Float)', 'ငွေသေတ္တာအတွင်း ငွေထပ်ဖြည့်ရန်')}
              </>
            ) : (
              <>
                <ArrowUpFromLine size={16} strokeWidth={1.75} style={{ color: 'var(--danger)' }} />
                {t('Record Cash Paid-Out (Petty Cash)', 'ငွေသေတ္တာမှ အသေးသုံးငွေထုတ်ရန်')}
              </>
            )}
          </h3>
          <div className="input-group">
            <label className="input-label" htmlFor="movement-amount">
              {t('amount')} (K)
            </label>
            <input
              id="movement-amount"
              className="input"
              type="number"
              min="1"
              step="1"
              value={movementAmount}
              onChange={(e) => onMovementAmountChange(e.target.value)}
              placeholder="0"
              autoFocus
            />
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="movement-reason">
              {t('Reason', 'အကြောင်းပြချက်')} *
            </label>
            <input
              id="movement-reason"
              className="input"
              value={movementReason}
              onChange={(e) => onMovementReasonChange(e.target.value)}
              maxLength={500}
              placeholder={
                movementMode === 'PAID_IN'
                  ? t('e.g., Added small change notes', 'ဥပမာ - အမ်းငွေအကြွေ ထပ်ဖြည့်ခြင်း')
                  : t(
                      'e.g., Drinking water / delivery fee',
                      'ဥပမာ - သောက်ရေဖိုး / ပို့ဆောင်ခပေးချေခြင်း'
                    )
              }
            />
          </div>
          <div className="shift-form-actions">
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => {
                onMovementModeChange(null);
                onMovementAmountChange('');
                onMovementReasonChange('');
              }}
              disabled={saving}
            >
              {t('cancel')}
            </button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={onSubmitCashMovement}
              disabled={saving}
            >
              {saving ? t('Saving...', 'သိမ်းဆည်းနေသည်...') : t('confirm')}
            </button>
          </div>
        </div>
      )}

      <div className="shift-reconciliation-note">
        <span>
          {t(
            'Count the cash in the drawer before closing. Expected cash includes opening cash, cash sales, refunds, paid-in and paid-out movements.',
            'အလုပ်ချိန်မပိတ်မီ ငွေသေတ္တာအတွင်းရှိ ငွေကို ရေတွက်ပါ။ မျှော်မှန်းငွေတွင် အဖွင့်ငွေ၊ လက်ငင်းငွေအရောင်း၊ ပြန်အမ်းငွေ၊ ငွေဝင်နှင့် ငွေထုတ်များ ပါဝင်ပါသည်။'
          )}
        </span>
      </div>

      {movements && movements.length > 0 && (
        <div style={{ marginTop: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
          <h4
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 700,
              marginBottom: 'var(--space-xs)',
              color: 'var(--text-secondary)',
            }}
          >
            {t('Cash Drawer Activity', 'ငွေသေတ္တာ အဝင်/အထွက် မှတ်တမ်း')}
          </h4>
          <div className="table-container" style={{ maxHeight: 200, overflowY: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('time')}</th>
                  <th>{t('Type', 'အမျိုးအစား')}</th>
                  <th>{t('Reason', 'အကြောင်းပြချက်')}</th>
                  <th style={{ textAlign: 'right' }}>{t('amount')}</th>
                </tr>
              </thead>
              <tbody>
                {[...movements].reverse().map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontSize: 'var(--text-xs)' }}>{formatDateTime(m.createdAt)}</td>
                    <td>
                      <span
                        className={`badge ${
                          m.type === 'REFUND' || m.type === 'VOID' || m.type === 'PAID_OUT'
                            ? 'badge-danger'
                            : 'badge-success'
                        }`}
                        title={m.type}
                      >
                        {getDrawerMovementLabel(m.type)}
                      </span>
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)' }}>{m.reason || '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {m.type === 'PAID_OUT' || m.type === 'REFUND' || m.type === 'VOID'
                        ? `−${formatCurrency(Math.abs(m.amount))}`
                        : formatCurrency(m.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
