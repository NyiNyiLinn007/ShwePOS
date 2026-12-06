'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  Store,
  Sparkles,
  Clock,
  Banknote,
  Users,
  AlertTriangle,
  Receipt,
  Building2,
  MessageSquare,
} from '@/components/ui/Icons';

export interface PlatformOverviewData {
  kpis: {
    totalStores: number;
    activePaidStores: number;
    trialingStores: number;
    freeStores: number;
    pastDueOrExpiredStores: number;
    suspendedStores: number;
    expiringIn7Days: number;
    pendingSlips: number;
    newFeedbacks?: number;
    totalUsers: number;
    monthlyRevenueMmk: number;
  };
  planDistribution: Array<{
    code: string;
    nameEn: string;
    nameMm: string;
    count: number;
  }>;
  expiringStores: Array<{
    id: string;
    name: string;
    slug: string;
    planCode: string;
    effectiveStatus: string;
    expiresAt: string;
    ownerName: string;
    ownerEmail: string;
  }>;
  recentStores: Array<{
    id: string;
    name: string;
    slug: string;
    businessType: string;
    planCode: string;
    effectivePlanCode: string;
    effectiveStatus: string;
    isActive: boolean;
    ownerName: string;
    ownerEmail: string;
    createdAt: string;
  }>;
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'badge-success';
    case 'TRIALING':
      return 'badge-primary';
    case 'PAST_DUE':
      return 'badge-warning';
    case 'SUSPENDED':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

interface AdminOverviewTabProps {
  overview: PlatformOverviewData;
  onJumpToStores: (search?: string) => void;
  onJumpToFeedback: () => void;
}

export function AdminOverviewTab({ overview, onJumpToStores, onJumpToFeedback }: AdminOverviewTabProps) {
  const { language, t } = useI18n();
  const { kpis, planDistribution, expiringStores, recentStores } = overview;
  const maxDistCount = Math.max(1, ...planDistribution.map((p) => p.count));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      {/* KPI Cards */}
      <div
        className="stats-grid"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}
      >
        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
            <Store size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('Total Stores', 'စုစုပေါင်း ဆိုင်များ')}</div>
            <div className="stat-value">{kpis.totalStores.toLocaleString()}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {kpis.freeStores} {t('Free', 'အခမဲ့')} • {kpis.suspendedStores} {t('Suspended', 'ရပ်ဆိုင်း')}
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'var(--success-light)', color: 'var(--success)' }}>
            <Sparkles size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('Active Paid', 'Paid သုံးစွဲနေဆဲ')}</div>
            <div className="stat-value">{kpis.activePaidStores.toLocaleString()}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {kpis.trialingStores} {t('in Trial', 'အစမ်းသုံး')}
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
            <Banknote size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('Monthly SaaS Revenue', 'ယခုလ SaaS ဝင်ငွေ')}</div>
            <div className="stat-value">{formatCurrency(kpis.monthlyRevenueMmk)}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {kpis.pendingSlips} {t('pending slips', 'စစ်ဆေးရန် slip')}
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'var(--warning-light)', color: 'var(--warning)' }}>
            <Clock size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('Expiring in 7 Days', '၇ ရက်အတွင်း ကုန်မည့်ဆိုင်')}</div>
            <div className="stat-value">{kpis.expiringIn7Days.toLocaleString()}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {kpis.pastDueOrExpiredStores} {t('past due / expired', 'သက်တမ်းကုန်')}
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
            <Users size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('Total Platform Users', 'စုစုပေါင်း အသုံးပြုသူ')}</div>
            <div className="stat-value">{kpis.totalUsers.toLocaleString()}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {t('Across all stores', 'ဆိုင်အားလုံးပေါင်း')}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="stat-card"
          onClick={onJumpToFeedback}
          style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
        >
          <div className="stat-icon" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
            <MessageSquare size={20} strokeWidth={1.75} />
          </div>
          <div className="stat-content">
            <div className="stat-label">{t('New Feedbacks', 'အကြံပြုစာအသစ်')}</div>
            <div className="stat-value">{(kpis.newFeedbacks ?? 0).toLocaleString()}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {t('Open owner suggestions', 'ဆိုင်ပိုင်ရှင် အကြံပြုချက်များ')}
            </div>
          </div>
        </button>
      </div>

      {/* Distribution + Expiring Soon */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 'var(--space-lg)',
        }}
      >
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-md)' }}>
            <Building2 size={17} strokeWidth={1.75} />
            {t('Effective Plan Distribution', 'Plan အလိုက် ဆိုင်အရေအတွက်')}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {planDistribution.map((item) => {
              const pct = Math.round((item.count / maxDistCount) * 100);
              return (
                <div key={item.code}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 'var(--text-sm)',
                      marginBottom: 4,
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>
                      {language === 'mm' ? item.nameMm : item.nameEn}{' '}
                      <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                        ({item.code})
                      </span>
                    </span>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {item.count.toLocaleString()}
                    </strong>
                  </div>
                  <div
                    style={{
                      height: 8,
                      borderRadius: 999,
                      background: 'var(--bg-tertiary)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background:
                          item.code !== 'FREE'
                            ? 'var(--primary)'
                            : 'var(--text-muted)',
                        borderRadius: 999,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-md)' }}>
            <AlertTriangle size={17} strokeWidth={1.75} style={{ color: 'var(--warning)' }} />
            {t('Expiring Within 7 Days', '၇ ရက်အတွင်း သက်တမ်းကုန်မည့်ဆိုင်များ')}
          </h3>
          {expiringStores.length === 0 ? (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              {t('No stores expiring in the next 7 days.', 'လာမည့် ၇ ရက်အတွင်း သက်တမ်းကုန်မည့်ဆိုင် မရှိပါ။')}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {expiringStores.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{s.name}</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      {s.ownerEmail} • {formatDate(s.expiresAt)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span className={`badge ${getStatusBadgeClass(s.effectiveStatus)}`}>
                      {s.planCode}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onJumpToStores(s.name)}
                    >
                      {t('Manage', 'စီမံ')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Stores */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 'var(--space-md)',
          }}
        >
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Receipt size={17} strokeWidth={1.75} />
            {t('Recent Registered Stores', 'နောက်ဆုံး မှတ်ပုံတင်ထားသော ဆိုင်များ')}
          </h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onJumpToStores()}
          >
            {t('View All Stores', 'ဆိုင်အားလုံး ကြည့်မည်')}
          </button>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{t('Store', 'ဆိုင်အမည်')}</th>
                <th>{t('Owner', 'ပိုင်ရှင်')}</th>
                <th>{t('Plan', 'အစီအစဉ်')}</th>
                <th>{t('Status', 'အခြေအနေ')}</th>
                <th>{t('Created', 'ဖွင့်လှစ်ရက်')}</th>
              </tr>
            </thead>
            <tbody>
              {recentStores.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{s.name}</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{s.slug}</div>
                  </td>
                  <td>
                    <div>{s.ownerName}</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{s.ownerEmail}</div>
                  </td>
                  <td>
                    <span className="badge badge-neutral">{s.effectivePlanCode}</span>
                  </td>
                  <td>
                    <span className={`badge ${getStatusBadgeClass(s.effectiveStatus)}`}>
                      {s.effectiveStatus}
                    </span>
                  </td>
                  <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 'var(--text-xs)' }}>
                    {formatDate(s.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
