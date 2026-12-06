'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { CreditCard } from '@/components/ui/Icons';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';
import {
  SubscriptionInvoiceModal,
  type SubscriptionInvoiceItem,
} from '@/components/billing/SubscriptionInvoiceModal';
import {
  deriveBillingPlanEligibility,
  type BillingSummaryData,
} from '@/components/billing/billingHelpers';
import { BillingPlanUsageCard } from '@/components/billing/BillingPlanUsageCard';
import { BillingSlipFormCard } from '@/components/billing/BillingSlipFormCard';
import { BillingVoucherCard } from '@/components/billing/BillingVoucherCard';
import { BillingHistoryTables } from '@/components/billing/BillingHistoryTables';

export type { BillingSummaryData } from '@/components/billing/billingHelpers';

interface BillingClientProps {
  initialData: BillingSummaryData;
  canEditBilling: boolean;
}

export function BillingClient({ initialData, canEditBilling }: BillingClientProps) {
  const router = useRouter();
  const { t } = useI18n();

  const [data, setData] = useState<BillingSummaryData>(initialData);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoiceItem | null>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const {
    paidPlans,
    selectablePaidPlans,
    isIndefiniteActivePaid,
    reachedPendingLimit,
  } = deriveBillingPlanEligibility(data);

  async function refreshBilling() {
    const res = await fetch('/api/billing/summary', { cache: 'no-store' });
    if (res.ok) {
      setData(await res.json());
    }
    router.refresh();
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CreditCard size={22} strokeWidth={1.75} style={{ color: 'var(--primary)' }} />
            {t('Subscription & Billing', 'Plan စာရင်းသွင်းမှုနှင့် ငွေပေးချေခြင်း')}
          </h1>
          <p className="page-subtitle mm-text">
            {t(
              'Monitor store quotas, upgrade via KBZPay / WavePay, redeem vouchers, and print billing receipts.',
              'ဆိုင်အသုံးပြုမှုပမာဏ စစ်ဆေးခြင်း၊ KBZPay / WavePay ဖြင့် သက်တမ်းတိုးခြင်းနှင့် Voucher အသုံးပြုခြင်း။'
            )}
          </p>
        </div>
      </div>

      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        <BillingPlanUsageCard
          store={data.store}
          usage={data.usage}
          isIndefiniteActivePaid={isIndefiniteActivePaid}
        />

        {canEditBilling && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
              gap: 'var(--space-lg)',
              alignItems: 'start',
            }}
          >
            <BillingSlipFormCard
              storePlanCode={data.store.planCode}
              effectivePlanCode={data.store.effectivePlanCode}
              paidPlans={paidPlans}
              selectablePaidPlans={selectablePaidPlans}
              addonPricing={data.addonPricing}
              isIndefiniteActivePaid={isIndefiniteActivePaid}
              reachedPendingLimit={reachedPendingLimit}
              paymentConfig={data.paymentConfig}
              onPreviewImage={setPreviewImage}
              onSubmitted={refreshBilling}
            />

            <BillingVoucherCard
              storePlanCode={data.store.planCode}
              paymentConfig={data.paymentConfig}
              onRedeemed={refreshBilling}
            />
          </div>
        )}

        <BillingHistoryTables
          requests={data.requests}
          invoices={data.invoices}
          onPreviewImage={setPreviewImage}
          onSelectInvoice={setSelectedInvoice}
        />
      </div>

      <ImageLightboxModal
        isOpen={Boolean(previewImage)}
        src={previewImage?.src || ''}
        alt={previewImage?.title || 'Preview'}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />

      <SubscriptionInvoiceModal
        invoice={selectedInvoice}
        storeName={data.store.name}
        onClose={() => setSelectedInvoice(null)}
      />
    </>
  );
}
