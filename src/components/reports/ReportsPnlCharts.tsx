'use client';

import React from 'react';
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
import { formatCurrency } from '@/lib/utils';
import {
  type ReportData,
  PAYMENT_COLORS,
  PAYMENT_LABELS,
  CATEGORY_COLORS,
  formatShortDate,
  formatCompact,
} from '@/components/reports/reportUtils';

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

interface ReportsPnlChartsProps {
  data: ReportData;
}

export function ReportsPnlCharts({ data }: ReportsPnlChartsProps) {
  const { language, t } = useI18n();

  const pieData = data.paymentBreakdown.map((p) => ({
    name: PAYMENT_LABELS[p.method]?.[language] || p.method,
    value: p.amount,
    count: p.count,
  }));

  const catData = data.categoryBreakdown.map((c) => ({
    name: language === 'mm' && c.nameMm ? c.nameMm : c.name,
    revenue: c.revenue,
    count: c.count,
  }));

  const hourlyData = data.hourlyDistribution.filter(
    (h) => (h.hour >= 6 && h.hour <= 22) || h.revenue > 0 || h.count > 0
  );

  return (
    <>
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
                    {pieData.map((_, index) => {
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
    </>
  );
}
