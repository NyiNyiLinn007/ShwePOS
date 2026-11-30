'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import type { PlanFeatureKey } from '@/lib/permissions';
import { getPlanFeatureDefinition } from '@/lib/planHelpers';
import { Lock, Sparkles, ShieldCheck } from '@/components/ui/Icons';
import { UpgradePlansModal } from '@/components/plan/UpgradePlansModal';

interface PlanUpgradeGateProps {
  feature: PlanFeatureKey;
  currentPlanCode: string;
  existingRecordCount?: number;
  existingRecordLabelEn?: string;
  existingRecordLabelMm?: string;
  canManageBilling?: boolean;
  compact?: boolean;
}

export function PlanUpgradeGate({
  feature,
  currentPlanCode,
  existingRecordCount,
  existingRecordLabelEn,
  existingRecordLabelMm,
  canManageBilling = true,
  compact = false,
}: PlanUpgradeGateProps) {
  const { language, t } = useI18n();
  const [showPlans, setShowPlans] = useState(false);
  const def = getPlanFeatureDefinition(feature);

  const featureLabel = language === 'mm' ? def.labelMm : def.labelEn;
  const featureDesc = language === 'mm' ? def.descriptionMm : def.descriptionEn;
  const recordLabel =
    language === 'mm'
      ? existingRecordLabelMm || existingRecordLabelEn || 'မှတ်တမ်း'
      : existingRecordLabelEn || 'record(s)';

  return (
    <>
      <div
        className="glass-card"
        style={{
          padding: compact ? 'var(--space-lg)' : 'clamp(24px, 4vw, 48px)',
          maxWidth: compact ? '100%' : 680,
          margin: compact ? 0 : 'var(--space-xl) auto',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 'var(--space-md)',
        }}
      >
        <div
          style={{
            width: compact ? 44 : 56,
            height: compact ? 44 : 56,
            borderRadius: 'var(--radius-lg)',
            background: 'var(--bg-tertiary)',
            border: '1px solid var(--border-default)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--primary)',
          }}
        >
          <Lock size={compact ? 20 : 26} strokeWidth={1.75} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <span className="badge badge-neutral">
            {t('Current Plan', 'လက်ရှိ Plan')}: {currentPlanCode}
          </span>
          <span className="badge badge-primary">
            <Sparkles size={12} style={{ marginRight: 4 }} />
            {def.recommendedPlan} {t('Feature', 'လုပ်ဆောင်ချက်')}
          </span>
        </div>

        <div>
          <h2 className={compact ? 'heading-4' : 'heading-3'} style={{ marginBottom: 6 }}>
            {featureLabel}
          </h2>
          <p
            style={{
              fontSize: 'var(--text-sm)',
              color: 'var(--text-muted)',
              maxWidth: 500,
              margin: '0 auto',
            }}
          >
            {featureDesc}
          </p>
        </div>

        {typeof existingRecordCount === 'number' && existingRecordCount > 0 && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-subtle)',
              fontSize: 'var(--text-xs)',
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldCheck size={15} style={{ color: 'var(--success)', flexShrink: 0 }} />
            <span>
              {language === 'mm'
                ? `သင်၏ ရှိပြီးသား ${recordLabel} ${existingRecordCount.toLocaleString()} ခုကို လုံခြုံစွာ သိမ်းဆည်းထားပါသည်။ Plan အဆင့်မြှင့်တင်ပါက ချက်ချင်းပြန်လည်အသုံးပြုနိုင်ပါမည်။`
                : `Your ${existingRecordCount.toLocaleString()} existing ${recordLabel} are safely preserved. Upgrade anytime to restore full access.`}
            </span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowPlans(true)}
            style={{ gap: 6 }}
          >
            <Sparkles size={16} />
            {t('Compare Plans & Upgrade', 'Plan များ နှိုင်းယှဉ်ပြီး အဆင့်မြှင့်မည်')}
          </button>
        </div>
      </div>

      <UpgradePlansModal
        open={showPlans}
        onClose={() => setShowPlans(false)}
        currentPlanCode={currentPlanCode}
        highlightPlanCode={def.recommendedPlan}
        canManageBilling={canManageBilling}
      />
    </>
  );
}
