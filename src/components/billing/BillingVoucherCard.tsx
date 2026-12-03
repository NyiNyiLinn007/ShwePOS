'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { CheckCircle2, Tag } from '@/components/ui/Icons';
import {
  getVoucherRedeemErrorMessage,
  type BillingPaymentConfig,
} from '@/components/billing/billingHelpers';

interface BillingVoucherCardProps {
  storePlanCode: string;
  paymentConfig: BillingPaymentConfig;
  onRedeemed: () => Promise<void>;
}

export function BillingVoucherCard({
  storePlanCode,
  paymentConfig,
  onRedeemed,
}: BillingVoucherCardProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [voucherCode, setVoucherCode] = useState('');
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);

  async function handleRedeemVoucher(e: React.FormEvent) {
    e.preventDefault();
    if (!voucherCode.trim()) return;
    setRedeemingVoucher(true);
    try {
      const res = await fetch('/api/billing/redeem-voucher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: voucherCode.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast(getVoucherRedeemErrorMessage(json.code, json.error, storePlanCode, t), 'error');
        return;
      }
      addToast(
        language === 'mm'
          ? `Voucher အသုံးပြုပြီးပါပြီ — ${json.planCode} Plan (${json.durationDays} ရက်) အောင်မြင်စွာ ပွင့်သွားပါပြီ!`
          : `Voucher redeemed! ${json.planCode} plan activated for ${json.durationDays} days.`,
        'success'
      );
      setVoucherCode('');
      await onRedeemed();
    } catch {
      addToast(t('Network error redeeming voucher', 'ကွန်ရက်ချို့ယွင်းမှု ဖြစ်ပွားပါသည်'), 'error');
    } finally {
      setRedeemingVoucher(false);
    }
  }

  const hasSupportInfo = Boolean(
    paymentConfig.supportPhone || paymentConfig.supportViber || paymentConfig.supportEmail
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      <form
        onSubmit={handleRedeemVoucher}
        className="glass-card"
        style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
      >
        <div>
          <h3 className="heading-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Tag size={17} style={{ color: 'var(--primary)' }} />
            {t('Redeem Prepaid Voucher', 'Prepaid Voucher ကုဒ် အသုံးပြုမည်')}
          </h3>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            {t(
              'Have an activation code? Enter it below for instant plan activation.',
              'Voucher ကုဒ် ရှိပါက အောက်တွင်ထည့်ပြီး Plan ကို ချက်ချင်းဖွင့်နိုင်ပါသည်။'
            )}
          </p>
        </div>

        <div className="input-group">
          <label className="input-label">{t('Voucher Code', 'Voucher ကုဒ်')}</label>
          <input
            type="text"
            className="input"
            style={{ fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.08em' }}
            placeholder="SHWE-PRO-XXXX-XXXX"
            value={voucherCode}
            onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
            required
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={redeemingVoucher || !voucherCode.trim()}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
        >
          <CheckCircle2 size={15} />
          {redeemingVoucher
            ? t('Activating...', 'အတည်ပြုနေသည်...')
            : t('Activate Voucher Instantly', 'Voucher ချက်ချင်း အသုံးပြုမည်')}
        </button>
      </form>

      {hasSupportInfo && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', fontSize: 'var(--text-xs)', lineHeight: 1.8 }}>
          <h4 className="heading-4" style={{ marginBottom: 6 }}>
            {t('Need Billing Support?', 'ငွေပေးချေမှု အကူအညီ လိုအပ်ပါသလား?')}
          </h4>
          {paymentConfig.supportPhone && (
            <div>
              {t('Phone', 'ဖုန်း')}: <strong>{paymentConfig.supportPhone}</strong>
            </div>
          )}
          {paymentConfig.supportViber && (
            <div>
              Viber: <strong>{paymentConfig.supportViber}</strong>
            </div>
          )}
          {paymentConfig.supportEmail && (
            <div>
              {t('Email', 'အီးမေးလ်')}: <strong>{paymentConfig.supportEmail}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
