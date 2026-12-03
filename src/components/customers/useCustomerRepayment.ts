'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import type {
  CustomerData,
  CustomerRepaymentRecord,
} from '@/components/customers/CustomerModals';
import type { DebtRepaymentReceiptData } from '@/components/customers/DebtRepaymentReceiptModal';

interface UseCustomerRepaymentOptions {
  onRepaymentRecorded: (
    customerId: string,
    updatedBalance: number,
    entry: CustomerRepaymentRecord
  ) => void;
}

export function useCustomerRepayment({
  onRepaymentRecorded,
}: UseCustomerRepaymentOptions) {
  const router = useRouter();
  const { addToast } = useToast();
  const { t } = useI18n();

  const [repayTarget, setRepayTarget] = useState<CustomerData | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'CASH' | 'CARD' | 'MOBILE_BANKING'>('CASH');
  const [repayReference, setRepayReference] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repaying, setRepaying] = useState(false);
  const [repaymentReceipt, setRepaymentReceipt] =
    useState<DebtRepaymentReceiptData | null>(null);

  function openRepayModal(customer: CustomerData) {
    setRepayTarget(customer);
    setRepayAmount(String(customer.creditBalance || 0));
    setRepayMethod('CASH');
    setRepayReference('');
    setRepayNotes('');
  }

  async function handleRepayDebt() {
    if (!repayTarget) return;
    const amt = parseFloat(repayAmount);
    if (!amt || amt <= 0) {
      addToast(
        t('Please enter a valid repayment amount', 'ပေးဆပ်မည့်ပမာဏ အမှန်ထည့်ပါ'),
        'error'
      );
      return;
    }

    setRepaying(true);
    try {
      const res = await fetch(`/api/customers/${repayTarget.id}/repay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          method: repayMethod,
          reference: repayReference.trim() || undefined,
          notes: repayNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(
          data.error || t('Failed to record repayment', 'အကြွေးဆပ်မှု မှတ်တမ်းတင်မရပါ'),
          'error'
        );
        return;
      }

      const updatedBalance =
        typeof data.newCreditBalance === 'number'
          ? data.newCreditBalance
          : Math.max(0, (repayTarget.creditBalance ?? 0) - amt);

      const newRepaymentEntry: CustomerRepaymentRecord = {
        id: data.payment?.id || `PAY-${Date.now()}`,
        amount: amt,
        method: repayMethod,
        reference: repayReference.trim() || null,
        notes: repayNotes.trim() || null,
        createdAt: data.payment?.createdAt || new Date().toISOString(),
      };

      onRepaymentRecorded(repayTarget.id, updatedBalance, newRepaymentEntry);
      router.refresh();

      addToast(
        t('Debt repayment recorded successfully', 'အကြွေးဆပ်မှု မှတ်တမ်းတင်ပြီးပါပြီ'),
        'success'
      );
      setRepaymentReceipt({
        paymentId: data.payment?.id || `PAY-${Date.now()}`,
        customerName: repayTarget.name,
        customerPhone: repayTarget.phone,
        previousBalance:
          typeof data.previousBalance === 'number'
            ? data.previousBalance
            : repayTarget.creditBalance ?? amt,
        paidAmount: amt,
        newCreditBalance: updatedBalance,
        method: repayMethod,
        reference: repayReference.trim() || null,
        notes: repayNotes.trim() || null,
        receivedBy: data.receivedBy || 'Cashier',
        paidAt: data.payment?.createdAt || new Date().toISOString(),
      });
      setRepayTarget(null);
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setRepaying(false);
    }
  }

  return {
    repayTarget,
    setRepayTarget,
    repayAmount,
    setRepayAmount,
    repayMethod,
    setRepayMethod,
    repayReference,
    setRepayReference,
    repayNotes,
    setRepayNotes,
    repaying,
    repaymentReceipt,
    setRepaymentReceipt,
    openRepayModal,
    handleRepayDebt,
  };
}
