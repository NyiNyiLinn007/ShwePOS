'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { Download, Printer, Lock } from '@/components/ui/Icons';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';
import { downloadReportCsv } from '@/components/reports/ReportExportModal';
import { ReportsPnlOverview } from '@/components/reports/ReportsPnlOverview';
import {
  type ReportTab,
  type DatePreset,
  type ReportData,
  getDateRange,
} from '@/components/reports/reportUtils';

const ReportSummaryPrintModal = dynamic(
  () => import('@/components/reports/ReportExportModal').then((m) => m.ReportSummaryPrintModal),
  { ssr: false }
);
const InventoryAnalyticsTab = dynamic(
  () => import('@/components/reports/InventoryAnalyticsTab').then((m) => m.InventoryAnalyticsTab),
  { ssr: false }
);
const AgingReportTab = dynamic(
  () => import('@/components/reports/AgingReportTab').then((m) => m.AgingReportTab),
  { ssr: false }
);
const CashierPerformanceTab = dynamic(
  () => import('@/components/reports/CashierPerformanceTab').then((m) => m.CashierPerformanceTab),
  { ssr: false }
);

interface ReportsClientProps {
  storeId?: string;
  canUseAdvancedReports?: boolean;
  canViewCostAndProfit?: boolean;
  canExportData?: boolean;
  canCreatePurchase?: boolean;
  canManageBilling?: boolean;
  currentPlanCode?: string;
}

const PRESET_BUTTONS: Array<{ key: DatePreset; en: string; mm: string }> = [
  { key: 'today', en: 'Today', mm: 'ယနေ့' },
  { key: 'week', en: 'This Week', mm: 'ဤအပတ်' },
  { key: 'month', en: 'This Month', mm: 'ဤလ' },
  { key: 'custom', en: 'Custom', mm: 'စိတ်ကြိုက်' },
];

const REPORT_TABS = [
  { key: 'pnl', en: 'Sales & P&L', mm: 'အရောင်းနှင့် အမြတ်ရှုံး', pro: false },
  { key: 'inventory', en: 'Inventory Valuation & Reorder', mm: 'ကုန်တန်ဖိုးနှင့် ပြန်မှာရန်', pro: true },
  { key: 'aging', en: 'AR / AP Aging', mm: 'အကြွေးသက်တမ်း စစ်တမ်း', pro: true },
  { key: 'cashier', en: 'Cashier Performance', mm: 'ဝန်ထမ်း စွမ်းဆောင်ရည်', pro: true },
] as const;

export function ReportsClient({
  storeId,
  canUseAdvancedReports = true,
  canViewCostAndProfit = true,
  canExportData = true,
  canCreatePurchase = true,
  canManageBilling = true,
  currentPlanCode = 'PRO',
}: ReportsClientProps) {
  const { t } = useI18n();
  const { addToast } = useToast();
  const tRef = useRef(t);
  tRef.current = t;

  const [activeTab, setActiveTab] = useState<ReportTab>('pnl');
  const [preset, setPreset] = useState<DatePreset>('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [activeRange, setActiveRange] = useState<{ start: string; end: string }>(() =>
    getDateRange('month')
  );
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Derive selected range directly from preset/custom inputs so Cashier Performance never stalls on /api/reports
  const selectedRange = useMemo<{ start: string; end: string } | null>(() => {
    if (preset === 'custom') {
      return customStart && customEnd ? { start: customStart, end: customEnd } : null;
    }
    return getDateRange(preset);
  }, [preset, customStart, customEnd]);

  useEffect(() => {
    if (selectedRange) {
      setActiveRange(selectedRange);
    }
  }, [selectedRange]);

  const fetchReports = useCallback(async () => {
    if (!selectedRange) {
      setLoading(false);
      return;
    }
    const { start, end } = selectedRange;
    setLoading(true);
    try {
      const res = await fetch(`/api/reports?startDate=${start}&endDate=${end}`);
      if (!res.ok) {
        let message = tRef.current('Failed to load reports', 'အစီရင်ခံစာများ ဖတ်မရပါ');
        try {
          const errJson = await res.json();
          if (errJson?.error) message = errJson.error;
        } catch {
          // ignore JSON parse failure
        }
        addToast(message, 'error');
        return;
      }
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error('Failed to fetch reports:', err);
      addToast(tRef.current('Failed to load reports', 'အစီရင်ခံစာများ ဖတ်မရပါ'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedRange, addToast]);

  useEffect(() => {
    if (activeTab === 'pnl') {
      void fetchReports();
    }
  }, [activeTab, fetchReports]);

  // Auto-refresh P&L only when on the P&L tab and the window regains focus
  useEffect(() => {
    if (activeTab !== 'pnl') return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchReports();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [activeTab, fetchReports]);

  return (
    <>
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Reports', 'အစီရင်ခံစာများ')}</h1>
          <p className="page-subtitle mm-text">
            {t('Analytics & Insights', 'ခွဲခြမ်းစိတ်ဖြာမှုများ')}
          </p>
        </div>
        {activeTab === 'pnl' && (
          <div className="page-actions" style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            {canExportData && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!data}
                onClick={() => {
                  if (!data) return;
                  const effectiveStart = data.planLimit?.effectiveStartDate || activeRange.start;
                  const effectiveEnd = data.planLimit?.effectiveEndDate || activeRange.end;
                  downloadReportCsv(data, effectiveStart, effectiveEnd, canViewCostAndProfit);
                  addToast(
                    t('Report exported to CSV', 'အစီရင်ခံစာ CSV ထုတ်ယူပြီးပါပြီ'),
                    'success'
                  );
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Download size={15} strokeWidth={1.75} />
                {t('Export CSV', 'CSV ထုတ်ရန်')}
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!data}
              onClick={() => setShowPrintModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Printer size={15} strokeWidth={1.75} />
              {t('Print P&L', 'P&L ပရင့်ထုတ်ရန်')}
            </button>
          </div>
        )}
      </div>

      <div className="page-body">
        {/* Analytics Tabs */}
        <div
          className="flex gap-xs"
          style={{
            marginBottom: 'var(--space-lg)',
            flexWrap: 'wrap',
            borderBottom: '1px solid var(--border-color)',
            paddingBottom: 'var(--space-sm)',
          }}
        >
          {REPORT_TABS.map((tab) => {
            const locked = tab.pro && !canUseAdvancedReports;
            return (
              <button
                key={tab.key}
                type="button"
                className={`btn btn-sm ${activeTab === tab.key ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setActiveTab(tab.key)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {t(tab.en, tab.mm)}
                {locked && <Lock size={12} strokeWidth={2} />}
              </button>
            );
          })}
        </div>

        {/* Date Range Selector (shared by P&L and Cashier Performance) */}
        {(activeTab === 'pnl' || (activeTab === 'cashier' && canUseAdvancedReports)) && (
          <div
            className="glass-card"
            style={{
              marginBottom: 'var(--space-lg)',
              padding: 'var(--space-md) var(--space-lg)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-md)',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: 'var(--text-sm)',
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                }}
              >
                {t('Date Range', 'ရက်စွဲအပိုင်းအခြား')}:
              </span>
              {PRESET_BUTTONS.map((btn) => (
                <button
                  key={btn.key}
                  className={`btn btn-sm ${preset === btn.key ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setPreset(btn.key)}
                >
                  {t(btn.en, btn.mm)}
                </button>
              ))}
              {preset === 'custom' && (
                <>
                  <input
                    type="date"
                    className="input"
                    style={{ width: 160, fontSize: 'var(--text-sm)' }}
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                  />
                  <span style={{ color: 'var(--text-muted)' }}>—</span>
                  <input
                    type="date"
                    className="input"
                    style={{ width: 160, fontSize: 'var(--text-sm)' }}
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'inventory' &&
          (canUseAdvancedReports ? (
            <InventoryAnalyticsTab
              storeId={storeId}
              canViewCostAndProfit={canViewCostAndProfit}
              canCreatePurchase={canCreatePurchase}
            />
          ) : (
            <PlanUpgradeGate
              feature="advancedReports"
              currentPlanCode={currentPlanCode}
              canManageBilling={canManageBilling}
            />
          ))}
        {activeTab === 'aging' &&
          (canUseAdvancedReports ? (
            <AgingReportTab canExportData={canExportData} />
          ) : (
            <PlanUpgradeGate
              feature="advancedReports"
              currentPlanCode={currentPlanCode}
              canManageBilling={canManageBilling}
            />
          ))}
        {activeTab === 'cashier' &&
          (canUseAdvancedReports ? (
            <CashierPerformanceTab
              startDate={activeRange.start}
              endDate={activeRange.end}
              canExportData={canExportData}
            />
          ) : (
            <PlanUpgradeGate
              feature="advancedReports"
              currentPlanCode={currentPlanCode}
              canManageBilling={canManageBilling}
            />
          ))}

        {activeTab === 'pnl' && (
          <ReportsPnlOverview
            data={data}
            loading={loading}
            canViewCostAndProfit={canViewCostAndProfit}
            currentPlanCode={currentPlanCode}
          />
        )}
      </div>

      <ReportSummaryPrintModal
        isOpen={showPrintModal}
        data={data}
        startDate={data?.planLimit?.effectiveStartDate || activeRange.start}
        endDate={data?.planLimit?.effectiveEndDate || activeRange.end}
        canViewCostAndProfit={canViewCostAndProfit}
        onClose={() => setShowPrintModal(false)}
      />
    </>
  );
}
