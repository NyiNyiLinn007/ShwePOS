'use client';

import React, { useState, useEffect } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, formatQuantity, isFractionalUnit } from '@/lib/utils';
import { SaleRecord, getPaymentMethodLabel } from '@/lib/saleHelpers';
import { X } from '@/components/ui/Icons';

export type SaleRefundAction = 'VOIDED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';

interface SaleRefundModalProps {
  sale: SaleRecord | null;
  actionType: SaleRefundAction;
  onClose: () => void;
  onSuccess: (updatedSale: SaleRecord) => void;
}

export function SaleRefundModal({
  sale,
  actionType,
  onClose,
  onSuccess,
}: SaleRefundModalProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [refundMethod, setRefundMethod] = useState<'ORIGINAL' | 'CASH' | 'MOBILE_BANKING' | 'CARD'>('ORIGINAL');
  const [reason, setReason] = useState('');
  const [refundQuantities, setRefundQuantities] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (sale) {
      setRefundMethod('ORIGINAL');
      setReason('');
      const initialMap: Record<string, string> = {};
      sale.items?.forEach((item) => {
        initialMap[item.id] = '0';
      });
      setRefundQuantities(initialMap);
    }
  }, [sale, actionType]);

  if (!sale) return null;

  const currentDue = Math.max(0, Number(sale.dueAmount ?? 0));
  const trackedNonCreditPaid = (sale.payments ?? [])
    .filter((p) => p.method === 'CASH' || p.method === 'MOBILE_BANKING' || p.method === 'CARD')
    .reduce((sum, p) => sum + Math.max(0, Number(p.amount || 0)), 0);
  const linkedCashRepaid = (sale.payments ?? [])
    .filter((p) => p.type === 'DEBT_REPAYMENT' && p.method === 'CASH')
    .reduce((sum, p) => sum + Math.max(0, Number(p.amount || 0)), 0);
  const linkedTotalRepaid = (sale.payments ?? [])
    .filter((p) => p.type === 'DEBT_REPAYMENT')
    .reduce((sum, p) => sum + Math.max(0, Number(p.amount || 0)), 0);
  const estimatedRefundAmount =
    actionType === 'PARTIALLY_REFUNDED'
      ? (sale.items ?? []).reduce((sum, item) => {
          const qty = Math.max(0, parseFloat(refundQuantities[item.id] ?? '0') || 0);
          const origQty = Number(item.quantity) || 1;
          const unitEff = origQty > 0 ? Number(item.total) / origQty : Number(item.unitPrice);
          return sum + Math.round(unitEff * qty);
        }, 0)
      : Number(sale.totalAmount || 0);
  const hasUnaccountedRepaidCredit =
    (sale.paymentMethod === 'CREDIT' || sale.paymentMethod === 'SPLIT') &&
    refundMethod === 'ORIGINAL' &&
    estimatedRefundAmount > currentDue + trackedNonCreditPaid + 0.5;
  const hasLinkedRepaidCredit =
    (sale.paymentMethod === 'CREDIT' || sale.paymentMethod === 'SPLIT') &&
    linkedTotalRepaid > 0 &&
    !hasUnaccountedRepaidCredit;

  async function handleSubmit() {
    if (!sale) return;
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      addToast(t('reasonRequired'), 'error');
      return;
    }

    let itemsPayload: { saleItemId: string; quantity: number }[] | undefined;
    if (actionType === 'PARTIALLY_REFUNDED') {
      const parsedItems: { saleItemId: string; quantity: number }[] = [];
      for (const item of sale.items ?? []) {
        const raw = refundQuantities[item.id] ?? '0';
        const qty = parseFloat(raw) || 0;
        if (qty <= 0) continue;
        const remaining = Math.max(0, Number(item.quantity) - Number(item.refundedQuantity || 0));
        const soldUnit = item.unitName || item.product?.unit || 'pcs';
        const displayName =
          language === 'mm' && item.product?.nameMm
            ? item.product.nameMm
            : item.product?.name || 'Item';

        if (qty > remaining + 1e-6) {
          addToast(
            language === 'mm'
              ? `${displayName} ၏ ပြန်အမ်းမည့်အရေအတွက်သည် ကျန်ရှိသောအရေအတွက်ထက် ကျော်လွန်နေပါသည်`
              : `Refund quantity for ${displayName} exceeds remaining quantity`,
            'error'
          );
          return;
        }
        if (!isFractionalUnit(soldUnit) && !Number.isInteger(qty)) {
          addToast(
            language === 'mm'
              ? `${displayName} (${soldUnit}) အတွက် ကိန်းပြည့်အရေအတွက်သာ ထည့်သွင်းနိုင်ပါသည်`
              : `${displayName} (${soldUnit}) requires a whole number quantity`,
            'error'
          );
          return;
        }
        parsedItems.push({ saleItemId: item.id, quantity: qty });
      }

      if (parsedItems.length === 0) {
        addToast(
          t(
            'Please enter quantity for at least one item to refund',
            'ပြန်အမ်းမည့် ပစ္စည်းအရေအတွက် အနည်းဆုံး ၁ ခု ထည့်ပါ'
          ),
          'error'
        );
        return;
      }
      itemsPayload = parsedItems;
    }

    setProcessing(true);
    try {
      const res = await fetch(`/api/sales/${sale.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: actionType,
          reason: trimmedReason,
          refundMethod,
          items: itemsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(
          data.error || t('Failed to update sale', 'အရောင်းအခြေအနေပြောင်းမရပါ'),
          'error'
        );
        return;
      }

      addToast(
        actionType === 'VOIDED'
          ? t('Sale voided successfully', 'အရောင်းပယ်ဖျက်ပြီးပါပြီ')
          : t('Sale refunded successfully', 'အရောင်းပြန်အမ်းပြီးပါပြီ'),
        'success'
      );
      onSuccess(data);
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-lg"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: actionType === 'PARTIALLY_REFUNDED' ? 620 : 480 }}
      >
        <div className="modal-header">
          <h2 className="modal-title">
            {actionType === 'VOIDED'
              ? t('Void Sale', 'အရောင်းပယ်ဖျက်ရန်')
              : actionType === 'PARTIALLY_REFUNDED'
                ? t('Partial Item Refund', 'ပစ္စည်းအချို့သာ ပြန်အမ်းရန်')
                : t('Refund Sale', 'အရောင်းပြန်အမ်းရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          {actionType === 'PARTIALLY_REFUNDED' ? (
            <div style={{ marginBottom: 'var(--space-md)' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 8 }}>
                {t(
                  'Enter the quantity to refund for each item:',
                  'ပြန်အမ်းလိုသည့် ပစ္စည်းအရေအတွက်ကို ထည့်သွင်းပါ -'
                )}
              </div>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('Product', 'ကုန်ပစ္စည်း')}</th>
                      <th style={{ textAlign: 'center' }}>{t('Remaining', 'ကျန်ရှိ')}</th>
                      <th style={{ textAlign: 'right' }}>{t('Refund Qty', 'ပြန်အမ်းမည့်အရေအတွက်')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sale.items?.map((item) => {
                      const remaining = Math.max(
                        0,
                        Number(item.quantity) - Number(item.refundedQuantity || 0)
                      );
                      const soldUnit = item.unitName || item.product?.unit || 'pcs';
                      const fractional = isFractionalUnit(soldUnit);
                      return (
                        <tr key={item.id}>
                          <td>
                            <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                              {language === 'mm' && item.product?.nameMm
                                ? item.product.nameMm
                                : item.product?.name || 'Item'}
                            </div>
                            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                              {formatCurrency(item.unitPrice)} / {soldUnit}
                            </div>
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                            {formatQuantity(remaining, soldUnit)} {soldUnit}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <input
                              type="number"
                              className="input"
                              disabled={remaining <= 0}
                              min="0"
                              max={remaining}
                              step={fractional ? '0.01' : '1'}
                              value={refundQuantities[item.id] ?? '0'}
                              onChange={(e) =>
                                setRefundQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              style={{ width: 96, textAlign: 'right', marginLeft: 'auto' }}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p
              style={{
                fontSize: 'var(--text-sm)',
                color: 'var(--text-secondary)',
                lineHeight: 1.6,
              }}
            >
              {language === 'mm' ? (
                <>
                  ဘောင်ချာ <strong style={{ color: 'var(--text-primary)' }}>{sale.invoiceNumber}</strong>{' '}
                  (စုစုပေါင်း{' '}
                  <strong style={{ color: 'var(--primary)' }}>
                    {formatCurrency(sale.totalAmount)}
                  </strong>
                  ) ကို{' '}
                  {actionType === 'VOIDED' ? 'ပယ်ဖျက်' : 'ပြန်အမ်း'}ရန် သေချာပါသလား?
                </>
              ) : (
                <>
                  Are you sure you want to {actionType === 'VOIDED' ? 'void' : 'refund'} sale{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>{sale.invoiceNumber}</strong> for{' '}
                  <strong style={{ color: 'var(--primary)' }}>
                    {formatCurrency(sale.totalAmount)}
                  </strong>
                  ?
                </>
              )}
            </p>
          )}

          {hasUnaccountedRepaidCredit && (
            <div
              style={{
                marginTop: 'var(--space-md)',
                padding: 'var(--space-sm) var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--warning-light)',
                color: 'var(--warning)',
                fontSize: 'var(--text-xs)',
                lineHeight: 1.5,
              }}
            >
              {t(
                'This credit invoice has prior repayments without a linked payment channel. Please select Cash, Mobile Banking, or Card below so the customer refund is recorded accurately.',
                'ဤအကြွေးဘောင်ချာတွင် ချိတ်ဆက်ထားခြင်းမရှိသော အကြွေးဆပ်မှတ်တမ်း ရှိနေပါသည်။ ဖောက်သည်ထံ ပြန်အမ်းငွေ တိကျစွာမှတ်တမ်းတင်နိုင်ရန် အောက်ပါ ငွေသား၊ မိုဘိုင်းဘဏ် သို့မဟုတ် ကတ် နည်းလမ်းတစ်ခုကို ရွေးချယ်ပေးပါ။'
              )}
            </div>
          )}

          {hasLinkedRepaidCredit && refundMethod === 'ORIGINAL' && (
            <div
              style={{
                marginTop: 'var(--space-md)',
                padding: 'var(--space-sm) var(--space-md)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--info-light)',
                color: 'var(--info)',
                fontSize: 'var(--text-xs)',
                lineHeight: 1.5,
              }}
            >
              {linkedCashRepaid > 0
                ? t(
                    `Linked debt repayments (${formatCurrency(linkedTotalRepaid)}, including ${formatCurrency(linkedCashRepaid)} cash) will be refunded through their original payment channels automatically.`,
                    `ချိတ်ဆက်ထားသော အကြွေးဆပ်ငွေ (${formatCurrency(linkedTotalRepaid)} — ငွေသား ${formatCurrency(linkedCashRepaid)} အပါအဝင်) ကို မူလငွေပေးချေမှုနည်းလမ်းအတိုင်း အလိုအလျောက် ပြန်အမ်းပေးမည်ဖြစ်ပါသည်။`
                  )
                : t(
                    `Linked non-cash debt repayments (${formatCurrency(linkedTotalRepaid)}) will be recorded against their original channel. Select Cash if returning physical cash from the drawer.`,
                    `ချိတ်ဆက်ထားသော ငွေသားမဟုတ်သည့် အကြွေးဆပ်ငွေ (${formatCurrency(linkedTotalRepaid)}) ကို မူလနည်းလမ်းအတိုင်း မှတ်တမ်းတင်ပါမည်။ အံဆွဲမှ ငွေသားပြန်အမ်းလိုပါက ငွေသားကို ရွေးပါ။`
                  )}
            </div>
          )}

          <div className="input-group" style={{ marginTop: 'var(--space-md)' }}>
            <label className="input-label">
              {t('Refund Method', 'ပြန်အမ်းမည့် ငွေပေးချေမှုနည်းလမ်း')}
            </label>
            <select
              className="input"
              value={refundMethod}
              onChange={(e) =>
                setRefundMethod(e.target.value as 'ORIGINAL' | 'CASH' | 'MOBILE_BANKING' | 'CARD')
              }
            >
              <option value="ORIGINAL">
                {t('Original Payment Method', 'မူလငွေပေးချေမှုနည်းလမ်းအတိုင်း')} ({getPaymentMethodLabel(sale.paymentMethod, t)})
              </option>
              <option value="CASH">
                {t(
                  'Refund as Cash (Deduct from Cash Drawer)',
                  'ငွေသားဖြင့် ပြန်အမ်းမည် (အံဆွဲမှနှုတ်မည်)'
                )}
              </option>
              <option value="MOBILE_BANKING">
                {t(
                  'Refund via Mobile Banking (KBZPay / WavePay)',
                  'မိုဘိုင်းဘဏ်ဖြင့် ပြန်အမ်းမည် (KBZPay / WavePay)'
                )}
              </option>
              <option value="CARD">
                {t('Refund via Card / Bank', 'ကတ် / ဘဏ်ဖြင့် ပြန်အမ်းမည်')}
              </option>
            </select>
          </div>

          <div className="input-group" style={{ marginTop: 'var(--space-md)' }}>
            <label className="input-label">{t('reasonLabel')} *</label>
            <textarea
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('enterReason')}
              rows={3}
              maxLength={500}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={processing}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button
            className="btn btn-danger"
            onClick={handleSubmit}
            disabled={processing || !reason.trim() || hasUnaccountedRepaidCredit}
          >
            {processing
              ? t('Processing...', 'ဆောင်ရွက်နေသည်...')
              : actionType === 'VOIDED'
                ? t('Void Sale', 'အရောင်းပယ်ဖျက်ရန်')
                : t('Refund Sale', 'အရောင်းပြန်အမ်းရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
