'use client';

import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import {
  getSavedThermalPaperSize,
  printElementById,
  saveThermalPaperSize,
  type ThermalReceiptPaperSize,
} from '@/lib/print';
import { useSettingsStore } from '@/store/settingsStore';
import { Printer, X } from '@/components/ui/Icons';
import type { Shift } from '@/components/shifts/ShiftCurrentSection';

interface ShiftReportModalProps {
  reportShift: Shift | null;
  onClose: () => void;
}

export function ShiftReportModal({ reportShift, onClose }: ShiftReportModalProps) {
  const { t } = useI18n();
  const { businessName, businessNameMm, address, phone } = useSettingsStore();
  const [paperSize, setPaperSize] = useState<ThermalReceiptPaperSize>(() => getSavedThermalPaperSize());

  const handleSelectPaperSize = (size: ThermalReceiptPaperSize) => {
    setPaperSize(size);
    saveThermalPaperSize(size);
  };

  if (!reportShift) return null;

  return (
    <div className="modal-backdrop print-modal-backdrop" onClick={onClose}>
      <div
        className="modal print-modal"
        style={{ maxWidth: paperSize === '58mm' ? '300px' : '380px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="no-print"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: 'var(--space-sm) var(--space-md)',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)',
          }}
        >
          <span
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Printer size={13} strokeWidth={1.75} />
            {t('Paper Size', 'စက္ကူအရွယ်အစား')}:
          </span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${paperSize === '80mm' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleSelectPaperSize('80mm')}
              style={{ padding: '2px 8px', fontSize: 11 }}
            >
              80mm
            </button>
            <button
              type="button"
              className={`btn btn-sm ${paperSize === '58mm' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleSelectPaperSize('58mm')}
              style={{ padding: '2px 8px', fontSize: 11 }}
            >
              58mm
            </button>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose}>
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div
          id="shift-report-content"
          className={`receipt-printable receipt-container receipt-${paperSize}`}
          style={{
            padding: 'var(--space-xl)',
            fontFamily: 'var(--font-mono)',
            fontSize: paperSize === '58mm' ? '11px' : 'var(--text-sm)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 'var(--space-md)' }}>
            <div style={{ fontSize: 'var(--text-lg)', fontWeight: 800 }}>
              {businessName || 'ShwePOS'}
            </div>
            {businessNameMm && businessNameMm.trim() !== (businessName || 'ShwePOS').trim() && (
              <div
                className="mm-text"
                style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}
              >
                {businessNameMm}
              </div>
            )}
            {address && (
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                {address}
              </div>
            )}
            {phone && (
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                Tel: {phone}
              </div>
            )}
            <div style={{ marginTop: 6, fontWeight: 800, fontSize: 'var(--text-sm)' }}>
              {reportShift.status === 'CLOSED'
                ? t('SHIFT Z-REPORT (CLOSED)', 'အလုပ်ချိန်ပိတ် စာရင်းချုပ် (Z-REPORT)')
                : t('SHIFT X-REPORT (OPEN)', 'ကြားဖြတ် ငွေသေတ္တာစာရင်း (X-REPORT)')}
            </div>
          </div>

          <div style={{ borderTop: '1px dashed var(--border-default)', margin: '8px 0' }} />

          <div style={{ marginBottom: 'var(--space-sm)' }}>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-muted)' }}>{t('cashier')}:</span>
              <span style={{ fontWeight: 600 }}>{reportShift.user.name}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-muted)' }}>{t('opened')}:</span>
              <span>{formatDateTime(reportShift.openedAt)}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-muted)' }}>{t('closed')}:</span>
              <span>
                {reportShift.closedAt
                  ? formatDateTime(reportShift.closedAt)
                  : t('Active', 'ဖွင့်ထားဆဲ')}
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-muted)' }}>{t('transactions')}:</span>
              <span>{reportShift.summary?.movementCount ?? 0}</span>
            </div>
          </div>

          <div style={{ borderTop: '1px dashed var(--border-default)', margin: '8px 0' }} />

          <div style={{ marginBottom: 'var(--space-sm)' }}>
            <div className="flex justify-between" style={{ marginBottom: 3 }}>
              <span>{t('openingCash')}</span>
              <span>{formatCurrency(reportShift.openingCash)}</span>
            </div>
            <div className="flex justify-between" style={{ marginBottom: 3 }}>
              <span>+ {t('cashSales')}</span>
              <span>{formatCurrency(reportShift.summary?.cashSales ?? 0)}</span>
            </div>
            <div className="flex justify-between" style={{ marginBottom: 3 }}>
              <span>+ {t('Paid In', 'ငွေသွင်း')}</span>
              <span>{formatCurrency(reportShift.summary?.paidIn ?? 0)}</span>
            </div>
            <div className="flex justify-between" style={{ marginBottom: 3 }}>
              <span>− {t('Paid Out', 'ငွေထုတ်')}</span>
              <span>{formatCurrency(reportShift.summary?.paidOut ?? 0)}</span>
            </div>
            <div className="flex justify-between" style={{ marginBottom: 3 }}>
              <span>− {t('Refunds', 'ပြန်အမ်းငွေ')}</span>
              <span>{formatCurrency(reportShift.summary?.refunds ?? 0)}</span>
            </div>
          </div>

          <div
            style={{
              borderTop: '2px solid var(--border-default)',
              margin: '8px 0',
              paddingTop: 6,
            }}
          >
            <div
              className="flex justify-between"
              style={{ fontWeight: 800, fontSize: 'var(--text-base)' }}
            >
              <span>{t('expectedCash')}</span>
              <span>{formatCurrency(reportShift.expectedCash)}</span>
            </div>
            {reportShift.actualCash !== null && (
              <>
                <div className="flex justify-between" style={{ fontWeight: 700, marginTop: 4 }}>
                  <span>{t('Actual Cash', 'လက်တွေ့ရေတွက်ငွေ')}</span>
                  <span>{formatCurrency(reportShift.actualCash)}</span>
                </div>
                <div className="flex justify-between" style={{ fontWeight: 700, marginTop: 4 }}>
                  <span>{t('variance')}</span>
                  <span>
                    {reportShift.variance === 0
                      ? t('balanced')
                      : `${(reportShift.variance ?? 0) > 0 ? '+' : ''}${formatCurrency(
                          reportShift.variance ?? 0
                        )}`}
                  </span>
                </div>
              </>
            )}
          </div>

          {reportShift.notes && (
            <>
              <div style={{ borderTop: '1px dashed var(--border-default)', margin: '8px 0' }} />
              <div style={{ fontSize: 'var(--text-xs)' }}>
                <strong>{t('Notes', 'မှတ်ချက်')}:</strong> {reportShift.notes}
              </div>
            </>
          )}

          <div style={{ borderTop: '1px dashed var(--border-default)', margin: '12px 0 8px' }} />
          <div
            style={{
              textAlign: 'center',
              fontSize: 'var(--text-xs)',
              color: 'var(--text-muted)',
              marginTop: 18,
            }}
          >
            <div>____________________________</div>
            <div style={{ marginTop: 4 }}>
              {t('Cashier / Manager Signature', 'ငွေကိုင် / မန်နေဂျာ လက်မှတ်')}
            </div>
          </div>
        </div>

        <div className="modal-footer no-print" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            {t('Close', 'ပိတ်ရန်')}
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() =>
              printElementById('shift-report-content', {
                title: `Shift-${reportShift.status}-Report-${reportShift.user.name}`,
                paperSize,
              })
            }
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={15} strokeWidth={1.75} />
            {t('print')} ({paperSize})
          </button>
        </div>
      </div>
    </div>
  );
}
