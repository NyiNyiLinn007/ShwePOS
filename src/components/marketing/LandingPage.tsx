'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import type { AddonPricingDTO, PlanConfigDTO } from '@/lib/planHelpers';
import {
  BarChart3,
  Clock,
  ClipboardCheck,
  Layers,
  Printer,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
  WifiOff,
} from '@/components/ui/Icons';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PublicFooter } from '@/components/marketing/PublicFooter';
import { PricingCardsSection } from '@/components/marketing/PricingCardsSection';

interface LandingPageProps {
  plans: PlanConfigDTO[];
  addonPricing?: AddonPricingDTO;
  trial: {
    planCode: string;
    days: number;
  };
  support: {
    phone?: string | null;
    viber?: string | null;
    email?: string | null;
  };
  allowSelfRegistration?: boolean;
}

const FEATURES = [
  {
    icon: ShoppingCart,
    titleEn: 'Fast Barcode & Multi-Unit POS',
    titleMm: 'ဘားကုဒ်နှင့် ယူနစ်မျိုးစုံ POS',
    descEn:
      'Scan hardware or camera barcodes, sell by piece, pack, dozen or carton with automatic base-unit stock conversion and keyboard hotkeys.',
    descMm:
      'ဘားကုဒ်စကန်နာ သို့မဟုတ် ကင်မရာဖြင့် စကန်ဖတ်နိုင်ပြီး တစ်ခုချင်း၊ တစ်ဒါဇင်၊ တစ်ဖာ စသဖြင့် အလိုအလျောက် လက်ကျန်နှုတ်ပေးသည်။',
  },
  {
    icon: Clock,
    titleEn: 'Cashier Shifts & Cash Drawer Control',
    titleMm: 'အဆိုင်းနှင့် ငွေသေတ္တာ စီမံမှု',
    descEn:
      'Open/close shifts, track Paid-In and Paid-Out drawer movements, calculate expected cash variance, and print 80mm/58mm X/Z-Reports.',
    descMm:
      'အဆိုင်းအဖွင့်အပိတ်၊ ငွေသွင်း/ငွေထုတ် မှတ်တမ်းနှင့် ငွေကွာဟချက် စစ်ဆေးကာ 80mm/58mm Shift Z-Report ပရင့်ထုတ်နိုင်သည်။',
  },
  {
    icon: Users,
    titleEn: 'Customer Credit Ledger (AR) & Loyalty',
    titleMm: 'ဖောက်သည် အကြွေးစာရင်းနှင့် အမှတ်စနစ်',
    descEn:
      'Track credit limits, FIFO partial debt repayments, printable A4/80mm statements, 1-click Viber reminders, and customer loyalty points.',
    descMm:
      'အကြွေးကန့်သတ်ချက်၊ အကြွေးပြန်ဆပ်မှတ်တမ်း၊ စာရင်းရှင်းတမ်းနှင့် ဖောက်သည်အမှတ်စုစနစ်များ အပြည့်အစုံပါဝင်သည်။',
  },
  {
    icon: ClipboardCheck,
    titleEn: 'Suppliers, POs & Physical Stocktake',
    titleMm: 'ပေးသွင်းသူ၊ အဝယ်စာရင်းနှင့် လက်ကျန်စစ်ဆေးမှု',
    descEn:
      'Receive purchase orders with automatic Latest Purchase Cost updates, manage accounts payable, and run barcode scan-to-count stocktakes.',
    descMm:
      'အဝယ်ဘောင်ချာ (PO) သွင်းသည်နှင့် ကုန်လက်ကျန်နှင့် အရင်းဈေး အလိုအလျောက်တက်ပြီး ဘားကုဒ်ဖြင့် လက်ကျန်စစ်ဆေးနိုင်သည်။',
  },
  {
    icon: Shield,
    titleEn: 'Custom Staff Roles & Multi-Branch',
    titleMm: 'စိတ်ကြိုက်ဝန်ထမ်းရာထူးနှင့် ဆိုင်ခွဲစုံစနစ်',
    descEn:
      'Create custom roles per form (View, Edit, Delete + Cost/Price Override toggles) and switch across multiple branches from one account.',
    descMm:
      'ဖောင်တစ်ခုချင်းစီအလိုက် View/Edit/Delete ခွင့်ပြုချက်များ သတ်မှတ်နိုင်ပြီး အကောင့်တစ်ခုတည်းဖြင့် ဆိုင်ခွဲများစွာ စီမံနိုင်သည်။',
  },
  {
    icon: BarChart3,
    titleEn: 'True Net Profit & Offline Resilience',
    titleMm: 'အသားတင်အမြတ်နှင့် အော့ဖ်လိုင်းအရောင်းစနစ်',
    descEn:
      'View Revenue, COGS, Expenses, Net Profit, Dead Stock, AR/AP Aging, and keep selling during internet outages with auto-sync.',
    descMm:
      'ဝင်ငွေ၊ အရင်း၊ အသုံးစရိတ်နှင့် အသားတင်အမြတ် တွက်ချက်ပေးပြီး အင်တာနက်ပြတ်ချိန်တွင်လည်း ဆက်လက်ရောင်းချနိုင်သည်။',
  },
] as const;

const FAQS = [
  {
    qEn: 'How do I pay for Pro plans or extra users/branches in Myanmar?',
    qMm: 'မြန်မာနိုင်ငံမှ Pro Plan နှင့် ဝန်ထမ်း/ဆိုင်ခွဲ ထပ်တိုးခကို ဘယ်လို ပေးချေရမလဲ?',
    aEn: 'You can pay directly via KBZPay, WavePay, Bank Transfer, or a Prepaid Activation Voucher. No international credit card is required.',
    aMm: 'နိုင်ငံတကာ Credit Card မလိုဘဲ KBZPay, WavePay, ဘဏ်ငွေလွှဲ သို့မဟုတ် Prepaid Voucher Code ဖြင့် လွယ်ကူစွာ ငွေပေးချေနိုင်ပါသည်။',
  },
  {
    qEn: 'Does ShwePOS work with 80mm and 58mm thermal receipt printers?',
    qMm: '80mm / 58mm Thermal ဘောင်ချာပရင်တာများနှင့် အသုံးပြုလို့ရပါသလား?',
    aEn: 'Yes. ShwePOS includes a dedicated isolated thermal print engine for 80mm/58mm receipts, Shift X/Z-Reports, Code-128B barcode stickers, and A4 formal invoices.',
    aMm: 'ရပါသည်။ 80mm/58mm ဘောင်ချာများ၊ Shift X/Z-Report များ၊ Code-128B ဘားကုဒ်စတစ်ကာနှင့် A4 Invoice များအတွက် သီးသန့် Print Engine ပါဝင်ပါသည်။',
  },
  {
    qEn: 'Can I control which forms my cashiers and stock clerks can view or edit?',
    qMm: 'ဝန်ထမ်းတစ်ဦးချင်းစီကို ဘယ်ဖောင်ကြည့်ခွင့်၊ ပြင်ခွင့်ပေးမလဲ ကန့်သတ်လို့ရလား?',
    aEn: 'Yes. Store Owners can configure custom roles with View, Edit, and Delete checkboxes across all 19 modules plus Cost Visibility and Price Override permissions.',
    aMm: 'ရပါသည်။ ဆိုင်ပိုင်ရှင်က ဖောင် ၁၉ ခုလုံးအတွက် View/Edit/Delete ခွင့်ပြုချက်များနှင့် အရင်းဈေးကြည့်ခွင့်/ဈေးပြင်ခွင့်များကို စိတ်ကြိုက်သတ်မှတ်နိုင်ပါသည်။',
  },
] as const;

export function LandingPage({
  plans,
  addonPricing,
  trial,
  support,
  allowSelfRegistration = true,
}: LandingPageProps) {
  const { language, t } = useI18n();
  const dynamicTrialFaq = {
    qEn:
      trial.days > 0
        ? `What happens to my products and sales if my ${trial.days}-day ${trial.planCode} trial ends?`
        : 'What happens to my products and sales if my paid plan expires?',
    qMm:
      trial.days > 0
        ? `${trial.days} ရက် ${trial.planCode} အစမ်းသုံးကာလ ကုန်သွားရင် ကျွန်တော့်ဒေတာတွေ ပျက်သွားမလား?`
        : 'Plan သက်တမ်းကုန်သွားရင် ကျွန်တော့်ဒေတာတွေ ပျက်သွားမလား?',
    aEn: `Zero data is ever deleted. Your account smoothly switches to the Free Starter plan, existing products remain sellable, and upgrading anytime immediately unlocks all ${trial.planCode !== 'FREE' ? trial.planCode : 'Pro'} modules again.`,
    aMm: `ဒေတာတစ်ခုမျှ လုံးဝမပျက်ပါ။ Free Plan သို့ အလိုအလျောက်ပြောင်းသွားပြီး ရှိပြီးသားပစ္စည်းများ ဆက်ရောင်းနိုင်ကာ Plan အဆင့်မြှင့်သည်နှင့် ${trial.planCode !== 'FREE' ? trial.planCode : 'Pro'} လုပ်ဆောင်ချက်အားလုံး ချက်ချင်းပြန်ပွင့်လာပါမည်။`,
  };
  const faqItems = [...FAQS.slice(0, 2), dynamicTrialFaq, ...FAQS.slice(2)];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <PublicNavbar allowSelfRegistration={allowSelfRegistration} trialDays={trial.days} />

      {/* Hero Section */}
      <section
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          padding: 'clamp(40px, 7vw, 84px) clamp(16px, 3vw, 28px) 48px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 36,
          alignItems: 'center',
        }}
      >
        <div>
          <span className="badge badge-primary" style={{ marginBottom: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={13} />
            {trial.days > 0
              ? language === 'mm'
                ? `${trial.days} ရက် အခမဲ့ ${trial.planCode} အစမ်းသုံး • Credit Card မလိုပါ`
                : `${trial.days}-Day Free ${trial.planCode} Trial • No Credit Card Required`
              : t('Enterprise Bilingual Retail POS', 'မြန်မာလက်လီ/လက်ကား Enterprise POS')}
          </span>

          <h1
            style={{
              fontSize: 'clamp(2rem, 4.2vw, 3rem)',
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: '-0.025em',
              marginBottom: 16,
            }}
          >
            {t(
              'Modern Retail POS Built for Myanmar Shops',
              'မြန်မာဆိုင်များအတွက် ခေတ်မီ Enterprise POS စနစ်'
            )}
          </h1>

          <p
            style={{
              fontSize: 'var(--text-base)',
              color: 'var(--text-secondary)',
              lineHeight: 1.7,
              marginBottom: 26,
              maxWidth: 540,
            }}
          >
            {t(
              'Run faster checkouts, control cashier drawers, track customer credit, manage multi-unit stock, and monitor true net profit in English & Myanmar — all from one cloud workspace.',
              'အရောင်းကောင်တာ မြန်ဆန်စေခြင်း၊ ငွေသေတ္တာစစ်ဆေးခြင်း၊ ဖောက်သည်အကြွေးစာရင်း၊ ယူနစ်မျိုးစုံကုန်လက်ကျန်နှင့် အသားတင်အမြတ်အရှုံးအားလုံးကို အင်္ဂလိပ်/မြန်မာ နှစ်ဘာသာဖြင့် တစ်နေရာတည်း စီမံပါ။'
            )}
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {allowSelfRegistration && (
              <Link href="/register" className="btn btn-primary btn-lg">
                {trial.days > 0
                  ? language === 'mm'
                    ? `${trial.days} ရက် အခမဲ့ စတင်အသုံးပြုမည်`
                    : `Start ${trial.days}-Day Free Trial`
                  : t('Create Free Store', 'အခမဲ့ ဆိုင်အသစ်ဖွင့်မည်')}
              </Link>
            )}
            <Link href="/pricing" className="btn btn-secondary btn-lg">
              {t('View Plans & Pricing', 'ဈေးနှုန်းနှင့် Plan များကြည့်မည်')}
            </Link>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 18,
              flexWrap: 'wrap',
              marginTop: 22,
              fontSize: 'var(--text-xs)',
              color: 'var(--text-muted)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Printer size={14} />
              {t('80mm / 58mm Thermal Print', '80mm / 58mm ဘောင်ချာပရင့်')}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <WifiOff size={14} />
              {t('Offline Queue Ready', 'အော့ဖ်လိုင်း ရောင်းချနိုင်')}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Layers size={14} />
              {t('Multi-Branch & Custom Roles', 'ဆိုင်ခွဲစုံနှင့် စိတ်ကြိုက် Role')}
            </span>
          </div>
        </div>

        {/* Clean Enterprise Workspace Preview Card */}
        <div
          className="glass-card"
          style={{
            padding: 'var(--space-lg)',
            border: '1px solid var(--border-default)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 12,
              marginBottom: 14,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="sidebar-logo-icon" style={{ width: 26, height: 26, fontSize: 13 }}>
                S
              </div>
              <strong style={{ fontSize: 'var(--text-sm)' }}>
                {t('ShwePOS Store Workspace', 'ShwePOS ဆိုင်စီမံခန့်ခွဲမှု')}
              </strong>
            </div>
            <span className="badge badge-success">{t('Asia/Yangon • MMK', 'မြန်မာစံတော်ချိန် • ကျပ်')}</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                {t('Today Revenue', 'ယနေ့ အရောင်းဝင်ငွေ')}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                1,485,000 K
              </div>
            </div>
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                {t('Net Profit (Live P&L)', 'အသားတင်အမြတ်')}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 4, color: 'var(--success)', fontVariantNumeric: 'tabular-nums' }}>
                312,400 K
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 'var(--text-xs)' }}>
            {[
              { labelEn: 'POS Barcode & Multi-Unit Checkout', labelMm: 'ဘားကုဒ်နှင့် ယူနစ်မျိုးစုံ POS', tag: 'PRO' },
              { labelEn: 'KBZPay / WavePay QR + Split & Credit', labelMm: 'KBZPay / WavePay QR + အကြွေးစနစ်', tag: 'LIVE' },
              { labelEn: '19-Module Custom Staff Role Matrix', labelMm: 'ဖောင် ၁၉ ခု စိတ်ကြိုက် ဝန်ထမ်းခွင့်ပြုချက်', tag: 'RBAC' },
            ].map((row) => (
              <div
                key={row.tag}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span style={{ fontWeight: 500 }}>
                  {language === 'mm' ? row.labelMm : row.labelEn}
                </span>
                <span className="badge badge-neutral" style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>
                  {row.tag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section
        id="features"
        style={{
          background: 'var(--bg-secondary)',
          borderTop: '1px solid var(--border-default)',
          borderBottom: '1px solid var(--border-default)',
          padding: '64px clamp(16px, 3vw, 28px)',
        }}
      >
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', maxWidth: 640, margin: '0 auto 36px' }}>
            <h2 style={{ fontSize: 'clamp(1.5rem, 3vw, 2.1rem)', fontWeight: 800, marginBottom: 8 }}>
              {t('Everything Your Retail Business Needs', 'သင့်ဆိုင်လုပ်ငန်းအတွက် လိုအပ်သမျှ အပြည့်အစုံ')}
            </h2>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              {t(
                'Purpose-built for real Myanmar retail workflows — from daily counter sales to wholesale procurement and end-of-month profit audits.',
                'နေ့စဉ်ကောင်တာအရောင်းမှစ၍ လက်ကားအဝယ်စာရင်းနှင့် လကုန်အမြတ်ရှုံးစစ်ဆေးခြင်းအထိ လက်တွေ့အသုံးဝင်အောင် တည်ဆောက်ထားပါသည်။'
              )}
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: 18,
            }}
          >
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.titleEn}
                  className="glass-card"
                  style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-default)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--primary)',
                    }}
                  >
                    <Icon size={20} strokeWidth={1.75} />
                  </div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>
                    {language === 'mm' ? feat.titleMm : feat.titleEn}
                  </h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.65 }}>
                    {language === 'mm' ? feat.descMm : feat.descEn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live DB-driven Pricing Cards */}
      <PricingCardsSection
        plans={plans}
        addonPricing={addonPricing}
        trialDays={trial.days}
        trialPlanCode={trial.planCode}
        allowSelfRegistration={allowSelfRegistration}
      />

      {/* FAQ Section */}
      <section
        id="faq"
        style={{
          maxWidth: 880,
          margin: '0 auto',
          padding: '24px clamp(16px, 3vw, 28px) 48px',
        }}
      >
        <h2 style={{ fontSize: '1.6rem', fontWeight: 800, textAlign: 'center', marginBottom: 24 }}>
          {t('Frequently Asked Questions', 'မေးလေ့ရှိသော မေးခွန်းများ')}
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {faqItems.map((item) => (
            <div key={item.qEn} className="glass-card" style={{ padding: 'var(--space-lg)' }}>
              <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 6 }}>
                {language === 'mm' ? item.qMm : item.qEn}
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.7 }}>
                {language === 'mm' ? item.aMm : item.aEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      <PublicFooter
        support={support}
        allowSelfRegistration={allowSelfRegistration}
        trialDays={trial.days}
      />
    </div>
  );
}
