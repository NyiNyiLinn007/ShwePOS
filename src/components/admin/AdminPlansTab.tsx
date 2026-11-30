'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency } from '@/lib/utils';
import {
  PLAN_FEATURE_DEFINITIONS,
  QUOTA_DEFINITIONS,
  isUnlimitedQuota,
  type PlanConfigDTO,
  type QuotaKey,
} from '@/lib/planHelpers';
import type { PlanFeatureFlags, PlanFeatureKey } from '@/lib/permissions';
import { Check, Eye, Sparkles } from '@/components/ui/Icons';

interface AdminPlansTabProps {
  initialPlans: PlanConfigDTO[];
  onPlansUpdated: (plans: PlanConfigDTO[]) => void;
}

export function AdminPlansTab({ initialPlans, onPlansUpdated }: AdminPlansTabProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [plans, setPlans] = useState<PlanConfigDTO[]>(initialPlans);
  const [selectedCode, setSelectedCode] = useState<string>(initialPlans[0]?.code ?? 'FREE');
  const [quotaDrafts, setQuotaDrafts] = useState<Partial<Record<QuotaKey, string>>>({});
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // Sync local editor state when parent refreshes plan configs from server (L-6)
  useEffect(() => {
    setPlans(initialPlans);
    setQuotaDrafts({});
  }, [initialPlans]);

  const activePlan = plans.find((p) => p.code === selectedCode) ?? plans[0];

  function updateLocalField<K extends keyof PlanConfigDTO>(key: K, value: PlanConfigDTO[K]) {
    setPlans((prev) =>
      prev.map((p) => (p.code === selectedCode ? { ...p, [key]: value } : p))
    );
  }

  function updateQuota(key: QuotaKey, value: number) {
    updateLocalField(key, value);
  }

  function toggleFeature(key: PlanFeatureKey, checked: boolean) {
    if (!activePlan) return;
    const nextFeatures: PlanFeatureFlags = {
      ...activePlan.features,
      [key]: checked,
    };
    updateLocalField('features', nextFeatures);
  }

  function setAllFeatures(enabled: boolean) {
    if (!activePlan) return;
    const nextFeatures = { ...activePlan.features };
    for (const def of PLAN_FEATURE_DEFINITIONS) {
      nextFeatures[def.key] = enabled;
    }
    updateLocalField('features', nextFeatures);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/plans/${encodeURIComponent(activePlan.code)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nameEn: activePlan.nameEn,
          nameMm: activePlan.nameMm,
          descriptionEn: activePlan.descriptionEn ?? '',
          descriptionMm: activePlan.descriptionMm ?? '',
          badgeTextEn: activePlan.badgeTextEn ?? '',
          badgeTextMm: activePlan.badgeTextMm ?? '',
          monthlyPriceMmk: activePlan.code === 'FREE' ? 0 : Number(activePlan.monthlyPriceMmk) || 0,
          yearlyPriceMmk: activePlan.code === 'FREE' ? 0 : Number(activePlan.yearlyPriceMmk) || 0,
          sortOrder: Number(activePlan.sortOrder) || 0,
          isPublic: activePlan.isPublic,
          isActive: activePlan.isActive,
          maxProducts: isUnlimitedQuota(activePlan.maxProducts) ? -1 : Math.max(1, activePlan.maxProducts),
          maxUsers: isUnlimitedQuota(activePlan.maxUsers) ? -1 : Math.max(1, activePlan.maxUsers),
          maxMonthlySales: isUnlimitedQuota(activePlan.maxMonthlySales)
            ? -1
            : Math.max(1, activePlan.maxMonthlySales),
          maxStores: isUnlimitedQuota(activePlan.maxStores) ? -1 : Math.max(1, activePlan.maxStores),
          reportHistoryDays: isUnlimitedQuota(activePlan.reportHistoryDays)
            ? -1
            : Math.max(1, activePlan.reportHistoryDays),
          features: activePlan.features,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to save plan', 'Plan သိမ်းဆည်းမရပါ'), 'error');
        return;
      }
      const nextList = plans.map((p) => (p.code === json.code ? (json as PlanConfigDTO) : p));
      setPlans(nextList);
      onPlansUpdated(nextList);
      addToast(
        t(
          `Saved ${json.code} plan configuration`,
          `${json.code} Plan ပြင်ဆင်ချက်များ သိမ်းဆည်းပြီးပါပြီ`
        ),
        'success'
      );
    } catch {
      addToast(t('Network error while saving plan', 'Plan သိမ်းဆည်းစဉ် ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!activePlan) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      {/* Plan Tier Selector + Preview Toggle */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {plans.map((plan) => (
            <button
              key={plan.code}
              type="button"
              className={`btn btn-sm ${selectedCode === plan.code ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setSelectedCode(plan.code);
                setQuotaDrafts({});
              }}
            >
              {plan.code} — {language === 'mm' ? plan.nameMm : plan.nameEn}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowPreview((v) => !v)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Eye size={14} />
          {showPreview
            ? t('Hide Live Preview', 'အကြိုကြည့်ရှုမှု ပိတ်မည်')
            : t('Preview Pricing Card', 'Pricing Card အကြိုကြည့်မည်')}
        </button>
      </div>

      {showPreview && (
        <div
          className="glass-card"
          style={{
            padding: 'var(--space-lg)',
            border: '2px solid var(--primary)',
            maxWidth: 360,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="heading-4">
              {language === 'mm' ? activePlan.nameMm : activePlan.nameEn}
            </h3>
            {(activePlan.badgeTextEn || activePlan.badgeTextMm) && (
              <span className="badge badge-primary">
                {language === 'mm'
                  ? activePlan.badgeTextMm || activePlan.badgeTextEn
                  : activePlan.badgeTextEn || activePlan.badgeTextMm}
              </span>
            )}
          </div>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
            {language === 'mm'
              ? activePlan.descriptionMm || activePlan.descriptionEn
              : activePlan.descriptionEn || activePlan.descriptionMm}
          </p>
          <div style={{ marginTop: 12, fontSize: '1.4rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {activePlan.monthlyPriceMmk <= 0
              ? t('Free', 'အခမဲ့')
              : `${formatCurrency(activePlan.monthlyPriceMmk)} / ${t('mo', 'လ')}`}
          </div>
          {activePlan.yearlyPriceMmk > 0 && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {t('Yearly', 'နှစ်စဉ်')}: {formatCurrency(activePlan.yearlyPriceMmk)}
            </div>
          )}
        </div>
      )}

      {/* Editable Form */}
      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        {/* Identity & Pricing */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-md)' }}>
            <Sparkles size={17} style={{ color: 'var(--primary)' }} />
            {t('Plan Identity & Pricing', 'Plan အမည်နှင့် ဈေးနှုန်း')} ({activePlan.code})
          </h3>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            <div className="input-group">
              <label className="input-label">{t('Name (English)', 'အမည် (အင်္ဂလိပ်)')}</label>
              <input
                type="text"
                className="input"
                value={activePlan.nameEn}
                onChange={(e) => updateLocalField('nameEn', e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Name (Myanmar)', 'အမည် (မြန်မာ)')}</label>
              <input
                type="text"
                className="input"
                value={activePlan.nameMm}
                onChange={(e) => updateLocalField('nameMm', e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Monthly Price (MMK)', 'လစဉ်ကြေး (ကျပ်)')}</label>
              <input
                type="number"
                min={0}
                step={500}
                className="input"
                disabled={activePlan.code === 'FREE'}
                style={{ fontFamily: 'var(--font-mono)' }}
                value={activePlan.code === 'FREE' ? 0 : activePlan.monthlyPriceMmk}
                onChange={(e) => updateLocalField('monthlyPriceMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Yearly Price (MMK)', 'နှစ်စဉ်ကြေး (ကျပ်)')}</label>
              <input
                type="number"
                min={0}
                step={1000}
                className="input"
                disabled={activePlan.code === 'FREE'}
                style={{ fontFamily: 'var(--font-mono)' }}
                value={activePlan.code === 'FREE' ? 0 : activePlan.yearlyPriceMmk}
                onChange={(e) => updateLocalField('yearlyPriceMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Badge (English)', 'တံဆိပ်စာသား (EN)')}</label>
              <input
                type="text"
                className="input"
                value={activePlan.badgeTextEn ?? ''}
                onChange={(e) => updateLocalField('badgeTextEn', e.target.value || null)}
                placeholder="Most Popular"
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Badge (Myanmar)', 'တံဆိပ်စာသား (MM)')}</label>
              <input
                type="text"
                className="input"
                value={activePlan.badgeTextMm ?? ''}
                onChange={(e) => updateLocalField('badgeTextMm', e.target.value || null)}
                placeholder="လူကြိုက်အများဆုံး"
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Description (English)', 'ဖော်ပြချက် (EN)')}</label>
              <input
                type="text"
                className="input"
                value={activePlan.descriptionEn ?? ''}
                onChange={(e) => updateLocalField('descriptionEn', e.target.value || null)}
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Description (Myanmar)', 'ဖော်ပြချက် (MM)')}</label>
              <input
                type="text"
                className="input"
                value={activePlan.descriptionMm ?? ''}
                onChange={(e) => updateLocalField('descriptionMm', e.target.value || null)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginTop: 'var(--space-md)' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={activePlan.isPublic}
                onChange={(e) => updateLocalField('isPublic', e.target.checked)}
              />
              {t('Show on Public Pricing & Upgrade Modal', 'အများမြင် Pricing နှင့် Upgrade တွင် ပြသမည်')}
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', cursor: activePlan.code === 'FREE' ? 'not-allowed' : 'pointer' }}>
              <input
                type="checkbox"
                checked={activePlan.isActive}
                disabled={activePlan.code === 'FREE'}
                onChange={(e) => updateLocalField('isActive', e.target.checked)}
              />
              {t('Plan Active', 'Plan ဖွင့်ထားမည်')}
            </label>
          </div>
        </div>

        {/* Quota Limits */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 4 }}>
            {t('Usage Quotas', 'အသုံးပြုခွင့် ကန့်သတ်ချက်များ')}
          </h3>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-md)' }}>
            {t(
              'Check Unlimited (-1) or set a positive integer limit. Downgraded stores keep existing records safely.',
              'အကန့်အသတ်မရှိ (-1) ရွေးနိုင်သည် သို့မဟုတ် အရေအတွက်ကန့်သတ်နိုင်သည်။ Plan လျော့သွားပါက ရှိပြီးသားဒေတာများ မပျောက်ပါ။'
            )}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            {QUOTA_DEFINITIONS.map((q) => {
              const val = activePlan[q.key];
              const unlimited = isUnlimitedQuota(val);
              return (
                <div
                  key={q.key}
                  style={{
                    padding: 'var(--space-md)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                      {language === 'mm' ? q.labelMm : q.labelEn}
                    </span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 'var(--text-xs)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={unlimited}
                        onChange={(e) => {
                          setQuotaDrafts((prev) => {
                            const next = { ...prev };
                            delete next[q.key];
                            return next;
                          });
                          updateQuota(q.key, e.target.checked ? -1 : 100);
                        }}
                      />
                      {t('Unlimited', 'အကန့်အသတ်မရှိ')}
                    </label>
                  </div>
                  <input
                    type="number"
                    min={1}
                    className="input"
                    disabled={unlimited}
                    value={unlimited ? '' : (quotaDrafts[q.key] ?? String(val))}
                    placeholder={unlimited ? t('Unlimited (-1)', 'အကန့်အသတ်မရှိ (-1)') : ''}
                    style={{ fontFamily: 'var(--font-mono)' }}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setQuotaDrafts((prev) => ({ ...prev, [q.key]: raw }));
                      const parsed = Number.parseInt(raw, 10);
                      if (Number.isFinite(parsed) && parsed >= 1) {
                        updateQuota(q.key, parsed);
                      }
                    }}
                    onBlur={() => {
                      const raw = quotaDrafts[q.key];
                      if (raw !== undefined) {
                        const parsed = Number.parseInt(raw, 10);
                        updateQuota(q.key, Number.isFinite(parsed) && parsed >= 1 ? parsed : Math.max(1, val > 0 ? val : 1));
                        setQuotaDrafts((prev) => {
                          const next = { ...prev };
                          delete next[q.key];
                          return next;
                        });
                      }
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* 13 Feature Flags */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 'var(--space-md)',
            }}
          >
            <div>
              <h3 className="heading-4">
                {t('Feature Flags & Modules (13)', 'ဖွင့်/ပိတ် လုပ်ဆောင်ချက်များ (၁၃ ခု)')}
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                {t(
                  'Changes take effect immediately across all stores on this plan.',
                  'သိမ်းဆည်းပြီးသည်နှင့် ဤ Plan သုံးနေသော ဆိုင်အားလုံးတွင် ချက်ချင်း အကျိုးသက်ရောက်ပါမည်။'
                )}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAllFeatures(true)}
              >
                {t('Enable All', 'အားလုံး ဖွင့်မည်')}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAllFeatures(false)}
              >
                {t('Disable All', 'အားလုံး ပိတ်မည်')}
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 'var(--space-sm)',
            }}
          >
            {PLAN_FEATURE_DEFINITIONS.map((feat) => {
              const checked = Boolean(activePlan.features[feat.key]);
              return (
                <label
                  key={feat.key}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: checked
                      ? '1px solid color-mix(in srgb, var(--primary) 50%, var(--border-default))'
                      : '1px solid var(--border-subtle)',
                    background: checked
                      ? 'color-mix(in srgb, var(--primary) 6%, var(--bg-secondary))'
                      : 'var(--bg-tertiary)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => toggleFeature(feat.key, e.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                      {language === 'mm' ? feat.labelMm : feat.labelEn}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                      {language === 'mm' ? feat.descriptionMm : feat.descriptionEn}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Check size={16} />
            {saving
              ? t('Saving Plan...', 'Plan သိမ်းနေသည်...')
              : t(`Save ${activePlan.code} Plan`, `${activePlan.code} Plan သိမ်းမည်`)}
          </button>
        </div>
      </form>
    </div>
  );
}
