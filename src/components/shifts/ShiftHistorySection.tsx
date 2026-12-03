'use client';

import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { Clock, Printer, X } from '@/components/ui/Icons';
import type { Shift } from '@/components/shifts/ShiftCurrentSection';

interface ShiftHistorySectionProps {
  shifts: Shift[];
  showsAllShifts: boolean;
  canOverride: boolean;
  saving: boolean;
  overrideShiftTarget: Shift | null;
  overrideActualCash: string;
  overrideNotes: string;
  onStartOverrideClose: (shift: Shift) => void;
  onCancelOverrideClose: () => void;
  onOverrideActualCashChange: (value: string) => void;
  onOverrideNotesChange: (value: string) => void;
  onSubmitOverrideClose: () => void;
  onOpenReport: (shift: Shift) => void;
}

export function ShiftHistorySection({
  shifts,
  showsAllShifts,
  canOverride,
  saving,
  overrideShiftTarget,
  overrideActualCash,
  overrideNotes,
  onStartOverrideClose,
  onCancelOverrideClose,
  onOverrideActualCashChange,
  onOverrideNotesChange,
  onSubmitOverrideClose,
  onOpenReport,
}: ShiftHistorySectionProps) {
  const { t } = useI18n();

  return (
    <>
      <section className="glass-card shift-history-card" aria-labelledby="shift-history-title">
        <div className="shift-card-header">
          <div>
            <h2 id="shift-history-title" className="heading-4">
              {t('shiftHistory')}
            </h2>
            <p className="shift-muted">
              {showsAllShifts ? t('allCashierShifts') : t('recentShifts')}
            </p>
          </div>
          <span className="badge badge-neutral">{shifts.length}</span>
        </div>
        {shifts.length === 0 ? (
          <div className="empty-state shift-empty">
            <div className="empty-state-icon">
              <Clock size={26} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">{t('noShiftHistory')}</div>
          </div>
        ) : (
          <div className="table-container">
            <table className="table shift-table">
              <thead>
                <tr>
                  <th>{t('cashier')}</th>
                  <th>{t('opened')}</th>
                  <th>{t('closed')}</th>
                  <th>{t('expectedCash')}</th>
                  <th>{t('actual')}</th>
                  <th>{t('variance')}</th>
                  <th>{t('statusLabel')}</th>
                  <th style={{ textAlign: 'right' }}>{t('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((shift) => (
                  <tr key={shift.id}>
                    <td>
                      <strong>{shift.user.name}</strong>
                      <small className="shift-table-email">{shift.user.email}</small>
                    </td>
                    <td>{formatDateTime(shift.openedAt)}</td>
                    <td>{shift.closedAt ? formatDateTime(shift.closedAt) : '—'}</td>
                    <td>{formatCurrency(shift.expectedCash)}</td>
                    <td>{shift.actualCash === null ? '—' : formatCurrency(shift.actualCash)}</td>
                    <td
                      className={
                        shift.variance === null
                          ? ''
                          : shift.variance === 0
                            ? 'text-success'
                            : shift.variance > 0
                              ? 'text-warning'
                              : 'text-danger'
                      }
                    >
                      {shift.variance === null ? '—' : formatCurrency(shift.variance)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          shift.status === 'OPEN' ? 'badge-success' : 'badge-neutral'
                        }`}
                      >
                        {shift.status === 'OPEN' ? t('openStatus') : t('closedStatus')}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {canOverride && shift.status === 'OPEN' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onStartOverrideClose(shift)}
                            title={t('Override Close Shift', 'မန်နေဂျာမှ အဆိုင်းပိတ်ရန်')}
                            style={{ fontSize: 11, padding: '3px 8px' }}
                          >
                            {t('Close', 'ပိတ်ရန်')}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenReport(shift)}
                          title={t('Print Shift Report', 'အလုပ်ချိန်စာရင်းချုပ် ပရင့်ထုတ်ရန်')}
                        >
                          <Printer size={14} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manager Override Close Shift Modal */}
      {overrideShiftTarget && (
        <div
          className="modal-backdrop"
          onClick={() => !saving && onCancelOverrideClose()}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 className="modal-title">
                {t('Manager Override — Close Shift', 'မန်နေဂျာမှ အဆိုင်းပိတ်ရန်')}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                disabled={saving}
                onClick={onCancelOverrideClose}
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <div
              className="modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
            >
              <div
                style={{
                  padding: 'var(--space-md)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <div style={{ fontWeight: 600 }}>{overrideShiftTarget.user.name}</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {t('Opened', 'ဖွင့်ချိန်')}: {formatDateTime(overrideShiftTarget.openedAt)}
                </div>
                <div style={{ marginTop: 6 }}>
                  {t('Expected Drawer Cash', 'မျှော်မှန်းအံဆွဲငွေ')}:{' '}
                  <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--primary)' }}>
                    {formatCurrency(overrideShiftTarget.expectedCash)}
                  </strong>
                </div>
              </div>
              <div className="input-group">
                <label className="input-label">
                  {t('Actual Counted Cash (MMK)', 'တကယ်ရေတွက်ရရှိငွေ (ကျပ်)')} *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input"
                  value={overrideActualCash}
                  onChange={(e) => onOverrideActualCashChange(e.target.value)}
                  style={{ fontFamily: 'var(--font-mono)' }}
                />
              </div>
              <div className="input-group">
                <label className="input-label">
                  {t('Override Note (Optional)', 'မှတ်ချက် (ရွေးချယ်)')}
                </label>
                <input
                  type="text"
                  className="input"
                  value={overrideNotes}
                  onChange={(e) => onOverrideNotesChange(e.target.value)}
                  maxLength={500}
                  placeholder={t(
                    'Reason for closing cashier shift...',
                    'အဆိုင်းပိတ်ရသည့် အကြောင်းရင်း...'
                  )}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={onCancelOverrideClose}
              >
                {t('Cancel', 'မလုပ်တော့ပါ')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={saving}
                onClick={onSubmitOverrideClose}
              >
                {saving ? t('Closing...', 'ပိတ်နေသည်...') : t('Close Shift', 'အဆိုင်းပိတ်မည်')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
