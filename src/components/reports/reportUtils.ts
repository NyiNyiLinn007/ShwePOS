import { getMyanmarDateKey, getMyanmarDateParts } from '@/lib/utils';

export type ReportTab = 'pnl' | 'inventory' | 'aging' | 'cashier';
export type DatePreset = 'today' | 'week' | 'month' | 'custom';

export interface ReportSummary {
  totalRevenue: number;
  totalTax?: number;
  totalProfit: number;
  totalCost: number;
  totalExpenses?: number;
  netProfit?: number;
  totalSalesCount: number;
  averageSaleValue: number;
}

export interface DailySale {
  date: string;
  revenue: number;
  count: number;
  profit: number;
  expenses?: number;
  netProfit?: number;
}

export interface PaymentBreakdown {
  method: string;
  count: number;
  amount: number;
}

export interface TopProduct {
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

export interface CategoryBreakdown {
  id: string;
  name: string;
  nameMm: string | null;
  revenue: number;
  count: number;
}

export interface HourlyData {
  hour: number;
  label: string;
  count: number;
  revenue: number;
}

export interface ReportPlanLimit {
  reportHistoryDays: number;
  earliestAllowedDate: string | null;
  wasClamped: boolean;
  effectiveStartDate: string;
  effectiveEndDate: string;
}

export interface ReportData {
  summary: ReportSummary;
  dailySales: DailySale[];
  paymentBreakdown: PaymentBreakdown[];
  topProducts: TopProduct[];
  categoryBreakdown: CategoryBreakdown[];
  hourlyDistribution: HourlyData[];
  planLimit?: ReportPlanLimit;
}

export const PAYMENT_COLORS: Record<string, string> = {
  CASH: '#D4A843',
  CARD: '#22C55E',
  MOBILE_BANKING: '#3B82F6',
  CREDIT: '#A855F7',
  SPLIT: '#06B6D4',
};

export const PAYMENT_LABELS: Record<string, { en: string; mm: string }> = {
  CASH: { en: 'Cash', mm: 'ငွေသား' },
  CARD: { en: 'Card', mm: 'ကတ်' },
  MOBILE_BANKING: { en: 'Mobile Banking', mm: 'မိုဘိုင်းဘဏ်' },
  CREDIT: { en: 'Credit', mm: 'အကြွေး' },
  SPLIT: { en: 'Split Payment', mm: 'ပေါင်းစပ်ပေးချေမှု' },
};

export const CATEGORY_COLORS = [
  '#D4A843', '#22C55E', '#3B82F6', '#A855F7', '#F97316',
  '#EF4444', '#06B6D4', '#EC4899', '#84CC16', '#F59E0B',
];

export function getDateRange(preset: DatePreset): { start: string; end: string } {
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

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00+06:30');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Yangon',
  });
}

export function formatCompact(value: number): string {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
  return String(value);
}
