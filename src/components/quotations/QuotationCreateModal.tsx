'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, isFractionalUnit } from '@/lib/utils';
import { calculateLineAmounts } from '@/lib/saleCalculator';
import { Trash2, X } from '@/components/ui/Icons';
import type { QuotationDTO } from '@/types';
import {
  type CustomerOption,
  type ProductOption,
  type DraftQuoteRow,
  defaultValidDate,
} from '@/components/quotations/quotationHelpers';

interface QuotationCreateModalProps {
  isOpen: boolean;
  customers: CustomerOption[];
  products: ProductOption[];
  defaultTaxRate: number;
  canOverridePrice: boolean;
  onCreated: (created: QuotationDTO) => void;
  onClose: () => void;
}

const EMPTY_ROW: DraftQuoteRow = {
  productId: '',
  productUnitId: '',
  quantity: '1',
  unitPrice: '0',
  discount: '0',
};

export function QuotationCreateModal({
  isOpen,
  customers,
  products,
  defaultTaxRate,
  canOverridePrice,
  onCreated,
  onClose,
}: QuotationCreateModalProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [validUntil, setValidUntil] = useState(defaultValidDate);
  const [discountStr, setDiscountStr] = useState('0');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<DraftQuoteRow[]>([{ ...EMPTY_ROW }]);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const subtotal = rows.reduce((sum, r) => {
    const qty = parseFloat(r.quantity) || 0;
    if (!r.productId || qty <= 0) return sum;
    const { total } = calculateLineAmounts(
      parseFloat(r.unitPrice) || 0,
      qty,
      parseFloat(r.discount) || 0
    );
    return sum + total;
  }, 0);
  const discountAmount = Math.min(subtotal, Math.max(0, Math.round(parseFloat(discountStr) || 0)));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(taxable * (defaultTaxRate / 100));
  const totalAmount = taxable + taxAmount;

  function handleSelectProduct(idx: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    setRows((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              productId,
              productUnitId: '',
              unitPrice: product ? String(product.sellingPrice) : '0',
            }
          : row
      )
    );
  }

  function handleSelectUnit(idx: number, productUnitId: string) {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const product = products.find((p) => p.id === row.productId);
        if (!product) return row;
        if (!productUnitId) {
          return { ...row, productUnitId: '', unitPrice: String(product.sellingPrice) };
        }
        const unit = product.productUnits.find((u) => u.id === productUnitId);
        return {
          ...row,
          productUnitId,
          unitPrice: unit ? String(unit.sellingPrice) : row.unitPrice,
        };
      })
    );
  }

  async function handleCreateQuotation() {
    const validRows = rows.filter((r) => r.productId && (parseFloat(r.quantity) || 0) > 0);
    if (validRows.length === 0) {
      addToast(t('Add at least one product item', 'ကုန်ပစ္စည်း အနည်းဆုံး ၁ ခု ထည့်ပါ'), 'error');
      return;
    }

    setSaving(true);
    try {
      const itemsPayload = validRows.map((r) => {
        const product = products.find((p) => p.id === r.productId);
        const unit = product?.productUnits.find((u) => u.id === r.productUnitId);
        return {
          productId: r.productId,
          quantity: parseFloat(r.quantity) || 1,
          unitName: unit ? unit.unitName : product?.unit || null,
          unitFactor: unit ? unit.conversionFactor : 1,
          unitPrice: parseFloat(r.unitPrice) || 0,
          discount: parseFloat(r.discount) || 0,
        };
      });

      const res = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customerId || null,
          customerName: customerId ? null : customerName.trim() || null,
          customerPhone: customerId ? null : customerPhone.trim() || null,
          items: itemsPayload,
          discountAmount,
          taxRate: defaultTaxRate,
          validUntil,
          status: 'SENT',
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to create quotation', 'ကမ်းလှမ်းလွှာ ဖန်တီးမရပါ'), 'error');
        return;
      }
      setRows([{ ...EMPTY_ROW }]);
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setDiscountStr('0');
      setNotes('');
      addToast(t('Quotation created', 'ဈေးနှုန်းကမ်းလှမ်းလွှာ ဖန်တီးပြီးပါပြီ'), 'success');
      onCreated(data);
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 780 }}>
        <div className="modal-header">
          <h2 className="modal-title">{t('Create Quotation', 'ဈေးနှုန်းကမ်းလှမ်းလွှာအသစ်')}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-sm)' }}>
            <div className="input-group">
              <label className="input-label">{t('Saved Customer', 'ဖောက်သည်ရွေးရန်')}</label>
              <select
                className="input"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">{t('-- Custom / Walk-in --', '-- အသစ်ရိုက်ထည့်ရန် --')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>
            {!customerId && (
              <>
                <div className="input-group">
                  <label className="input-label">{t('Company / Name', 'ကုမ္ပဏီ / အမည်')}</label>
                  <input
                    type="text"
                    className="input"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t('Buyer name', 'ဝယ်သူအမည်')}
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">{t('Phone', 'ဖုန်း')}</label>
                  <input
                    type="text"
                    className="input"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="09-xxxxxxx"
                  />
                </div>
              </>
            )}
            <div className="input-group">
              <label className="input-label">{t('Valid Until', 'သက်တမ်းကုန်ရက်')} *</label>
              <input
                type="date"
                className="input"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex justify-between items-center" style={{ marginBottom: 6 }}>
              <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                {t('Quotation Items', 'ပစ္စည်းစာရင်း')}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setRows((prev) => [...prev, { ...EMPTY_ROW }])}
              >
                + {t('Add Item', 'ပစ္စည်းထပ်ထည့်')}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {rows.map((row, idx) => {
                const product = products.find((p) => p.id === row.productId);
                const activeUnitName =
                  (row.productUnitId
                    ? product?.productUnits.find((u) => u.id === row.productUnitId)?.unitName
                    : product?.unit) || 'pcs';
                const fractional = isFractionalUnit(activeUnitName);
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '2fr 1fr 80px 100px 90px 32px',
                      gap: 6,
                      alignItems: 'center',
                    }}
                  >
                    <select
                      className="input"
                      value={row.productId}
                      onChange={(e) => handleSelectProduct(idx, e.target.value)}
                    >
                      <option value="">{t('Select product...', 'ပစ္စည်းရွေးပါ...')}</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                    <select
                      className="input"
                      value={row.productUnitId}
                      disabled={!product || product.productUnits.length === 0}
                      onChange={(e) => handleSelectUnit(idx, e.target.value)}
                    >
                      <option value="">{product?.unit || 'pcs'}</option>
                      {(product?.productUnits ?? []).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.unitName} (×{u.conversionFactor})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={fractional ? '0.01' : '1'}
                      step={fractional ? 'any' : '1'}
                      className="input"
                      value={row.quantity}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                        )
                      }
                      placeholder="Qty"
                    />
                    <input
                      type="number"
                      min="0"
                      className="input"
                      disabled={!canOverridePrice}
                      value={row.unitPrice}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r))
                        )
                      }
                      placeholder="Price"
                    />
                    <input
                      type="number"
                      min="0"
                      className="input"
                      disabled={!canOverridePrice}
                      value={row.discount}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, discount: e.target.value } : r))
                        )
                      }
                      placeholder="Disc"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={rows.length <= 1}
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
            <div className="input-group">
              <label className="input-label">{t('Overall Discount (MMK)', 'စုစုပေါင်းလျှော့ဈေး (ကျပ်)')}</label>
              <input
                type="number"
                min="0"
                className="input"
                disabled={!canOverridePrice}
                value={discountStr}
                onChange={(e) => setDiscountStr(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label className="input-label">{t('Notes / Terms', 'မှတ်စု / စည်းကမ်းချက်')}</label>
              <input
                type="text"
                className="input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('e.g. Delivery within 2 days', 'ဥပမာ ၂ ရက်အတွင်း ပို့ဆောင်ပေးမည်')}
              />
            </div>
          </div>

          <div
            style={{
              padding: 'var(--space-md)',
              background: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {t('Subtotal', 'စုစုပေါင်း')}: {formatCurrency(subtotal)} ·{' '}
              {t('Tax', 'အခွန်')} ({defaultTaxRate}%): {formatCurrency(taxAmount)}
            </div>
            <div style={{ fontSize: 'var(--text-xl)', fontWeight: 800, color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
              {formatCurrency(totalAmount)}
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-primary" onClick={handleCreateQuotation} disabled={saving}>
            {saving ? t('Saving...', 'သိမ်းနေသည်...') : t('Create & Preview', 'ဖန်တီးပြီး ကြည့်ရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
