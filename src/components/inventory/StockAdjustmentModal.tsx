'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { isFractionalUnit, roundQuantity } from '@/lib/utils';
import { X } from '@/components/ui/Icons';
import type { InventoryProduct } from '@/components/inventory/StockLevelsTab';
import type { StockMovementData } from '@/components/inventory/StockMovementsTab';

interface AdjustmentForm {
  type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: string;
  reason: string;
}

const emptyAdjustment: AdjustmentForm = {
  type: 'IN',
  quantity: '',
  reason: '',
};

interface StockAdjustmentModalProps {
  product: InventoryProduct;
  onClose: () => void;
  onAdjusted: (productId: string, movement: StockMovementData) => void;
}

export function StockAdjustmentModal({
  product,
  onClose,
  onAdjusted,
}: StockAdjustmentModalProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [adjustForm, setAdjustForm] = useState<AdjustmentForm>(emptyAdjustment);
  const [adjustErrors, setAdjustErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function handleFormChange(field: keyof AdjustmentForm, value: string) {
    setAdjustForm((prev) => ({ ...prev, [field]: value }));
    if (adjustErrors[field]) {
      setAdjustErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validateAdjustment(): boolean {
    const errors: Record<string, string> = {};
    const qty = Number(adjustForm.quantity);
    const fractional = isFractionalUnit(product.unit);

    if (
      !adjustForm.quantity ||
      isNaN(qty) ||
      (adjustForm.type === 'ADJUSTMENT' ? qty < 0 : qty <= 0) ||
      (!fractional && !Number.isInteger(qty))
    ) {
      errors.quantity = fractional
        ? t('Quantity must be a valid positive number', 'အရေအတွက်သည် အပြုကိန်းဖြစ်ရပါမည်')
        : t('Quantity must be a positive integer', 'အရေအတွက်သည် အပြုကိန်းပြည့်ဖြစ်ရပါမည်');
    }

    if (adjustForm.type === 'OUT' && qty > product.stockQuantity) {
      errors.quantity = t(
        `Cannot exceed current stock (${product.stockQuantity})`,
        `လက်ရှိကုန်လက်ကျန် (${product.stockQuantity}) ထက်မကျော်ရပါ`
      );
    }

    if (!adjustForm.reason.trim()) {
      errors.reason = t('Reason is required', 'အကြောင်းပြချက်ထည့်ရန်လိုပါသည်');
    }

    setAdjustErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit() {
    if (!validateAdjustment()) return;
    setSaving(true);

    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          quantity: Number(adjustForm.quantity),
          type: adjustForm.type,
          reason: adjustForm.reason.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('Failed to adjust stock', 'ကုန်လက်ကျန်ချိန်ညှိမရပါ'), 'error');
        return;
      }

      onAdjusted(product.id, data);
      onClose();
    } catch {
      addToast(
        t('Network error. Please try again.', 'ကွန်ရက်ချို့ယွင်းချက်။ ထပ်ကြိုးစားပါ။'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <h2 className="modal-title">{t('Adjust Stock', 'ကုန်လက်ကျန်ချိန်ညှိရန်')}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <div
            style={{
              padding: 'var(--space-md)',
              background: 'var(--bg-tertiary)',
              borderRadius: 'var(--radius-md)',
              marginBottom: 'var(--space-lg)',
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4 }}>{product.name}</div>
            {product.nameMm && (
              <div
                className="mm-text"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}
              >
                {product.nameMm}
              </div>
            )}
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              SKU: {product.sku} • {t('Current Stock', 'လက်ရှိကုန်လက်ကျန်')}:{' '}
              <strong
                style={{
                  color:
                    product.stockQuantity <= 0
                      ? 'var(--danger)'
                      : product.stockQuantity <= product.lowStockThreshold
                        ? 'var(--warning)'
                        : 'var(--success)',
                }}
              >
                {product.stockQuantity}
              </strong>{' '}
              {product.unit}
            </div>
          </div>

          <div className="input-group">
            <label className="input-label">
              {t('Movement Type *', 'အဝင်အထွက်အမျိုးအစား *')}
            </label>
            <select
              className="input"
              value={adjustForm.type}
              onChange={(e) => handleFormChange('type', e.target.value)}
            >
              <option value="IN">
                {t(
                  'Stock In — Add to current stock',
                  'ကုန်ပစ္စည်းအဝင် — လက်ရှိကုန်လက်ကျန်သို့ထည့်ရန်'
                )}
              </option>
              <option value="OUT">
                {t(
                  'Stock Out — Remove from current stock',
                  'ကုန်ပစ္စည်းအထွက် — လက်ရှိကုန်လက်ကျန်မှနှုတ်ရန်'
                )}
              </option>
              <option value="ADJUSTMENT">
                {t(
                  'Adjustment — Set exact quantity',
                  'ချိန်ညှိမှု — အတိအကျပမာဏသတ်မှတ်ရန်'
                )}
              </option>
            </select>
          </div>

          <div className="input-group">
            <label className="input-label">
              {adjustForm.type === 'ADJUSTMENT'
                ? t('New Stock Quantity *', 'အသစ်ကုန်လက်ကျန် *')
                : t('Quantity *', 'အရေအတွက် *')}
            </label>
            <input
              type="number"
              min="0"
              step={isFractionalUnit(product.unit) ? '0.01' : '1'}
              className={`input ${adjustErrors.quantity ? 'input-error' : ''}`}
              placeholder={
                adjustForm.type === 'ADJUSTMENT'
                  ? t('Enter exact stock count', 'အတိအကျကုန်လက်ကျန်ထည့်ပါ')
                  : t('Enter quantity', 'အရေအတွက်ထည့်ပါ')
              }
              value={adjustForm.quantity}
              onChange={(e) => handleFormChange('quantity', e.target.value)}
              style={{ fontFamily: 'var(--font-mono)' }}
            />
            {adjustErrors.quantity && (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                {adjustErrors.quantity}
              </span>
            )}
            {adjustForm.quantity && !adjustErrors.quantity && (
              <div
                style={{
                  fontSize: 'var(--text-xs)',
                  color: 'var(--text-muted)',
                  marginTop: 4,
                }}
              >
                {adjustForm.type === 'IN' && (
                  <>
                    {t('New stock will be', 'အသစ်ကုန်လက်ကျန်')}:{' '}
                    {roundQuantity(product.stockQuantity + Number(adjustForm.quantity))}{' '}
                    {product.unit}
                  </>
                )}
                {adjustForm.type === 'OUT' && (
                  <>
                    {t('New stock will be', 'အသစ်ကုန်လက်ကျန်')}:{' '}
                    {roundQuantity(product.stockQuantity - Number(adjustForm.quantity))}{' '}
                    {product.unit}
                  </>
                )}
                {adjustForm.type === 'ADJUSTMENT' && (
                  <>
                    {t('Stock will be set to', 'ကုန်လက်ကျန်သတ်မှတ်မည်')}:{' '}
                    {roundQuantity(Number(adjustForm.quantity))} {product.unit}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="input-group">
            <label className="input-label">{t('Reason *', 'အကြောင်းပြချက် *')}</label>
            <textarea
              className={`input ${adjustErrors.reason ? 'input-error' : ''}`}
              rows={3}
              placeholder={t(
                'e.g. New shipment received, Physical count correction, etc.',
                'ဥပမာ - ကုန်ပစ္စည်းအသစ်ရရှိခြင်း၊ ကုန်လက်ကျန်ရေတွက်ချက် ပြင်ဆင်ခြင်း စသည်တို့'
              )}
              value={adjustForm.reason}
              onChange={(e) => handleFormChange('reason', e.target.value)}
              style={{ resize: 'vertical' }}
            />
            {adjustErrors.reason && (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                {adjustErrors.reason}
              </span>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            {saving
              ? t('Saving...', 'သိမ်းနေသည်...')
              : t('Adjust Stock', 'ကုန်လက်ကျန်ချိန်ညှိရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
