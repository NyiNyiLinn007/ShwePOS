'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { printElementById } from '@/lib/print';
import { Printer, CheckCircle2, Camera, ChevronLeft } from '@/components/ui/Icons';
import { CameraBarcodeModal } from '@/components/ui/CameraBarcodeModal';
import type { StocktakeSessionDTO } from '@/types';
import {
  StocktakeItemsTable,
  StocktakePrintReport,
  getStocktakeStatusBadge,
  getStocktakeStatusLabel,
} from '@/components/stocktake/StocktakeItemsTable';
import { StocktakeCompleteModal } from '@/components/stocktake/StocktakeModals';
import {
  useStocktakeWorkspace,
  type StocktakeFilterMode,
} from '@/components/stocktake/useStocktakeWorkspace';

interface StocktakeWorkspaceProps {
  session: StocktakeSessionDTO;
  canEdit: boolean;
  canViewCost: boolean;
  onBack: () => void;
  onSessionUpdated: (updated: StocktakeSessionDTO) => void;
}

const FILTER_MODES: StocktakeFilterMode[] = ['ALL', 'UNCOUNTED', 'VARIANCE'];

export function StocktakeWorkspace({
  session,
  canEdit,
  canViewCost,
  onBack,
  onSessionUpdated,
}: StocktakeWorkspaceProps) {
  const { language, t } = useI18n();
  const businessName = useSettingsStore((s) => s.businessName);
  const isEditable = canEdit && session.status === 'IN_PROGRESS';

  const {
    draftCounts,
    draftNotes,
    scanInput,
    setScanInput,
    filterMode,
    setFilterMode,
    saving,
    completing,
    showCameraScanner,
    setShowCameraScanner,
    showCompleteConfirm,
    setShowCompleteConfirm,
    scanInputRef,
    setItemCount,
    setItemNote,
    handleBarcodeScan,
    saveCounts,
    handleCompleteSession,
    liveMetrics,
    filteredItems,
  } = useStocktakeWorkspace({ session, onSessionUpdated });

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={onBack}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <ChevronLeft size={16} />
              {t('Back', 'နောက်သို့')}
            </button>
            <h1 className="page-title" style={{ margin: 0 }}>
              {session.sessionNumber}
            </h1>
            <span className={`badge ${getStocktakeStatusBadge(session.status)}`}>
              {getStocktakeStatusLabel(session.status, t)}
            </span>
          </div>
          <p className="page-subtitle">
            {session.category
              ? language === 'mm' && session.category.nameMm
                ? session.category.nameMm
                : session.category.name
              : t('All Categories', 'အမျိုးအစားအားလုံး')}{' '}
            · {formatDateTime(session.createdAt)}
          </p>
        </div>
        <div className="page-actions" style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() =>
              printElementById('stocktake-print-area', {
                title: `${session.sessionNumber} - Stocktake Report`,
                paperSize: 'A4',
              })
            }
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={14} strokeWidth={1.75} />
            {t('Print Variance Report', 'ကွာဟမှုအစီရင်ခံစာ ထုတ်ရန်')}
          </button>
          {isEditable && (
            <>
              <button
                className="btn btn-secondary btn-sm"
                onClick={saveCounts}
                disabled={saving || completing}
              >
                {saving ? t('Saving...', 'သိမ်းနေသည်...') : t('Save Progress', 'ယာယီသိမ်းရန်')}
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setShowCompleteConfirm(true)}
                disabled={saving || completing || liveMetrics.counted === 0}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={14} strokeWidth={1.75} />
                {completing
                  ? t('Applying...', 'ချိန်ညှိနေသည်...')
                  : t('Complete & Apply Stock', 'အတည်ပြုပြီး Stock ချိန်ညှိရန်')}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="page-body">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 'var(--space-md)',
            marginBottom: 'var(--space-lg)',
          }}
        >
          <div className="kpi-card">
            <div className="kpi-label">{t('Counted Progress', 'ရေတွက်ပြီး')}</div>
            <div className="kpi-value">
              {liveMetrics.counted} / {liveMetrics.total}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t('Items With Variance', 'ကွာဟသည့်ပစ္စည်း')}</div>
            <div
              className="kpi-value"
              style={{ color: liveMetrics.varianceItems > 0 ? 'var(--warning)' : 'var(--success)' }}
            >
              {liveMetrics.varianceItems}
            </div>
          </div>
          {canViewCost && (
            <div className="kpi-card">
              <div className="kpi-label">{t('Net Variance Value', 'စုစုပေါင်းကွာဟတန်ဖိုး')}</div>
              <div
                className="kpi-value"
                style={{
                  color:
                    liveMetrics.netVarianceVal < 0
                      ? 'var(--danger)'
                      : liveMetrics.netVarianceVal > 0
                        ? 'var(--success)'
                        : undefined,
                }}
              >
                {liveMetrics.netVarianceVal > 0 ? '+' : ''}
                {formatCurrency(liveMetrics.netVarianceVal)}
              </div>
            </div>
          )}
        </div>

        <div
          className="flex gap-sm"
          style={{ marginBottom: 'var(--space-md)', flexWrap: 'wrap', alignItems: 'center' }}
        >
          {isEditable && (
            <div style={{ display: 'flex', gap: 6, flex: '1 1 280px', maxWidth: 420 }}>
              <input
                ref={scanInputRef}
                type="text"
                className="input input-search"
                placeholder={t(
                  'Scan barcode or type SKU + Enter to +1...',
                  'ဘားကုဒ် Scan ဖတ်ပါ သို့မဟုတ် SKU ရိုက်ပြီး Enter နှိပ်ပါ (+1)...'
                )}
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleBarcodeScan(scanInput);
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowCameraScanner(true)}
                title={t('Scan with Camera', 'ကင်မရာဖြင့် ဘားကုဒ်ဖတ်ရန်')}
              >
                <Camera size={16} strokeWidth={1.75} />
              </button>
            </div>
          )}
          <div className="flex gap-xs">
            {FILTER_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn btn-sm ${filterMode === mode ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilterMode(mode)}
              >
                {mode === 'ALL'
                  ? t('All', 'အားလုံး')
                  : mode === 'UNCOUNTED'
                    ? t('Uncounted', 'မရေတွက်ရသေး')
                    : t('Variances Only', 'ကွာဟချက်များသာ')}
              </button>
            ))}
          </div>
        </div>

        <StocktakeItemsTable
          items={filteredItems}
          sessionStatus={session.status}
          isEditable={isEditable}
          canViewCost={canViewCost}
          draftCounts={draftCounts}
          draftNotes={draftNotes}
          onCountChange={setItemCount}
          onNoteChange={setItemNote}
        />

        <StocktakePrintReport
          session={session}
          businessName={businessName}
          liveMetrics={liveMetrics}
          canViewCost={canViewCost}
          draftCounts={draftCounts}
          draftNotes={draftNotes}
        />
      </div>

      <StocktakeCompleteModal
        isOpen={showCompleteConfirm}
        completing={completing}
        canViewCost={canViewCost}
        liveMetrics={liveMetrics}
        onClose={() => setShowCompleteConfirm(false)}
        onConfirm={handleCompleteSession}
      />

      <CameraBarcodeModal
        isOpen={showCameraScanner}
        onDetected={(code) => handleBarcodeScan(code)}
        onClose={() => setShowCameraScanner(false)}
      />
    </>
  );
}
