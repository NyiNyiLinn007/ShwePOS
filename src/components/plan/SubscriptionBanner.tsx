'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import type { ActiveStoreContext } from '@/lib/tenantContext';
import { getRemainingDays } from '@/lib/planHelpers';
import { AlertTriangle, Info, Package, Sparkles, Trash2, X } from '@/components/ui/Icons';
import { UpgradePlansModal } from '@/components/plan/UpgradePlansModal';

interface SubscriptionBannerProps {
  activeStore: ActiveStoreContext;
  announcement?: {
    en: string | null;
    mm: string | null;
  };
  maintenanceMode?: boolean;
  isPlatformAdmin?: boolean;
}

export function SubscriptionBanner({
  activeStore,
  announcement,
  maintenanceMode = false,
  isPlatformAdmin = false,
}: SubscriptionBannerProps) {
  const router = useRouter();
  const { language, t } = useI18n();
  const { addToast } = useToast();
  const [showPlans, setShowPlans] = useState(false);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [demoCleared, setDemoCleared] = useState(false);

  const announcementText =
    language === 'mm'
      ? announcement?.mm || announcement?.en
      : announcement?.en || announcement?.mm;

  const trialDaysLeft =
    activeStore.subscriptionStatus === 'TRIALING'
      ? getRemainingDays(activeStore.trialEndsAt)
      : null;

  const graceDaysLeft =
    activeStore.subscriptionStatus === 'PAST_DUE'
      ? getRemainingDays(activeStore.graceEndsAt)
      : null;

  const showTrial = activeStore.subscriptionStatus === 'TRIALING' && trialDaysLeft !== null;
  const showPastDue = activeStore.subscriptionStatus === 'PAST_DUE';
  const showExpired =
    activeStore.subscriptionStatus === 'EXPIRED' && activeStore.effectivePlanCode === 'FREE';
  const showDemoClear = activeStore.isOwner && activeStore.hasDemoData && !demoCleared;

  const hasAnnouncement = Boolean(announcementText && !dismissedAnnouncement);
  if (
    !maintenanceMode &&
    !hasAnnouncement &&
    !showTrial &&
    !showPastDue &&
    !showExpired &&
    !showDemoClear
  ) {
    return null;
  }

  async function handleClearDemo() {
    setClearingDemo(true);
    try {
      const res = await fetch('/api/onboarding/demo-data', { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to clear sample data', 'နမူနာဒေတာ ဖျက်မရပါ'), 'error');
        return;
      }
      setDemoCleared(true);
      addToast(
        t(
          'Sample demo products cleared! Your store is ready for real inventory.',
          'နမူနာဒေတာများ ရှင်းလင်းပြီးပါပြီ! အမှန်တကယ်ကုန်ပစ္စည်းများ ထည့်သွင်းနိုင်ပါပြီ။'
        ),
        'success'
      );
      router.refresh();
    } catch {
      addToast(t('Network error clearing sample data', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setClearingDemo(false);
    }
  }

  return (
    <>
      <div
        className="subscription-banner-stack"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          marginBottom: 'var(--space-md)',
        }}
      >
        {maintenanceMode && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--danger) 12%, var(--bg-secondary))',
              border: '1px solid color-mix(in srgb, var(--danger) 40%, var(--border-default))',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={15} style={{ color: 'var(--danger)', flexShrink: 0 }} />
              <span>
                {isPlatformAdmin
                  ? t(
                      'Platform Maintenance Mode is currently ON. New signups are paused and users see this notice.',
                      'ပလက်ဖောင်း ပြုပြင်ထိန်းသိမ်းမှုမုဒ် (Maintenance Mode) ဖွင့်ထားပါသည်။ ဆိုင်အသစ်မှတ်ပုံတင်ခြင်း ယာယီရပ်ထားပါသည်။'
                    )
                  : t(
                      'ShwePOS is currently undergoing scheduled maintenance. Some actions may be temporarily limited.',
                      'ShwePOS စနစ် ပြုပြင်ထိန်းသိမ်းနေပါသည်။ လုပ်ဆောင်ချက်အချို့ ခေတ္တကန့်သတ်ထားနိုင်ပါသည်။'
                    )}
              </span>
            </div>
            {isPlatformAdmin && (
              <Link
                href="/admin"
                className="btn btn-secondary btn-sm"
                style={{ padding: '4px 10px', fontSize: 'var(--text-xs)' }}
              >
                {t('Admin Settings', 'Admin ဆက်တင်')}
              </Link>
            )}
          </div>
        )}

        {hasAnnouncement && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Info size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
              <span>{announcementText}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setDismissedAnnouncement(true)}
              aria-label={t('Dismiss announcement', 'အသိပေးချက် ပိတ်မည်')}
              style={{ width: 24, height: 24 }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {showTrial && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--primary) 12%, var(--bg-secondary))',
              border: '1px solid color-mix(in srgb, var(--primary) 35%, var(--border-default))',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
              <span>
                {language === 'mm'
                  ? `${activeStore.planCode} အစမ်းသုံးကာလ − ${trialDaysLeft} ရက် ကျန်ပါသေးသည်။`
                  : `${activeStore.planCode} Free Trial — ${trialDaysLeft} day(s) remaining.`}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowPlans(true)}
                style={{ padding: '4px 10px', fontSize: 'var(--text-xs)' }}
              >
                {t('Compare Plans', 'Plan နှိုင်းယှဉ်မည်')}
              </button>
              {activeStore.isOwner && (
                <Link
                  href="/billing"
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px', fontSize: 'var(--text-xs)' }}
                >
                  {t('Upgrade Now', 'အဆင့်မြှင့်မည်')}
                </Link>
              )}
            </div>
          </div>
        )}

        {showPastDue && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--warning) 14%, var(--bg-secondary))',
              border: '1px solid color-mix(in srgb, var(--warning) 40%, var(--border-default))',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={15} style={{ color: 'var(--warning)', flexShrink: 0 }} />
              <span>
                {language === 'mm'
                  ? `သင်၏ ${activeStore.planCode} Plan သက်တမ်းကုန်ဆုံးနေပါသည်${graceDaysLeft !== null ? ` (ယာယီအသုံးပြုခွင့် ${graceDaysLeft} ရက် ကျန်)` : ''}။ ဆက်လက်သုံးစွဲရန် သက်တမ်းတိုးပါ။`
                  : `Your ${activeStore.planCode} subscription is past due${graceDaysLeft !== null ? ` (${graceDaysLeft} grace day(s) left)` : ''}. Renew now to avoid downgrade to Free.`}
              </span>
            </div>
            {activeStore.isOwner && (
              <Link
                href="/billing"
                className="btn btn-primary btn-sm"
                style={{ padding: '4px 10px', fontSize: 'var(--text-xs)' }}
              >
                {t('Renew Plan', 'သက်တမ်းတိုးမည်')}
              </Link>
            )}
          </div>
        )}

        {showExpired && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <span>
                {t(
                  'Your trial or subscription ended. You are now on the Free plan (all existing data is safely preserved).',
                  'သင်၏ အစမ်းသုံးကာလ သို့မဟုတ် Plan သက်တမ်း ကုန်ဆုံးသွားပါပြီ။ လက်ရှိတွင် Free Plan ဖြင့် အသုံးပြုနေပြီး ရှိပြီးသားဒေတာအားလုံး လုံခြုံစွာ ရှိနေပါသည်။'
                )}
              </span>
            </div>
            {activeStore.isOwner && (
              <Link
                href="/billing"
                className="btn btn-primary btn-sm"
                style={{ padding: '4px 10px', fontSize: 'var(--text-xs)' }}
              >
                {t('Upgrade Plan', 'Plan အဆင့်မြှင့်မည်')}
              </Link>
            )}
          </div>
        )}

        {showDemoClear && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: '1px dashed var(--border-default)',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Package size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
              <span>
                {t(
                  'Sample demo products are currently loaded in this store. Clear them anytime when ready to add real stock.',
                  'ဤဆိုင်တွင် နမူနာကုန်ပစ္စည်းများ ထည့်သွင်းထားပါသည်။ အမှန်တကယ်ကုန်ပစ္စည်းများ ထည့်သွင်းရန် အသင့်ဖြစ်ပါက တစ်ချက်တည်း ရှင်းလင်းနိုင်ပါသည်။'
                )}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={clearingDemo}
              onClick={() => void handleClearDemo()}
              style={{ padding: '4px 10px', fontSize: 'var(--text-xs)', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Trash2 size={12} />
              {clearingDemo ? t('Clearing...', 'ရှင်းနေသည်...') : t('Clear Sample Data', 'နမူနာဒေတာ ရှင်းမည်')}
            </button>
          </div>
        )}
      </div>

      <UpgradePlansModal
        open={showPlans}
        onClose={() => setShowPlans(false)}
        currentPlanCode={activeStore.effectivePlanCode}
        canManageBilling={activeStore.isOwner}
      />
    </>
  );
}
