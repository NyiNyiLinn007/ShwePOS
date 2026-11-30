'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { useSettingsStore } from '@/store/settingsStore';
import type { ActiveStoreContext } from '@/lib/tenantContext';
import {
  CheckCircle2,
  Package,
  ShoppingCart,
  Sparkles,
  Store,
} from '@/components/ui/Icons';

interface OnboardingModalProps {
  activeStore: ActiveStoreContext;
}

export function OnboardingModal({ activeStore }: OnboardingModalProps) {
  const router = useRouter();
  const { t } = useI18n();
  const { addToast } = useToast();

  const [dismissed, setDismissed] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const settingsLoaded = useSettingsStore((s) => s.loaded);
  const settingsStoreId = useSettingsStore((s) => s.storeId);
  const settingsPhone = useSettingsStore((s) => s.phone);
  const settingsAddress = useSettingsStore((s) => s.address);
  const settingsBusinessNameMm = useSettingsStore((s) => s.businessNameMm);
  const settingsCurrencySymbol = useSettingsStore((s) => s.currencySymbol);
  const updateClientSettings = useSettingsStore((s) => s.updateSettings);

  const [businessName, setBusinessName] = useState(activeStore.name);
  const [businessNameMm, setBusinessNameMm] = useState(activeStore.name);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('K');
  const hydratedRef = useRef(false);

  // Hydrate initial phone/address/MM name from store Settings so signup phone is never overwritten with null (M-9)
  useEffect(() => {
    if (!settingsLoaded || settingsStoreId !== activeStore.id || hydratedRef.current) return;
    hydratedRef.current = true;
    if (settingsBusinessNameMm) setBusinessNameMm(settingsBusinessNameMm);
    if (settingsPhone) setPhone(settingsPhone);
    if (settingsAddress) setAddress(settingsAddress);
    if (settingsCurrencySymbol) setCurrencySymbol(settingsCurrencySymbol);
  }, [
    settingsLoaded,
    settingsStoreId,
    activeStore.id,
    settingsBusinessNameMm,
    settingsPhone,
    settingsAddress,
    settingsCurrencySymbol,
  ]);

  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoLoaded, setDemoLoaded] = useState(activeStore.hasDemoData);
  const [finishing, setFinishing] = useState(false);

  if (!activeStore.isOwner || activeStore.onboardingCompleted || dismissed) {
    return null;
  }

  async function handleLoadDemo() {
    setLoadingDemo(true);
    try {
      const res = await fetch('/api/onboarding/demo-data', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        addToast(json.error || t('Failed to load sample products', 'နမူနာပစ္စည်းများ ထည့်မရပါ'), 'error');
        return;
      }
      setDemoLoaded(true);
      addToast(
        t(
          `Loaded ${json.productsCreated ?? 10} sample Myanmar retail products!`,
          `နမူနာ ကုန်ပစ္စည်း ${json.productsCreated ?? 10} မျိုး ထည့်သွင်းပြီးပါပြီ!`
        ),
        'success'
      );
      setStep(3);
    } catch {
      addToast(t('Network error loading sample data', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setLoadingDemo(false);
    }
  }

  async function handleComplete(destination: 'dashboard' | 'pos') {
    setFinishing(true);
    try {
      const trimmedBusinessName = businessName.trim() || activeStore.name;
      const trimmedBusinessNameMm = businessNameMm.trim() || null;
      const trimmedPhone = phone.trim();
      const trimmedAddress = address.trim();
      const trimmedCurrency = currencySymbol.trim() || 'K';

      const payload: Record<string, unknown> = {
        businessName: trimmedBusinessName,
        businessNameMm: trimmedBusinessNameMm,
        currencySymbol: trimmedCurrency,
      };
      if (trimmedPhone) {
        payload.phone = trimmedPhone;
      } else if (hydratedRef.current && settingsPhone) {
        // User explicitly cleared a pre-populated phone number
        payload.phone = null;
      }
      if (trimmedAddress) {
        payload.address = trimmedAddress;
      } else if (hydratedRef.current && settingsAddress) {
        payload.address = null;
      }

      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        if (res.status === 400) {
          setStep(1);
        }
        addToast(json.error || t('Failed to save store profile', 'ဆိုင်အချက်အလက် သိမ်းမရပါ'), 'error');
        return;
      }
      updateClientSettings({
        businessName: trimmedBusinessName,
        businessNameMm: trimmedBusinessNameMm || trimmedBusinessName,
        ...(payload.phone !== undefined ? { phone: (payload.phone as string | null) ?? '' } : {}),
        ...(payload.address !== undefined ? { address: (payload.address as string | null) ?? '' } : {}),
        currencySymbol: trimmedCurrency,
      });
      setDismissed(true);
      if (destination === 'pos') {
        router.push('/pos');
      }
      router.refresh();
    } catch {
      addToast(t('Network error completing setup', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div
        className="modal"
        style={{ maxWidth: 540, width: '95vw', padding: 'var(--space-xl)' }}
      >
        {/* Step Progress Dots */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
          <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={12} />
            {t(`Quick Setup • Step ${step} of 3`, `ဆိုင်စတင်ပြင်ဆင်မှု • အဆင့် ${step} / ၃`)}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                style={{
                  width: n === step ? 22 : 8,
                  height: 8,
                  borderRadius: 999,
                  background: n <= step ? 'var(--primary)' : 'var(--border-default)',
                  transition: 'width 0.2s ease',
                }}
              />
            ))}
          </div>
        </div>

        {/* Step 1: Confirm Shop Details */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div>
              <h2 className="heading-3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Store size={20} style={{ color: 'var(--primary)' }} />
                {t('Welcome to ShwePOS!', 'ShwePOS မှ ကြိုဆိုပါသည်!')}
              </h2>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                {t(
                  'Confirm your receipt header details. You can edit these anytime in Settings.',
                  'ဘောင်ချာတွင် ဖော်ပြမည့် ဆိုင်အချက်အလက်များကို အတည်ပြုပါ။ ဆက်တင်တွင် အချိန်မရွေး ပြန်ပြင်နိုင်ပါသည်။'
                )}
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
              <div className="input-group">
                <label className="input-label">{t('Shop Name (English)', 'ဆိုင်အမည် (EN)')}</label>
                <input
                  type="text"
                  maxLength={120}
                  className="input"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
              </div>
              <div className="input-group">
                <label className="input-label">{t('Shop Name (Myanmar)', 'ဆိုင်အမည် (MM)')}</label>
                <input
                  type="text"
                  maxLength={120}
                  className="input"
                  value={businessNameMm}
                  onChange={(e) => setBusinessNameMm(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 'var(--space-sm)' }}>
              <div className="input-group">
                <label className="input-label">{t('Shop Phone', 'ဆိုင်ဖုန်းနံပါတ်')}</label>
                <input
                  type="tel"
                  maxLength={40}
                  className="input"
                  placeholder="09-xxxxxxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="input-group">
                <label className="input-label">{t('Currency', 'ငွေကြေး')}</label>
                <input
                  type="text"
                  maxLength={10}
                  className="input"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                />
              </div>
            </div>

            <div className="input-group">
              <label className="input-label">{t('Shop Address (Optional)', 'ဆိုင်လိပ်စာ')}</label>
              <input
                type="text"
                maxLength={300}
                className="input"
                placeholder={t('e.g. No. 12, Pyay Road, Yangon', 'ဥပမာ- အမှတ် ၁၂၊ ပြည်လမ်း၊ ရန်ကုန်')}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep(2)}
              >
                {t('Next: Sample Products', 'ရှေ့ဆက်ရန် − နမူနာပစ္စည်းများ')}
              </button>
            </div>
          </div>
        )}

        {/* Step 2: 1-Click Sample Retail Products */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div>
              <h2 className="heading-3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Package size={20} style={{ color: 'var(--primary)' }} />
                {t('Load Sample Retail Products?', 'နမူနာ ကုန်ပစ္စည်းများ ထည့်သွင်းစမ်းသပ်မလား?')}
              </h2>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                {t(
                  'Try POS checkout immediately with 10 realistic Myanmar grocery & mini-mart items (3 categories + 2 sample customers). You can clear all sample data in 1 click anytime.',
                  'POS အရောင်းစနစ်ကို ချက်ချင်းစမ်းသပ်နိုင်ရန် မြန်မာကုန်စုံဆိုင် နမူနာပစ္စည်း ၁၀ မျိုးနှင့် ဖောက်သည် ၂ ဦး ထည့်သွင်းပေးပါမည်။ အချိန်မရွေး တစ်ချက်တည်း ပြန်ဖျက်နိုင်ပါသည်။'
                )}
              </p>
            </div>

            <div
              style={{
                padding: 'var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                fontSize: 'var(--text-xs)',
                lineHeight: 1.7,
              }}
            >
              <div>• <strong>{t('3 Categories', 'အမျိုးအစား ၃ ခု')}:</strong> Beverages, Snacks &amp; Noodles, Household &amp; Care</div>
              <div>• <strong>{t('10 Products', 'ကုန်ပစ္စည်း ၁၀ မျိုး')}:</strong> Water 1L, Coffee 3-in-1, Instant Noodles, Cooking Oil, Detergent...</div>
              <div>• <strong>{t('2 Sample Customers', 'နမူနာ ဖောက်သည် ၂ ဦး')}</strong> ({t('Ready for Credit & Loyalty tests', 'အကြွေးနှင့် အမှတ်စနစ် စမ်းသပ်ရန်')})</div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>
                {t('Back', 'နောက်သို့')}
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStep(3)}
                >
                  {t('Skip (Start Empty)', 'ကျော်သွားမည်')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={loadingDemo || demoLoaded}
                  onClick={() => void handleLoadDemo()}
                >
                  {loadingDemo
                    ? t('Loading Sample Data...', 'ထည့်သွင်းနေသည်...')
                    : demoLoaded
                      ? t('Sample Data Loaded', 'ထည့်သွင်းပြီးပါပြီ')
                      : t('Load 10 Sample Products', 'နမူနာ ၁၀ မျိုး ထည့်မည်')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Ready to Sell */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', textAlign: 'center', alignItems: 'center' }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: 'color-mix(in srgb, var(--success) 15%, var(--bg-tertiary))',
                color: 'var(--success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={28} />
            </div>

            <div>
              <h2 className="heading-3">{t('Your Store Is Ready!', 'သင့်ဆိုင် အသင့်ဖြစ်ပါပြီ!')}</h2>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                {demoLoaded
                  ? t(
                      'Sample products are loaded. Open the POS Terminal to make your first test sale!',
                      'နမူနာပစ္စည်းများ ထည့်သွင်းပြီးပါပြီ။ POS ကောင်တာဖွင့်ပြီး ပထမဆုံး အရောင်းစမ်းသပ်နိုင်ပါပြီ!'
                    )
                  : t(
                      'Your workspace is configured. Add your first products or jump straight to your dashboard.',
                      'ဆိုင်ဆက်တင် ပြင်ဆင်ပြီးပါပြီ။ ကုန်ပစ္စည်းများ စတင်ထည့်သွင်းနိုင်ပါပြီ။'
                    )}
              </p>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={finishing}
                onClick={() => setStep(2)}
              >
                {t('Back', 'နောက်သို့')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={finishing}
                onClick={() => void handleComplete('dashboard')}
              >
                {t('Go to Dashboard', 'ဒက်ရှ်ဘုတ်သို့ သွားမည်')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={finishing}
                onClick={() => void handleComplete('pos')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <ShoppingCart size={16} />
                {finishing ? t('Saving...', 'သိမ်းနေသည်...') : t('Open POS Terminal', 'POS ကောင်တာ ဖွင့်မည်')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
