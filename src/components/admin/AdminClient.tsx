'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import type { PlanConfigDTO, PlatformConfigDTO } from '@/lib/planHelpers';
import {
  BarChart3,
  MessageSquare,
  Receipt,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
} from '@/components/ui/Icons';
import { AdminOverviewTab, type PlatformOverviewData } from '@/components/admin/AdminOverviewTab';
import { AdminPlansTab } from '@/components/admin/AdminPlansTab';
import { AdminPlatformConfigTab } from '@/components/admin/AdminPlatformConfigTab';
import { AdminStoresTab } from '@/components/admin/AdminStoresTab';
import { AdminAuditLogsTab } from '@/components/admin/AdminAuditLogsTab';
import { AdminSlipsTab } from '@/components/admin/AdminSlipsTab';
import { AdminVouchersTab } from '@/components/admin/AdminVouchersTab';
import { AdminFeedbackTab } from '@/components/admin/AdminFeedbackTab';

type AdminTab = 'overview' | 'slips' | 'feedback' | 'vouchers' | 'plans' | 'platform' | 'stores' | 'audit';

interface AdminClientProps {
  initialOverview: PlatformOverviewData;
  initialPlans: PlanConfigDTO[];
  initialPlatformConfig: PlatformConfigDTO;
}

export function AdminClient({
  initialOverview,
  initialPlans,
  initialPlatformConfig,
}: AdminClientProps) {
  const router = useRouter();
  const { t } = useI18n();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<PlatformOverviewData>(initialOverview);
  const [plans, setPlans] = useState<PlanConfigDTO[]>(initialPlans);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigDTO>(initialPlatformConfig);
  const [storeSearchSeed, setStoreSearchSeed] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function refreshOverview() {
    setRefreshing(true);
    try {
      const [ovRes, plRes, cfgRes] = await Promise.all([
        fetch('/api/admin/overview', { cache: 'no-store' }),
        fetch('/api/admin/plans', { cache: 'no-store' }),
        fetch('/api/admin/platform-config', { cache: 'no-store' }),
      ]);
      if (ovRes.ok) setOverview(await ovRes.json());
      if (plRes.ok) setPlans(await plRes.json());
      if (cfgRes.ok) setPlatformConfig(await cfgRes.json());
      router.refresh();
    } catch {
      addToast(t('Failed to refresh platform data', 'ပလက်ဖောင်းဒေတာ ပြန်ဖတ်မရပါ'), 'error');
    } finally {
      setRefreshing(false);
    }
  }

  const tabs: Array<{ key: AdminTab; en: string; mm: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'overview', en: 'Overview', mm: 'အကျဉ်းချုပ်', icon: <BarChart3 size={15} /> },
    {
      key: 'slips',
      en: 'Payment Slips',
      mm: 'ငွေလွှဲ Slip များ',
      icon: <Receipt size={15} />,
      badge: overview.kpis.pendingSlips > 0 ? overview.kpis.pendingSlips : undefined,
    },
    {
      key: 'feedback',
      en: 'Feedback',
      mm: 'အကြံပြုစာများ',
      icon: <MessageSquare size={15} />,
      badge: (overview.kpis.newFeedbacks ?? 0) > 0 ? overview.kpis.newFeedbacks : undefined,
    },
    { key: 'vouchers', en: 'Vouchers', mm: 'Voucher များ', icon: <Tag size={15} /> },
    { key: 'plans', en: 'Plan Setup Form', mm: 'Plan ပြင်ဆင်ရန်', icon: <Sparkles size={15} /> },
    { key: 'platform', en: 'Platform & Payment QR', mm: 'ပလက်ဖောင်းနှင့် QR', icon: <Settings size={15} /> },
    { key: 'stores', en: 'Stores Directory', mm: 'ဆိုင်များစာရင်း', icon: <Store size={15} /> },
    { key: 'audit', en: 'Platform Audit Logs', mm: 'စစ်ဆေးရေးမှတ်တမ်း', icon: <ShieldCheck size={15} /> },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Shield size={22} strokeWidth={1.75} style={{ color: 'var(--primary)' }} />
            {t('Platform Super Admin Console', 'ပလက်ဖောင်း Super Admin စီမံခန့်ခွဲမှု')}
          </h1>
          <p className="page-subtitle mm-text">
            {t(
              'Configure subscription plans, quotas, feature flags, KBZPay/WavePay QR, and manage tenant stores.',
              'Plan ဈေးနှုန်းများ၊ ကန့်သတ်ချက်များ၊ ဖွင့်/ပိတ်လုပ်ဆောင်ချက်များ၊ KBZPay/WavePay QR နှင့် ဆိုင်အားလုံးကို စီမံပါ။'
            )}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={refreshing}
          onClick={() => void refreshOverview()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : undefined} />
          {t('Refresh', 'ပြန်ဖတ်မည်')}
        </button>
      </div>

      <div className="page-body">
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 'var(--space-lg)',
            paddingBottom: 'var(--space-sm)',
            borderBottom: '1px solid var(--border-default)',
          }}
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`btn btn-sm ${activeTab === tab.key ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab(tab.key)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {tab.icon}
              {t(tab.en, tab.mm)}
              {tab.badge ? (
                <span className="badge badge-danger" style={{ fontSize: 10, padding: '1px 6px' }}>
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <AdminOverviewTab
            overview={overview}
            onJumpToStores={(search) => {
              setStoreSearchSeed(search ?? '');
              setActiveTab('stores');
            }}
            onJumpToFeedback={() => setActiveTab('feedback')}
          />
        )}

        {activeTab === 'slips' && <AdminSlipsTab onSlipReviewed={() => void refreshOverview()} />}

        {activeTab === 'feedback' && <AdminFeedbackTab onFeedbackUpdated={() => void refreshOverview()} />}

        {activeTab === 'vouchers' && <AdminVouchersTab plans={plans} />}

        {activeTab === 'plans' && (
          <AdminPlansTab
            initialPlans={plans}
            onPlansUpdated={(updated) => {
              setPlans(updated);
              void refreshOverview();
            }}
          />
        )}

        {activeTab === 'platform' && (
          <AdminPlatformConfigTab
            initialConfig={platformConfig}
            plans={plans}
            onConfigUpdated={(updated) => {
              setPlatformConfig(updated);
              router.refresh();
            }}
          />
        )}

        {activeTab === 'stores' && (
          <AdminStoresTab
            plans={plans}
            initialSearch={storeSearchSeed}
            onStoreMutated={() => void refreshOverview()}
          />
        )}

        {activeTab === 'audit' && <AdminAuditLogsTab />}
      </div>
    </>
  );
}
