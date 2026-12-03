'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency, getFirstGrapheme } from '@/lib/utils';
import {
  readCustomerDisplaySnapshot,
  subscribeCustomerDisplay,
  type CustomerDisplayPayload,
} from '@/lib/customerDisplayChannel';
import { CheckCircle2, ShoppingCart } from '@/components/ui/Icons';
import { CustomerDisplayActiveView } from '@/components/pos/CustomerDisplayActiveView';

interface CustomerDisplayClientProps {
  storeId?: string;
  defaultBusinessName: string;
  defaultBusinessNameMm: string | null;
  defaultLogo: string | null;
  defaultReceiptFooter: string | null;
}

export function CustomerDisplayClient({
  storeId,
  defaultBusinessName,
  defaultBusinessNameMm,
  defaultLogo,
  defaultReceiptFooter,
}: CustomerDisplayClientProps) {
  const { language, t } = useI18n();
  const [state, setState] = useState<CustomerDisplayPayload | null>(null);

  useEffect(() => {
    setState(readCustomerDisplaySnapshot(storeId));
    return subscribeCustomerDisplay((next) => setState(next), storeId);
  }, [storeId]);

  const businessName = state?.businessName || defaultBusinessName || 'ShwePOS';
  const businessNameMm = state?.businessNameMm ?? defaultBusinessNameMm;
  const logo = state?.logo ?? defaultLogo;

  const mode = state?.mode ?? 'IDLE';

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        display: 'flex',
        flexDirection: 'column',
        padding: 'clamp(16px, 3vw, 32px)',
      }}
    >
      {/* Top Store Banner */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: 'var(--space-md)',
          borderBottom: '1px solid var(--border-color)',
          marginBottom: 'var(--space-lg)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt={businessName}
              style={{
                width: 48,
                height: 48,
                objectFit: 'contain',
                borderRadius: 8,
                background: '#fff',
                padding: 4,
                border: '1px solid var(--border-color)',
              }}
            />
          ) : (
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 10,
                background: 'var(--primary)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: 22,
              }}
            >
              {getFirstGrapheme(
                language === 'mm' && businessNameMm ? businessNameMm : businessName
              )}
            </div>
          )}
          <div>
            <div
              style={{ fontSize: 'clamp(20px, 2.4vw, 28px)', fontWeight: 800, lineHeight: 1.15 }}
            >
              {language === 'mm' && businessNameMm ? businessNameMm : businessName}
            </div>
            {businessNameMm && language !== 'mm' && (
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                {businessNameMm}
              </div>
            )}
          </div>
        </div>
        <span className="badge badge-primary" style={{ fontSize: 'var(--text-xs)' }}>
          {t('Customer Display', 'ဖောက်သည် မျက်နှာပြင်')}
        </span>
      </header>

      {/* Main Content by Mode */}
      {mode === 'IDLE' && (
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            gap: 16,
          }}
        >
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--primary)',
            }}
          >
            <ShoppingCart size={40} strokeWidth={1.5} />
          </div>
          <h1 style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 800, margin: 0 }}>
            {t('Welcome!', 'မင်္ဂလာပါ — ကြိုဆိုပါသည်')}
          </h1>
          <p style={{ fontSize: 'var(--text-lg)', color: 'var(--text-muted)', maxWidth: 540 }}>
            {defaultReceiptFooter ||
              t(
                'Your scanned items and total will appear here automatically.',
                'သင့်ဝယ်ယူသည့်ပစ္စည်းများနှင့် စုစုပေါင်းကျသင့်ငွေကို ဤနေရာတွင် အလိုအလျောက် ပြသပေးပါမည်။'
              )}
          </p>
        </main>
      )}

      {mode === 'COMPLETED' && state && (
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            gap: 18,
          }}
        >
          <CheckCircle2 size={72} strokeWidth={1.5} style={{ color: 'var(--success)' }} />
          <h1 style={{ fontSize: 'clamp(28px, 4vw, 42px)', fontWeight: 800, margin: 0 }}>
            {t('Thank You For Shopping!', 'ဝယ်ယူအားပေးမှုအတွက် ကျေးဇူးတင်ပါသည်')}
          </h1>
          {state.invoiceNumber && (
            <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
              {state.invoiceNumber}
            </div>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 16,
              width: 'min(90vw, 640px)',
              marginTop: 8,
            }}
          >
            <div className="kpi-card" style={{ textAlign: 'center' }}>
              <div className="kpi-label">{t('Total Paid', 'ပေးချေငွေ')}</div>
              <div className="kpi-value" style={{ fontSize: 28 }}>
                {formatCurrency(state.paidAmount ?? state.grandTotal)}
              </div>
            </div>
            {(state.changeAmount ?? 0) > 0 && (
              <div
                className="kpi-card"
                style={{ textAlign: 'center', borderColor: 'var(--success)' }}
              >
                <div className="kpi-label">{t('Change Due', 'ပြန်အမ်းငွေ')}</div>
                <div className="kpi-value" style={{ fontSize: 32, color: 'var(--success)' }}>
                  {formatCurrency(state.changeAmount ?? 0)}
                </div>
              </div>
            )}
            {(state.dueAmount ?? 0) > 0 && (
              <div
                className="kpi-card"
                style={{ textAlign: 'center', borderColor: 'var(--warning)' }}
              >
                <div className="kpi-label">{t('Credit Due', 'ကြွေးကျန်')}</div>
                <div className="kpi-value" style={{ fontSize: 28, color: 'var(--warning)' }}>
                  {formatCurrency(state.dueAmount ?? 0)}
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      {(mode === 'CART' || mode === 'PAYMENT_QR') && state && (
        <CustomerDisplayActiveView state={state} mode={mode} />
      )}
    </div>
  );
}
