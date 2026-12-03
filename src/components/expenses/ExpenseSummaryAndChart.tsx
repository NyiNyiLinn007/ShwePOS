'use client';

import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { Wallet, Tags } from '@/components/ui/Icons';
import {
  type ExpenseSummary,
  type MonthlyExpensePoint,
  CATEGORY_COLORS,
  expenseCategoryTranslationKeys,
} from '@/components/expenses/expenseTypes';

function ExpenseTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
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
      <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--danger)' }}>
        {formatCurrency(payload[0].value)}
      </div>
    </div>
  );
}

interface ExpenseSummaryAndChartProps {
  summary: ExpenseSummary;
  monthlyData: MonthlyExpensePoint[];
}

export function ExpenseSummaryAndChart({
  summary,
  monthlyData,
}: ExpenseSummaryAndChartProps) {
  const { t } = useI18n();

  function getCategoryLabel(value: string): string {
    return t(expenseCategoryTranslationKeys[value] ?? value);
  }

  return (
    <>
      {/* Summary Cards */}
      <div className="stats-grid" style={{ marginBottom: 'var(--space-xl)' }}>
        <div className="stat-card">
          <div
            className="stat-icon"
            style={{ background: 'rgba(239,68,68,0.12)', color: '#EF4444' }}
          >
            <Wallet size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('Total Expenses', 'စုစုပေါင်းကုန်ကျစရိတ်')}</div>
            <div className="stat-value" style={{ color: 'var(--danger)' }}>
              {formatCurrency(summary.totalAmount)}
            </div>
          </div>
        </div>
        {[...summary.categoryTotals]
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 3)
          .map((ct) => (
            <div key={ct.category} className="stat-card">
              <div
                className="stat-icon"
                style={{
                  background: `${CATEGORY_COLORS[ct.category] || '#64748B'}20`,
                  color: CATEGORY_COLORS[ct.category] || '#64748B',
                }}
              >
                <Tags size={20} strokeWidth={1.75} />
              </div>
              <div className="stat-content">
                <div className="stat-label">{getCategoryLabel(ct.category)}</div>
                <div className="stat-value" style={{ fontSize: 'var(--text-lg)' }}>
                  {formatCurrency(ct.amount)}
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* Monthly Comparison Chart */}
      {monthlyData.length > 1 && (
        <div
          className="glass-card"
          style={{
            padding: 0,
            overflow: 'hidden',
            marginBottom: 'var(--space-xl)',
          }}
        >
          <div
            style={{
              padding: 'var(--space-lg)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <h3 className="heading-4">
              {t('Monthly Expenses', 'လစဉ်ကုန်ကျစရိတ်')}
            </h3>
          </div>
          <div style={{ padding: 'var(--space-lg)', paddingTop: 'var(--space-md)' }}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={monthlyData}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.05)"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  tickFormatter={(v: number) =>
                    v >= 1000000
                      ? `${(v / 1000000).toFixed(1)}M`
                      : v >= 1000
                        ? `${(v / 1000).toFixed(0)}K`
                        : String(v)
                  }
                  dx={-10}
                />
                <Tooltip content={<ExpenseTooltip />} />
                <Bar
                  dataKey="amount"
                  fill="#EF4444"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                  opacity={0.85}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </>
  );
}
