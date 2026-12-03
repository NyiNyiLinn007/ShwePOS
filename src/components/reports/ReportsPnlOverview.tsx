'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import {
  BarChart3,
  Banknote,
  TrendingUp,
  Wallet,
  DollarSign,
  Receipt,
  Info,
} from '@/components/ui/Icons';
import { ReportsPnlCharts } from '@/components/reports/ReportsPnlCharts';
import type { ReportData } from '@/components/reports/reportUtils';

interface ReportsPnlOverviewProps {
  data: ReportData | null;
  loading: boolean;
  canViewCostAndProfit: boolean;
  currentPlanCode: string;
}

export function ReportsPnlOverview({
  data,
  loading,
  canViewCostAndProfit,
  currentPlanCode,
}: ReportsPnlOverviewProps) {
  const { language, t } = useI18n();

  return (
    <>
      {data?.planLimit?.wasClamped && (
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

      {loading ? (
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

          <ReportsPnlCharts data={data} />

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
      )}
    </>
  );
}
