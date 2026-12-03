'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { useCartStore } from '@/store/cartStore';
import { formatCurrency, formatDate } from '@/lib/utils';
import { FileText, Plus, Printer, ShoppingCart, Ban } from '@/components/ui/Icons';
import type { QuotationDTO } from '@/types';
import {
  type CustomerOption,
  type ProductOption,
  isQuotationExpired,
  buildPosCartFromQuotation,
} from '@/components/quotations/quotationHelpers';
import { QuotationCreateModal } from '@/components/quotations/QuotationCreateModal';
import { QuotationPrintModal } from '@/components/quotations/QuotationPrintModal';

interface QuotationsClientProps {
  initialQuotations: QuotationDTO[];
  customers: CustomerOption[];
  products: ProductOption[];
  defaultTaxRate: number;
  currentUserId?: string;
  canEdit?: boolean;
  canManageAll?: boolean;
  canOverridePrice?: boolean;
}

export function QuotationsClient({
  initialQuotations,
  customers,
  products,
  defaultTaxRate,
  currentUserId,
  canEdit = true,
  canManageAll = true,
  canOverridePrice = true,
}: QuotationsClientProps) {
  const router = useRouter();
  const { t } = useI18n();
  const { addToast } = useToast();

  const [quotations, setQuotations] = useState<QuotationDTO[]>(initialQuotations);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [printTarget, setPrintTarget] = useState<QuotationDTO | null>(null);

  function handleLoadToPos(quote: QuotationDTO) {
    if (quote.status === 'CONVERTED' || quote.status === 'CANCELLED') {
      addToast(t('This quotation cannot be converted', 'ဤကမ်းလှမ်းလွှာကို အရောင်းပြောင်းမရပါ'), 'error');
      return;
    }
    if (isQuotationExpired(quote)) {
      addToast(
        t('This quotation has expired and cannot be loaded to POS', 'ဤကမ်းလှမ်းလွှာ သက်တမ်းကုန်သွားပြီဖြစ်၍ POS သို့ ထည့်မရပါ'),
        'error'
      );
      return;
    }

    const { cartItems, skippedInactive, brokenUnits, insufficientStock, matchedCustomer } =
      buildPosCartFromQuotation(quote, products, customers);

    if (brokenUnits.length > 0) {
      addToast(
        t(
          `Cannot load quotation: packaging unit changed or removed for ${brokenUnits.join(', ')}`,
          `ထုပ်ပိုးမှုယူနစ် ပြောင်းလဲထားသည် သို့မဟုတ် မရှိတော့သဖြင့် POS သို့ ထည့်မရပါ: ${brokenUnits.join(', ')}`
        ),
        'error'
      );
      return;
    }

    if (insufficientStock.length > 0) {
      addToast(
        t(
          `Cannot load quotation: insufficient stock for ${insufficientStock.join(', ')}`,
          `လက်ကျန်မလုံလောက်သဖြင့် POS သို့ ထည့်မရပါ: ${insufficientStock.join(', ')}`
        ),
        'error'
      );
      return;
    }

    if (cartItems.length === 0) {
      addToast(t('No active products available to load', 'POS ထဲထည့်ရန် ပစ္စည်းမရှိပါ'), 'error');
      return;
    }

    if (skippedInactive.length > 0) {
      addToast(
        t(
          `Skipped inactive product(s): ${skippedInactive.join(', ')}`,
          `ပိတ်ထားသော ပစ္စည်းများကို ချန်လှပ်ခဲ့ပါသည်: ${skippedInactive.join(', ')}`
        ),
        'warning'
      );
    }

    useCartStore.getState().loadQuotationItems(
      quote.id,
      cartItems,
      quote.discountAmount || 0,
      matchedCustomer
        ? {
            id: matchedCustomer.id,
            name: matchedCustomer.name,
            phone: matchedCustomer.phone,
            loyaltyPoints: matchedCustomer.loyaltyPoints,
            creditBalance: matchedCustomer.creditBalance,
            creditLimit: matchedCustomer.creditLimit,
          }
        : null
    );
    addToast(
      t(
        `Loaded ${quote.quoteNumber} into POS Cart`,
        `${quote.quoteNumber} ကို POS ဈေးခြင်းထဲ ထည့်ပြီးပါပြီ`
      ),
      'success'
    );
    router.push('/pos');
  }

  async function handleCancelQuotation(id: string) {
    try {
      const res = await fetch(`/api/quotations/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to cancel quotation', 'ပယ်ဖျက်မရပါ'), 'error');
        return;
      }
      setQuotations((prev) => prev.map((q) => (q.id === id ? data : q)));
      addToast(t('Quotation cancelled', 'ပယ်ဖျက်ပြီးပါပြီ'), 'info');
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    }
  }

  function getStatusBadge(q: QuotationDTO) {
    const expired =
      q.status !== 'CONVERTED' &&
      q.status !== 'CANCELLED' &&
      new Date(q.validUntil).getTime() < Date.now();
    if (q.status === 'CONVERTED') return { label: t('Converted', 'အရောင်းပြောင်းပြီး'), cls: 'badge-success' };
    if (q.status === 'CANCELLED') return { label: t('Cancelled', 'ပယ်ဖျက်ပြီး'), cls: 'badge-danger' };
    if (expired || q.status === 'EXPIRED') return { label: t('Expired', 'သက်တမ်းကုန်'), cls: 'badge-warning' };
    return { label: t('Active Quote', 'အသုံးပြုနိုင်'), cls: 'badge-primary' };
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Quotations & Proforma', 'ဈေးနှုန်းကမ်းလှမ်းလွှာများ')}</h1>
          <p className="page-subtitle mm-text">
            {t(
              'Prepare A4 Proforma Quotations for wholesale buyers and convert to POS sale in 1 click',
              'လက္ကား/ကုမ္ပဏီဖောက်သည်များအတွက် A4 ဈေးနှုန်းကမ်းလှမ်းလွှာ ထုတ်ပေးပြီး တစ်ချက်နှိပ်ရုံဖြင့် POS အရောင်းပြောင်းနိုင်ပါသည်'
            )}
          </p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={() => setShowCreateModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('New Quotation', 'ကမ်းလှမ်းလွှာအသစ်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        {quotations.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <FileText size={28} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">{t('No quotations yet', 'ကမ်းလှမ်းလွှာ မရှိသေးပါ')}</div>
            <div className="empty-state-text">
              {t(
                'Create your first Proforma Quotation to share pricing with corporate or wholesale customers.',
                'လက္ကား/ကုမ္ပဏီဖောက်သည်များအတွက် ပထမဆုံး ဈေးနှုန်းကမ်းလှမ်းလွှာ ဖန်တီးပါ။'
              )}
            </div>
            {canEdit && (
              <button
                className="btn btn-primary"
                onClick={() => setShowCreateModal(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={16} strokeWidth={2} />
                {t('New Quotation', 'ကမ်းလှမ်းလွှာအသစ်')}
              </button>
            )}
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Quote #', 'အမှတ်စဉ်')}</th>
                  <th>{t('Customer', 'ဖောက်သည်')}</th>
                  <th>{t('Items', 'ပစ္စည်း')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Total', 'စုစုပေါင်း')}</th>
                  <th>{t('Valid Until', 'သက်တမ်းကုန်ရက်')}</th>
                  <th>{t('Status', 'အခြေအနေ')}</th>
                  <th style={{ width: 150 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((q) => {
                  const badge = getStatusBadge(q);
                  return (
                    <tr key={q.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {q.quoteNumber}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {q.customer?.name || q.customerName || t('Walk-in', 'လက်လီဝယ်သူ')}
                        </div>
                        {(q.customer?.phone || q.customerPhone) && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            {q.customer?.phone || q.customerPhone}
                          </div>
                        )}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{q.items?.length ?? 0}</td>
                      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--primary)' }}>
                        {formatCurrency(q.totalAmount)}
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>{formatDate(q.validUntil)}</td>
                      <td>
                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setPrintTarget(q)}
                            title={t('Print A4 Quotation', 'A4 ကမ်းလှမ်းလွှာ ထုတ်ရန်')}
                          >
                            <Printer size={15} strokeWidth={1.75} />
                          </button>
                          {q.status !== 'CONVERTED' && q.status !== 'CANCELLED' && (
                            <>
                              {!isQuotationExpired(q) && (
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleLoadToPos(q)}
                                  title={t('Convert to POS Sale', 'POS အရောင်းသို့ ပြောင်းရန်')}
                                  style={{ color: 'var(--success)' }}
                                >
                                  <ShoppingCart size={15} strokeWidth={1.75} />
                                </button>
                              )}
                              {(canManageAll || (canEdit && (!currentUserId || q.userId === currentUserId))) && (
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleCancelQuotation(q.id)}
                                  title={t('Cancel', 'ပယ်ဖျက်ရန်')}
                                  style={{ color: 'var(--danger)' }}
                                >
                                  <Ban size={15} strokeWidth={1.75} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <QuotationCreateModal
        isOpen={showCreateModal}
        customers={customers}
        products={products}
        defaultTaxRate={defaultTaxRate}
        canOverridePrice={canOverridePrice}
        onCreated={(created) => {
          setQuotations((prev) => [created, ...prev]);
          setShowCreateModal(false);
          setPrintTarget(created);
        }}
        onClose={() => setShowCreateModal(false)}
      />

      <QuotationPrintModal
        quotation={printTarget}
        onLoadToPos={handleLoadToPos}
        onClose={() => setPrintTarget(null)}
      />
    </>
  );
}
