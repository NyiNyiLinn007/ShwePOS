'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { resizeImageToDataUrl } from '@/lib/image';
import type { PlanConfigDTO, PlatformConfigDTO } from '@/lib/planHelpers';
import { Check, Package, QrCode, Settings, Store, Upload, Users, X, ZoomIn } from '@/components/ui/Icons';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';

interface AdminPlatformConfigTabProps {
  initialConfig: PlatformConfigDTO;
  plans: PlanConfigDTO[];
  onConfigUpdated: (config: PlatformConfigDTO) => void;
}

export function AdminPlatformConfigTab({
  initialConfig,
  plans,
  onConfigUpdated,
}: AdminPlatformConfigTabProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [config, setConfig] = useState<PlatformConfigDTO>(initialConfig);
  const [saving, setSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

  // Sync local editor state when parent refreshes platform settings from server (L-6)
  useEffect(() => {
    setConfig(initialConfig);
  }, [initialConfig]);

  function updateField<K extends keyof PlatformConfigDTO>(key: K, value: PlatformConfigDTO[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  async function handleQrUpload(field: 'kbzPayQrImage' | 'wavePayQrImage', file?: File) {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, {
        maxSize: 512,
        mimeType: 'image/webp',
        quality: 0.88,
        maxChars: 450_000,
      });
      updateField(field, dataUrl);
    } catch {
      addToast(t('Failed to process QR image', 'QR ပုံဖတ်မရပါ'), 'error');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/platform-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultTrialPlanCode: config.defaultTrialPlanCode,
          defaultTrialDays: Number(config.defaultTrialDays) || 0,
          gracePeriodDays: Number(config.gracePeriodDays) || 0,
          extraProductPackSize: Math.max(1, Number(config.extraProductPackSize) || 50),
          extraProductMonthlyMmk: Number(config.extraProductMonthlyMmk) || 0,
          extraProductYearlyMmk: Number(config.extraProductYearlyMmk) || 0,
          extraUserMonthlyMmk: Number(config.extraUserMonthlyMmk) || 0,
          extraUserYearlyMmk: Number(config.extraUserYearlyMmk) || 0,
          extraBranchMonthlyMmk: Number(config.extraBranchMonthlyMmk) || 0,
          extraBranchYearlyMmk: Number(config.extraBranchYearlyMmk) || 0,
          kbzPayName: config.kbzPayName ?? '',
          kbzPayPhone: config.kbzPayPhone ?? '',
          kbzPayQrImage: config.kbzPayQrImage ?? '',
          wavePayName: config.wavePayName ?? '',
          wavePayPhone: config.wavePayPhone ?? '',
          wavePayQrImage: config.wavePayQrImage ?? '',
          bankTransferNotes: config.bankTransferNotes ?? '',
          supportPhone: config.supportPhone ?? '',
          supportViber: config.supportViber ?? '',
          supportEmail: config.supportEmail ?? '',
          allowSelfRegistration: config.allowSelfRegistration,
          requireEmailVerification: config.requireEmailVerification,
          maintenanceMode: config.maintenanceMode,
          announcementBannerEn: config.announcementBannerEn ?? '',
          announcementBannerMm: config.announcementBannerMm ?? '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to save platform settings', 'ပလက်ဖောင်းဆက်တင် သိမ်းမရပါ'), 'error');
        return;
      }
      setConfig(json as PlatformConfigDTO);
      onConfigUpdated(json as PlatformConfigDTO);
      addToast(
        t('Platform settings saved successfully', 'ပလက်ဖောင်းဆက်တင်များ သိမ်းဆည်းပြီးပါပြီ'),
        'success'
      );
    } catch {
      addToast(t('Network error while saving settings', 'ဆက်တင်သိမ်းစဉ် ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        {/* Trial & Registration Policy */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-md)' }}>
            <Settings size={17} strokeWidth={1.75} />
            {t('Trial, Grace Period & Registration Policy', 'အစမ်းသုံးကာလနှင့် အကောင့်ဖွင့်မှု စည်းမျဉ်းများ')}
          </h3>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            <div className="input-group">
              <label className="input-label">{t('Default Trial Plan', 'အစမ်းသုံး Plan')}</label>
              <select
                className="input"
                value={config.defaultTrialPlanCode}
                onChange={(e) => updateField('defaultTrialPlanCode', e.target.value)}
              >
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} ({p.nameEn})
                  </option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label className="input-label">{t('Default Trial Days', 'အစမ်းသုံး ရက်အရေအတွက်')}</label>
              <input
                type="number"
                min={0}
                max={365}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.defaultTrialDays}
                onChange={(e) => updateField('defaultTrialDays', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Grace Period Days (Past Due)', 'သက်တမ်းလွန် ယာယီရက် (Grace Days)')}</label>
              <input
                type="number"
                min={0}
                max={90}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.gracePeriodDays}
                onChange={(e) => updateField('gracePeriodDays', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 'var(--space-md)' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.allowSelfRegistration}
                onChange={(e) => updateField('allowSelfRegistration', e.target.checked)}
              />
              {t('Allow Public Self-Registration (/register)', 'အများပြည်သူ အကောင့်အသစ် ဖွင့်ခွင့်ပြုမည်')}
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.requireEmailVerification}
                onChange={(e) => updateField('requireEmailVerification', e.target.checked)}
              />
              {t('Require Email OTP Verification', 'Email OTP အတည်ပြုချက် လိုအပ်မည်')}
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.maintenanceMode}
                onChange={(e) => updateField('maintenanceMode', e.target.checked)}
              />
              {t('Maintenance Mode Banner', 'ပြုပြင်ထိန်းသိမ်းမှု မုဒ်')}
            </label>
          </div>
        </div>

        {/* Extra Product, User & Branch Add-On Pricing */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-xs)' }}>
            <Users size={17} strokeWidth={1.75} />
            {t('Per-Product, Per-User & Per-Branch Add-On Pricing (MMK)', 'ကုန်ပစ္စည်း၊ ဝန်ထမ်းနှင့် ဆိုင်ခွဲ ထပ်တိုး ဈေးနှုန်းများ (ကျပ်)')}
          </h3>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-md)' }}>
            {t(
              'Paid Plan (PRO) stores can expand active products, staff accounts, or store branches at these rates.',
              'Paid Plan (PRO) ဆိုင်များအတွက် ကုန်ပစ္စည်းအထုပ်၊ ဝန်ထမ်းတစ်ဦးထပ်တိုးခနှင့် ဆိုင်ခွဲတစ်ခုထပ်တိုးခ ဈေးနှုန်းများ သတ်မှတ်ပါ။'
            )}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Package size={13} />
                {t('Product Pack Size (Items)', 'ကုန်ပစ္စည်း ၁ ထုပ် အရေအတွက်')}
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                step={10}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraProductPackSize}
                onChange={(e) => updateField('extraProductPackSize', Math.max(1, Number(e.target.value) || 50))}
              />
            </div>

            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Package size={13} />
                {t('Extra Products — Monthly (MMK)', 'ကုန်ပစ္စည်း +၁ ထုပ် (လစဉ် ကျပ်)')}
              </label>
              <input
                type="number"
                min={0}
                step={500}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraProductMonthlyMmk}
                onChange={(e) => updateField('extraProductMonthlyMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Package size={13} />
                {t('Extra Products — Yearly (MMK)', 'ကုန်ပစ္စည်း +၁ ထုပ် (နှစ်စဉ် ကျပ်)')}
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraProductYearlyMmk}
                onChange={(e) => updateField('extraProductYearlyMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Extra User — Monthly (MMK)', 'ဝန်ထမ်း +၁ ဦး (လစဉ် ကျပ်)')}</label>
              <input
                type="number"
                min={0}
                step={500}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraUserMonthlyMmk}
                onChange={(e) => updateField('extraUserMonthlyMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label">{t('Extra User — Yearly (MMK)', 'ဝန်ထမ်း +၁ ဦး (နှစ်စဉ် ကျပ်)')}</label>
              <input
                type="number"
                min={0}
                step={1000}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraUserYearlyMmk}
                onChange={(e) => updateField('extraUserYearlyMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Store size={13} />
                {t('Extra Branch — Monthly (MMK)', 'ဆိုင်ခွဲ +၁ ခု (လစဉ် ကျပ်)')}
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraBranchMonthlyMmk}
                onChange={(e) => updateField('extraBranchMonthlyMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="input-group">
              <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Store size={13} />
                {t('Extra Branch — Yearly (MMK)', 'ဆိုင်ခွဲ +၁ ခု (နှစ်စဉ် ကျပ်)')}
              </label>
              <input
                type="number"
                min={0}
                step={5000}
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                value={config.extraBranchYearlyMmk}
                onChange={(e) => updateField('extraBranchYearlyMmk', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>
        </div>

        {/* KBZPay & WavePay Billing QR Setup */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-md)' }}>
            <QrCode size={17} strokeWidth={1.75} />
            {t('Subscription Payment Accounts (KBZPay / WavePay)', 'ငွေပေးချေမှု အကောင့်နှင့် QR (KBZPay / WavePay)')}
          </h3>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 'var(--space-lg)',
            }}
          >
            {/* KBZPay */}
            <div
              style={{
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-tertiary)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-sm)',
              }}
            >
              <strong style={{ fontSize: 'var(--text-sm)' }}>KBZPay</strong>
              <div className="input-group">
                <label className="input-label">{t('Account Name', 'အကောင့်အမည်')}</label>
                <input
                  type="text"
                  className="input"
                  value={config.kbzPayName ?? ''}
                  onChange={(e) => updateField('kbzPayName', e.target.value || null)}
                  placeholder="ShwePOS Official"
                />
              </div>
              <div className="input-group">
                <label className="input-label">{t('Phone Number', 'ဖုန်းနံပါတ်')}</label>
                <input
                  type="text"
                  className="input"
                  value={config.kbzPayPhone ?? ''}
                  onChange={(e) => updateField('kbzPayPhone', e.target.value || null)}
                  placeholder="09-xxxxxxxxx"
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Upload size={14} />
                  {t('Upload KBZPay QR', 'KBZPay QR တင်မည်')}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleQrUpload('kbzPayQrImage', e.target.files?.[0])}
                  />
                </label>
                {config.kbzPayQrImage && (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setPreviewImage({ src: config.kbzPayQrImage!, title: 'KBZPay QR' })
                      }
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <ZoomIn size={14} />
                      {t('Preview', 'ကြည့်မည်')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => updateField('kbzPayQrImage', null)}
                      style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <X size={14} />
                      {t('Remove', 'ဖယ်ရှား')}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* WavePay */}
            <div
              style={{
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-tertiary)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-sm)',
              }}
            >
              <strong style={{ fontSize: 'var(--text-sm)' }}>WavePay</strong>
              <div className="input-group">
                <label className="input-label">{t('Account Name', 'အကောင့်အမည်')}</label>
                <input
                  type="text"
                  className="input"
                  value={config.wavePayName ?? ''}
                  onChange={(e) => updateField('wavePayName', e.target.value || null)}
                  placeholder="ShwePOS Official"
                />
              </div>
              <div className="input-group">
                <label className="input-label">{t('Phone Number', 'ဖုန်းနံပါတ်')}</label>
                <input
                  type="text"
                  className="input"
                  value={config.wavePayPhone ?? ''}
                  onChange={(e) => updateField('wavePayPhone', e.target.value || null)}
                  placeholder="09-xxxxxxxxx"
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Upload size={14} />
                  {t('Upload WavePay QR', 'WavePay QR တင်မည်')}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleQrUpload('wavePayQrImage', e.target.files?.[0])}
                  />
                </label>
                {config.wavePayQrImage && (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setPreviewImage({ src: config.wavePayQrImage!, title: 'WavePay QR' })
                      }
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <ZoomIn size={14} />
                      {t('Preview', 'ကြည့်မည်')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => updateField('wavePayQrImage', null)}
                      style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <X size={14} />
                      {t('Remove', 'ဖယ်ရှား')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="input-group" style={{ marginTop: 'var(--space-md)' }}>
            <label className="input-label">{t('Bank Transfer / Payment Notes', 'ဘဏ်ငွေလွှဲ / ငွေပေးချေမှု မှတ်ချက်')}</label>
            <textarea
              className="input"
              rows={2}
              value={config.bankTransferNotes ?? ''}
              onChange={(e) => updateField('bankTransferNotes', e.target.value || null)}
              placeholder={t(
                'Optional bank account details or instructions shown on /billing',
                'ငွေလွှဲပြီးပါက ဘောင်ချာပုံနှင့် ငွေလွှဲနံပါတ် ထည့်သွင်းပေးပါ'
              )}
            />
          </div>
        </div>

        {/* Support Contact & Global Announcement */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 className="heading-4" style={{ marginBottom: 'var(--space-md)' }}>
            {t('Support Contact & Global Announcement', 'ဆက်သွယ်ရန်နှင့် အထွေထွေ အသိပေးစာ')}
          </h3>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 'var(--space-md)',
              marginBottom: 'var(--space-md)',
            }}
          >
            <div className="input-group">
              <label className="input-label">{t('Support Phone', 'အကူအညီ ဖုန်း')}</label>
              <input
                type="text"
                className="input"
                value={config.supportPhone ?? ''}
                onChange={(e) => updateField('supportPhone', e.target.value || null)}
                placeholder="09-xxxxxxxxx"
              />
            </div>
            <div className="input-group">
              <label className="input-label">{t('Support Viber', 'Viber နံပါတ်')}</label>
              <input
                type="text"
                className="input"
                value={config.supportViber ?? ''}
                onChange={(e) => updateField('supportViber', e.target.value || null)}
                placeholder="09-xxxxxxxxx"
              />
            </div>
            <div className="input-group">
              <label className="input-label">{t('Support Email', 'အကူအညီ အီးမေးလ်')}</label>
              <input
                type="email"
                className="input"
                value={config.supportEmail ?? ''}
                onChange={(e) => updateField('supportEmail', e.target.value || null)}
                placeholder="support@shwepos.shop"
              />
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            <div className="input-group">
              <label className="input-label">
                {t('Global Announcement Banner (English)', 'အသိပေးစာတန်း (အင်္ဂလိပ်)')}
              </label>
              <input
                type="text"
                className="input"
                value={config.announcementBannerEn ?? ''}
                onChange={(e) => updateField('announcementBannerEn', e.target.value || null)}
                placeholder={t('Leave blank to hide banner', 'မပြလိုပါက ဗလာထားပါ')}
              />
            </div>
            <div className="input-group">
              <label className="input-label">
                {t('Global Announcement Banner (Myanmar)', 'အသိပေးစာတန်း (မြန်မာ)')}
              </label>
              <input
                type="text"
                className="input"
                value={config.announcementBannerMm ?? ''}
                onChange={(e) => updateField('announcementBannerMm', e.target.value || null)}
                placeholder={t('Leave blank to hide banner', 'မပြလိုပါက ဗလာထားပါ')}
              />
            </div>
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
              ? t('Saving Settings...', 'ဆက်တင်သိမ်းနေသည်...')
              : t('Save Platform Settings', 'ပလက်ဖောင်းဆက်တင် သိမ်းမည်')}
          </button>
        </div>
      </form>

      <ImageLightboxModal
        isOpen={Boolean(previewImage)}
        src={previewImage?.src || ''}
        alt={previewImage?.title || 'QR Preview'}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </>
  );
}
