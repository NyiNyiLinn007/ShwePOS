'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, getMyanmarDateKey, getMyanmarDateParts } from '@/lib/utils';
import {
  BarChart3,
  Banknote,
  TrendingUp,
  Wallet,
  DollarSign,
  Receipt,
  Download,
  Printer,
  Lock,
  Info,
} from '@/components/ui/Icons';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';
import { downloadReportCsv } from '@/components/reports/ReportExportModal';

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

type ReportTab = 'pnl' | 'inventory' | 'aging' | 'cashier';

/* ---------- Types ---------- */

interface ReportSummary {
  totalRevenue: number;
  totalTax?: number;
  totalProfit: number;
  totalCost: number;
  totalExpenses?: number;
  netProfit?: number;
  totalSalesCount: number;
  averageSaleValue: number;
}

interface DailySale {
  date: string;
  revenue: number;
  count: number;
  profit: number;
  expenses?: number;
  netProfit?: number;
}

interface PaymentBreakdown {
  method: string;
  count: number;
  amount: number;
}

interface TopProduct {
  id: string;
  name: string;
  nameMm: string | null;
  sku: string;
  qtySold: number;
  revenue: number;
  cost: number;
  profit: number;
  profitMargin: number;
}

interface CategoryBreakdown {
  id: string;
  name: string;
  nameMm: string | null;
  revenue: number;
  count: number;
}

interface HourlyData {
  hour: number;
  label: string;
  count: number;
  revenue: number;
}

interface ReportPlanLimit {
  reportHistoryDays: number;
  earliestAllowedDate: string | null;
  wasClamped: boolean;
  effectiveStartDate: string;
  effectiveEndDate: string;
}

interface ReportData {
  summary: ReportSummary;
  dailySales: DailySale[];
  paymentBreakdown: PaymentBreakdown[];
  topProducts: TopProduct[];
  categoryBreakdown: CategoryBreakdown[];
  hourlyDistribution: HourlyData[];
  planLimit?: ReportPlanLimit;
}

/* ---------- Constants ---------- */

type DatePreset = 'today' | 'week' | 'month' | 'custom';

const PAYMENT_COLORS: Record<string, string> = {
  CASH: '#D4A843',
  CARD: '#22C55E',
  MOBILE_BANKING: '#3B82F6',
  CREDIT: '#A855F7',
  SPLIT: '#06B6D4',
};

const PAYMENT_LABELS: Record<string, { en: string; mm: string }> = {
  CASH: { en: 'Cash', mm: 'ငွေသား' },
  CARD: { en: 'Card', mm: 'ကတ်' },
  MOBILE_BANKING: { en: 'Mobile Banking', mm: 'မိုဘိုင်းဘဏ်' },
  CREDIT: { en: 'Credit', mm: 'အကြွေး' },
  SPLIT: { en: 'Split Payment', mm: 'ပေါင်းစပ်ပေးချေမှု' },
};

const CATEGORY_COLORS = [
  '#D4A843', '#22C55E', '#3B82F6', '#A855F7', '#F97316',
  '#EF4444', '#06B6D4', '#EC4899', '#84CC16', '#F59E0B',
];

/* ---------- Helper functions ---------- */

function getDateRange(preset: DatePreset): { start: string; end: string } {
  const now = new Date();
  const end = getMyanmarDateKey(now);
  const { year, month, day } = getMyanmarDateParts(now);

  switch (preset) {
    case 'today':
      return { start: end, end };
    case 'week': {
      const mmDate = new Date(Date.UTC(year, month, day));
      mmDate.setUTCDate(mmDate.getUTCDate() - mmDate.getUTCDay());
      const start = `${mmDate.getUTCFullYear()}-${String(mmDate.getUTCMonth() + 1).padStart(2, '0')}-${String(mmDate.getUTCDate()).padStart(2, '0')}`;
      return { start, end };
    }
    case 'month': {
      const start = `${year}-${String(month + 1).padStart(2, '0')}-01`;
      return { start, end };
    }
    default:
      return { start: end, end };
  }
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00+06:30');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Yangon',
  });
}

function formatCompact(value: number): string {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
  return String(value);
}

/* ---------- Custom Tooltips ---------- */

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; dataKey?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      style={{
        background: 'var(--bg-primary)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-md)',
        padding: 'var(--space-sm) var(--space-md)',
        boxShadow: 'var(--shadow-lg)',
      }}
    >
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 4 }}>
        {label}
      </div>
      {payload.map((p, i) => (
        <div
          key={i}
          style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--primary)' }}
        >
          {formatCurrency(p.value)}
        </div>
      ))}
    </div>
  );
}

function PieTooltip({
  active,
  payload,
  salesLabel,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: { count: number } }>;
  salesLabel: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0];
  return (
    <div
      style={{
        background: 'var(--bg-primary)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-md)',
        padding: 'var(--space-sm) var(--space-md)',
        boxShadow: 'var(--shadow-lg)',
      }}
    >
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 4 }}>
        {data.name}
      </div>
      <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--primary)' }}>
        {formatCurrency(data.value)}
      </div>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
        {data.payload.count} {salesLabel}
      </div>
    </div>
  );
}

/* ---------- Component ---------- */

interface ReportsClientProps {
  storeId?: string;
  canUseAdvancedReports?: boolean;
  canViewCostAndProfit?: boolean;
  canExportData?: boolean;
  canCreatePurchase?: boolean;
  canManageBilling?: boolean;
  currentPlanCode?: string;
}

export function ReportsClient({
  storeId,
  canUseAdvancedReports = true,
  canViewCostAndProfit = true,
  canExportData = true,
  canCreatePurchase = true,
  canManageBilling = true,
  currentPlanCode = 'PRO',
}: ReportsClientProps) {
  const { language, t } = useI18n();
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

  const presetButtons: Array<{ key: DatePreset; en: string; mm: string }> = [
    { key: 'today', en: 'Today', mm: 'ယနေ့' },
    { key: 'week', en: 'This Week', mm: 'ဤအပတ်' },
    { key: 'month', en: 'This Month', mm: 'ဤလ' },
    { key: 'custom', en: 'Custom', mm: 'စိတ်ကြိုက်' },
  ];

  // Prepare pie chart data
  const pieData =
    data?.paymentBreakdown.map((p) => ({
      name: PAYMENT_LABELS[p.method]?.[language] || p.method,
      value: p.amount,
      count: p.count,
    })) || [];

  // Prepare category chart data
  const catData =
    data?.categoryBreakdown.map((c) => ({
      name: language === 'mm' && c.nameMm ? c.nameMm : c.name,
      revenue: c.revenue,
      count: c.count,
    })) || [];

  // Prepare hourly data - keep business hours (06:00-22:00) plus any overnight hours with sales
  const hourlyData =
    data?.hourlyDistribution.filter(
      (h) => (h.hour >= 6 && h.hour <= 22) || h.revenue > 0 || h.count > 0
    ) || [];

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
          {(
            [
              { key: 'pnl', en: 'Sales & P&L', mm: 'အရောင်းနှင့် အမြတ်ရှုံး', pro: false },
              { key: 'inventory', en: 'Inventory Valuation & Reorder', mm: 'ကုန်တန်ဖိုးနှင့် ပြန်မှာရန်', pro: true },
              { key: 'aging', en: 'AR / AP Aging', mm: 'အကြွေးသက်တမ်း စစ်တမ်း', pro: true },
              { key: 'cashier', en: 'Cashier Performance', mm: 'ဝန်ထမ်း စွမ်းဆောင်ရည်', pro: true },
            ] as const
          ).map((tab) => {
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
            {presetButtons.map((btn) => (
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

        {activeTab === 'pnl' && data?.planLimit?.wasClamped && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              marginBottom: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--primary) 12%, var(--bg-secondary))',
              border: '1px solid color-mix(in srgb, var(--primary) 35%, var(--border-default))',
              fontSize: 'var(--text-xs)',
            }}
          >
            <Info size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <span>
              {language === 'mm'
                ? `${currentPlanCode} Plan တွင် နောက်ဆုံး ${data.planLimit.reportHistoryDays} ရက်စာ (${data.planLimit.earliestAllowedDate} မှစ၍) အစီရင်ခံစာကိုသာ ကြည့်နိုင်ပါသည်။ အကန့်အသတ်မရှိ ကြည့်ရန် Pro Plan အဆင့်မြှင့်တင်ပါ။`
                : `Your ${currentPlanCode} plan displays up to ${data.planLimit.reportHistoryDays} days of report history (from ${data.planLimit.earliestAllowedDate}). Upgrade to Pro for unlimited history.`}
            </span>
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

        {activeTab === 'pnl' && (loading ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <BarChart3 size={28} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">{t('Loading reports...', 'အစီရင်ခံစာများဖွင့်နေသည်...')}</div>
          </div>
        ) : !data ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <BarChart3 size={28} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">{t('No data available', 'ဒေတာမရှိပါ')}</div>
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="stats-grid" style={{ marginBottom: 'var(--space-xl)', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
                  <Banknote size={20} strokeWidth={1.75} />
                </div>
                <div className="stat-content">
                  <div className="stat-label">{t('Total Revenue', 'စုစုပေါင်းဝင်ငွေ')}</div>
                  <div className="stat-value">{formatCurrency(data.summary.totalRevenue)}</div>
                  {(data.summary.totalTax ?? 0) > 0 && (
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                      {t('Incl. Tax', 'အခွန်ပါဝင်')}: {formatCurrency(data.summary.totalTax ?? 0)}
                    </div>
                  )}
                </div>
              </div>
              {canViewCostAndProfit && (
                <div className="stat-card">
                  <div className="stat-icon" style={{ background: 'var(--success-light)', color: 'var(--success)' }}>
                    <TrendingUp size={20} strokeWidth={1.75} />
                  </div>
                  <div className="stat-content">
                    <div className="stat-label">{t('Gross Profit', 'အကြမ်းအမြတ်')}</div>
                    <div className="stat-value" style={{ color: data.summary.totalProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                      {formatCurrency(data.summary.totalProfit)}
                    </div>
                  </div>
                </div>
              )}
              <div className="stat-card">
                <div className="stat-icon" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                  <Wallet size={20} strokeWidth={1.75} />
                </div>
                <div className="stat-content">
                  <div className="stat-label">{t('Total Expenses', 'စုစုပေါင်းအသုံးစရိတ်')}</div>
                  <div className="stat-value">{formatCurrency(data.summary.totalExpenses ?? 0)}</div>
                </div>
              </div>
              {canViewCostAndProfit && (
                <div className="stat-card">
                  <div className="stat-icon" style={{ background: 'rgba(6,182,212,0.12)', color: '#06B6D4' }}>
                    <DollarSign size={20} strokeWidth={1.75} />
                  </div>
                  <div className="stat-content">
                    <div className="stat-label">{t('Net Profit', 'အသားတင်အမြတ်')}</div>
                    <div
                      className="stat-value"
                      style={{
                        color:
                          (data.summary.netProfit ?? data.summary.totalProfit) >= 0
                            ? 'var(--success)'
                            : 'var(--danger)',
                      }}
                    >
                      {formatCurrency(data.summary.netProfit ?? data.summary.totalProfit)}
                    </div>
                  </div>
                </div>
              )}
              <div className="stat-card">
                <div className="stat-icon" style={{ background: 'var(--info-light)', color: 'var(--info)' }}>
                  <Receipt size={20} strokeWidth={1.75} />
                </div>
                <div className="stat-content">
                  <div className="stat-label">{t('totalSales')}</div>
                  <div className="stat-value">{data.summary.totalSalesCount}</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: 'rgba(168,85,247,0.12)', color: '#A855F7' }}>
                  <BarChart3 size={20} strokeWidth={1.75} />
                </div>
                <div className="stat-content">
                  <div className="stat-label">{t('Average Sale', 'ပျမ်းမျှအရောင်း')}</div>
                  <div className="stat-value">{formatCurrency(data.summary.averageSaleValue)}</div>
                </div>
              </div>
            </div>

            {/* Sales by Day Chart */}
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-xl)' }}>
              <div style={{ padding: 'var(--space-lg)', borderBottom: '1px solid var(--border-subtle)' }}>
                <h3 className="heading-4">{t('Sales Trend', 'ရောင်းအားလမ်းကြောင်း')}</h3>
              </div>
              <div style={{ padding: 'var(--space-lg)', paddingTop: 'var(--space-md)' }}>
                <ResponsiveContainer width="100%" height={350}>
                  <AreaChart
                    data={data.dailySales.map((d) => ({
                      ...d,
                      date: formatShortDate(d.date),
                    }))}
                    margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="reportGoldGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#D4A843" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#D4A843" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255,255,255,0.05)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      tickFormatter={formatCompact}
                      dx={-10}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#D4A843"
                      strokeWidth={2.5}
                      fill="url(#reportGoldGradient)"
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: '#D4A843',
                        stroke: '#0D0D1A',
                        strokeWidth: 2,
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Two-Column: Payment Method Pie + Hourly Distribution */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 'var(--space-xl)',
                marginBottom: 'var(--space-xl)',
              }}
            >
              {/* Payment Method Pie */}
              <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: 'var(--space-lg)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <h3 className="heading-4">
                    {t('Sales by Payment Method', 'ငွေပေးချေမှုအမျိုးအစားအလိုက်')}
                  </h3>
                </div>
                <div style={{ padding: 'var(--space-lg)' }}>
                  {pieData.length === 0 ? (
                    <div
                      style={{
                        height: 300,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {t('No sales data', 'အရောင်းဒေတာမရှိပါ')}
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {pieData.map((entry, index) => {
                            const method = data.paymentBreakdown[index]?.method || '';
                            return (
                              <Cell
                                key={`cell-${index}`}
                                fill={PAYMENT_COLORS[method] || CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
                                stroke="transparent"
                              />
                            );
                          })}
                        </Pie>
                        <Tooltip content={<PieTooltip salesLabel={t('sales', 'ခု')} />} />
                        <Legend
                          wrapperStyle={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Hourly Distribution */}
              <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: 'var(--space-lg)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <h3 className="heading-4">
                    {t('Hourly Sales Distribution', 'နာရီအလိုက်ရောင်းအား')}
                  </h3>
                </div>
                <div style={{ padding: 'var(--space-lg)', paddingTop: 'var(--space-md)' }}>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(255,255,255,0.05)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748B', fontSize: 10 }}
                        dy={10}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748B', fontSize: 12 }}
                        dx={-10}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar
                        dataKey="revenue"
                        fill="#D4A843"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={30}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Sales by Category */}
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-xl)' }}>
              <div style={{ padding: 'var(--space-lg)', borderBottom: '1px solid var(--border-subtle)' }}>
                <h3 className="heading-4">
                  {t('Sales by Category', 'အမျိုးအစားအလိုက်ရောင်းအား')}
                </h3>
              </div>
              <div style={{ padding: 'var(--space-lg)', paddingTop: 'var(--space-md)' }}>
                {catData.length === 0 ? (
                  <div
                    style={{
                      height: 250,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {t('No category data', 'အမျိုးအစားဒေတာမရှိပါ')}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart
                      data={catData}
                      layout="vertical"
                      margin={{ top: 10, right: 30, left: 80, bottom: 10 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(255,255,255,0.05)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748B', fontSize: 12 }}
                        tickFormatter={formatCompact}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94A3B8', fontSize: 12 }}
                        width={80}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="revenue" radius={[0, 4, 4, 0]} maxBarSize={24}>
                        {catData.map((_, index) => (
                          <Cell
                            key={`cat-${index}`}
                            fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Top 10 Products Table */}
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: 'var(--space-lg)', borderBottom: '1px solid var(--border-subtle)' }}>
                <h3 className="heading-4">
                  {t('Top 10 Products', 'ထိပ်တန်း ၁၀ မျိုး')}
                </h3>
              </div>
              <div style={{ padding: 0 }}>
                {data.topProducts.length === 0 ? (
                  <div
                    style={{
                      padding: 'var(--space-xl)',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {t('No products sold in this period', 'ဤကာလအတွင်း ရောင်းထားသောကုန်ပစ္စည်းမရှိပါ')}
                  </div>
                ) : (
                  <div className="table-container">
                    <table className="table">
                      <thead>
                        <tr>
                          <th style={{ width: 40 }}>#</th>
                          <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
                          <th style={{ textAlign: 'right' }}>{t('Qty Sold', 'ရောင်းအရေအတွက်')}</th>
                          <th style={{ textAlign: 'right' }}>{t('Revenue', 'ဝင်ငွေ')}</th>
                          {canViewCostAndProfit && (
                            <>
                              <th style={{ textAlign: 'right' }}>{t('Profit', 'အမြတ်')}</th>
                              <th style={{ textAlign: 'right' }}>{t('Margin', 'အမြတ်နှုန်း')}</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {data.topProducts.map((product, index) => (
                          <tr key={product.id}>
                            <td style={{ fontWeight: 700, color: 'var(--text-muted)' }}>
                              {index + 1}
                            </td>
                            <td>
                              <div>
                                <div style={{ fontWeight: 600 }}>{product.name}</div>
                                {product.nameMm && (
                                  <div
                                    className="mm-text"
                                    style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}
                                  >
                                    {product.nameMm}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td
                              style={{
                                textAlign: 'right',
                                fontFamily: 'var(--font-mono)',
                                fontSize: 'var(--text-sm)',
                              }}
                            >
                              {product.qtySold}
                            </td>
                            <td
                              style={{
                                textAlign: 'right',
                                fontFamily: 'var(--font-mono)',
                                fontSize: 'var(--text-sm)',
                                fontWeight: 600,
                                color: 'var(--primary)',
                              }}
                            >
                              {formatCurrency(product.revenue)}
                            </td>
                            {canViewCostAndProfit && (
                              <>
                                <td
                                  style={{
                                    textAlign: 'right',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: 'var(--text-sm)',
                                    color: product.profit >= 0 ? 'var(--success)' : 'var(--danger)',
                                  }}
                                >
                                  {formatCurrency(product.profit)}
                                </td>
                                <td
                                  style={{
                                    textAlign: 'right',
                                    fontSize: 'var(--text-sm)',
                                  }}
                                >
                                  <span
                                    className={`badge ${product.profitMargin >= 30 ? 'badge-success' : product.profitMargin >= 15 ? 'badge-primary' : 'badge-neutral'}`}
                                  >
                                    {product.profitMargin}%
                                  </span>
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        ))}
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
