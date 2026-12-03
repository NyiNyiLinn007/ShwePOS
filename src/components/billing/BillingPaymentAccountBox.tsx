'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { QrCode, ZoomIn } from '@/components/ui/Icons';
import type { BillingPaymentConfig } from '@/components/billing/billingHelpers';

interface BillingPaymentAccountBoxProps {
  paymentProvider: 'KBZPAY' | 'WAVEPAY' | 'BANK_TRANSFER';
  paymentConfig: BillingPaymentConfig;
  payableMmk: number;
  onPreviewImage: (preview: { src: string; title: string }) => void;
}

export function BillingPaymentAccountBox({
  paymentProvider,
  paymentConfig,
  payableMmk,
  onPreviewImage,
}: BillingPaymentAccountBoxProps) {
  const { t } = useI18n();

  const activeQr =
    paymentProvider === 'KBZPAY'
      ? {
          title: 'KBZPay',
          name: paymentConfig.kbzPayName,
          phone: paymentConfig.kbzPayPhone,
          qr: paymentConfig.kbzPayQrImage,
        }
      : paymentProvider === 'WAVEPAY'
        ? {
            title: 'WavePay',
            name: paymentConfig.wavePayName,
            phone: paymentConfig.wavePayPhone,
            qr: paymentConfig.wavePayQrImage,
          }
        : null;

  if (activeQr && (activeQr.name || activeQr.phone || activeQr.qr)) {
    return (
      <div
        style={{
          padding: 'var(--space-md)',
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.7 }}>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>{activeQr.title}</div>
          {activeQr.name && (
            <div>
              {t('Account', 'အကောင့်')}: <strong>{activeQr.name}</strong>
            </div>
          )}
          {activeQr.phone && (
            <div>
              {t('Phone', 'ဖုန်း')}:{' '}
              <strong style={{ fontFamily: 'var(--font-mono)' }}>{activeQr.phone}</strong>
            </div>
          )}
        </div>
        {activeQr.qr && (
          <button
            type="button"
            onClick={() =>
              onPreviewImage({
                src: activeQr.qr!,
                title: `${activeQr.title} — ${formatCurrency(payableMmk)}`,
              })
            }
            style={{
              background: '#fff',
              padding: 6,
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-default)',
              cursor: 'zoom-in',
              position: 'relative',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeQr.qr}
              alt={activeQr.title}
              style={{ width: 84, height: 84, objectFit: 'contain', display: 'block' }}
            />
            <span
              style={{
                position: 'absolute',
                right: 4,
                bottom: 4,
                background: 'rgba(15,23,42,0.8)',
                color: '#fff',
                borderRadius: 4,
                padding: 2,
                display: 'inline-flex',
              }}
            >
              <ZoomIn size={11} />
            </span>
          </button>
        )}
      </div>
    );
  }

  if (paymentProvider === 'BANK_TRANSFER' && paymentConfig.bankTransferNotes) {
    return (
      <div
        style={{
          padding: 'var(--space-md)',
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-subtle)',
          fontSize: 'var(--text-xs)',
          whiteSpace: 'pre-wrap',
        }}
      >
        {paymentConfig.bankTransferNotes}
      </div>
    );
  }

  return (
    <div
      style={{
        padding: 'var(--space-sm) var(--space-md)',
        borderRadius: 'var(--radius-md)',
        background: 'var(--bg-tertiary)',
        fontSize: 'var(--text-xs)',
        color: 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <QrCode size={15} />
      {t(
        'Payment QR is not configured yet. Please contact support for transfer account details.',
        'ငွေလွှဲ QR အချက်အလက် မထည့်သွင်းရသေးပါ။ ငွေလွှဲအကောင့်အတွက် ဝန်ဆောင်မှုဌာနသို့ ဆက်သွယ်မေးမြန်းပါ။'
      )}
    </div>
  );
}
