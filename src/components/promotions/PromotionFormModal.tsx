'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { getMyanmarDateKey } from '@/lib/utils';
import { X } from '@/components/ui/Icons';
import type { PromotionDTO, PromotionType } from '@/types';

export interface OptionItem {
  id: string;
  name: string;
  nameMm: string | null;
  sku?: string;
}

interface PromoFormState {
  name: string;
  nameMm: string;
  code: string;
  type: PromotionType;
  discountValue: string;
  minSpend: string;
  buyQty: string;
  getQty: string;
  categoryId: string;
  productId: string;
  startDate: string;
  endDate: string;
  usageLimit: string;
  isActive: boolean;
}

function todayIsoDate(): string {
  return getMyanmarDateKey();
}

function nextMonthIsoDate(): string {
  return getMyanmarDateKey(new Date(Date.now() + 30 * 86400_000));
}

function buildInitialForm(promo: PromotionDTO | null): PromoFormState {
  if (!promo) {
    return {
      name: '',
      nameMm: '',
      code: '',
      type: 'PERCENT_OFF',
      discountValue: '10',
      minSpend: '',
      buyQty: '5',
      getQty: '1',
      categoryId: '',
      productId: '',
      startDate: todayIsoDate(),
      endDate: nextMonthIsoDate(),
      usageLimit: '',
      isActive: true,
    };
  }
  return {
    name: promo.name,
    nameMm: promo.nameMm || '',
    code: promo.code || '',
    type: promo.type,
    discountValue: String(promo.discountValue ?? 0),
    minSpend: promo.minSpend !== null && promo.minSpend !== undefined ? String(promo.minSpend) : '',
    buyQty: promo.buyQty !== null && promo.buyQty !== undefined ? String(promo.buyQty) : '5',
    getQty: promo.getQty !== null && promo.getQty !== undefined ? String(promo.getQty) : '1',
    categoryId: promo.categoryId || '',
    productId: promo.productId || '',
    startDate: getMyanmarDateKey(promo.startDate),
    endDate: getMyanmarDateKey(promo.endDate),
    usageLimit: promo.usageLimit !== null && promo.usageLimit !== undefined ? String(promo.usageLimit) : '',
    isActive: promo.isActive,
  };
}

interface PromotionFormModalProps {
  editing: PromotionDTO | null;
  categories: OptionItem[];
  products: OptionItem[];
  onSaved: (saved: PromotionDTO, isEdit: boolean) => void;
  onClose: () => void;
}

export function PromotionFormModal({
  editing,
  categories,
  products,
  onSaved,
  onClose,
}: PromotionFormModalProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [form, setForm] = useState<PromoFormState>(() => buildInitialForm(editing));
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.name.trim()) {
      addToast(t('Promotion name is required', 'ပရိုမိုးရှင်းအမည် ထည့်ပါ'), 'error');
      return;
    }
    const rawDisc = parseFloat(form.discountValue) || 0;
    if (form.type === 'PERCENT_OFF' || form.type === 'MIN_SPEND_PERCENT') {
      if (rawDisc <= 0 || rawDisc > 100) {
        addToast(
          t(
            'Percentage discount must be between 0.01% and 100%',
            'ရာခိုင်နှုန်းလျှော့ဈေးသည် 0% ထက်ကြီးပြီး 100% ထက်မပိုရပါ'
          ),
          'error'
        );
        return;
      }
    } else if (form.type === 'FIXED_OFF' || form.type === 'MIN_SPEND_FIXED') {
      if (rawDisc <= 0) {
        addToast(
          t(
            'Discount amount must be greater than 0 MMK',
            'လျှော့ဈေးပမာဏသည် 0 ကျပ်ထက် ကြီးရပါမည်'
          ),
          'error'
        );
        return;
      }
    } else if (form.type === 'BUY_X_GET_Y') {
      const bQty = parseInt(form.buyQty, 10) || 0;
      const gQty = parseInt(form.getQty, 10) || 0;
      if (bQty < 1 || gQty < 1) {
        addToast(
          t(
            'Buy Qty and Free Qty must both be at least 1',
            'ဝယ်ရမည့်အရေအတွက်နှင့် လက်ဆောင်အရေအတွက် အနည်းဆုံး ၁ ခုစီ ရှိရပါမည်'
          ),
          'error'
        );
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        nameMm: form.nameMm.trim() || null,
        code: form.code.trim().toUpperCase() || null,
        type: form.type,
        discountValue: form.type === 'BUY_X_GET_Y' ? 0 : Math.max(0, parseFloat(form.discountValue) || 0),
        minSpend:
          form.type === 'MIN_SPEND_PERCENT' || form.type === 'MIN_SPEND_FIXED'
            ? Math.max(0, parseFloat(form.minSpend) || 0)
            : null,
        buyQty: form.type === 'BUY_X_GET_Y' ? Math.max(1, parseInt(form.buyQty, 10) || 1) : null,
        getQty: form.type === 'BUY_X_GET_Y' ? Math.max(1, parseInt(form.getQty, 10) || 1) : null,
        categoryId:
          form.type === 'MIN_SPEND_PERCENT' || form.type === 'MIN_SPEND_FIXED'
            ? null
            : form.categoryId || null,
        productId:
          form.type === 'MIN_SPEND_PERCENT' || form.type === 'MIN_SPEND_FIXED'
            ? null
            : form.productId || null,
        startDate: form.startDate,
        endDate: form.endDate,
        usageLimit: form.usageLimit.trim() ? Math.max(1, parseInt(form.usageLimit, 10) || 1) : null,
        isActive: form.isActive,
      };

      const url = editing ? `/api/promotions/${editing.id}` : '/api/promotions';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to save promotion', 'ပရိုမိုးရှင်းသိမ်းမရပါ'), 'error');
        return;
      }
      addToast(
        editing
          ? t('Promotion updated', 'ပရိုမိုးရှင်း ပြင်ဆင်ပြီးပါပြီ')
          : t('Promotion created', 'ပရိုမိုးရှင်းအသစ် ဖန်တီးပြီးပါပြီ'),
        'success'
      );
      onSaved(data, Boolean(editing));
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="modal-header">
          <h2 className="modal-title">
            {editing
              ? t('Edit Promotion', 'ပရိုမိုးရှင်း ပြင်ဆင်ရန်')
              : t('Create Promotion', 'ပရိုမိုးရှင်းအသစ် ဖန်တီးရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
          <div className="input-group">
            <label className="input-label">{t('Name (EN)', 'အမည် (EN)')} *</label>
            <input
              type="text"
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Thingyan 10% Off"
            />
          </div>
          <div className="input-group">
            <label className="input-label">{t('Name (MM)', 'အမည် (မြန်မာ)')}</label>
            <input
              type="text"
              className="input"
              value={form.nameMm}
              onChange={(e) => setForm({ ...form, nameMm: e.target.value })}
              placeholder="သင်္ကြန် ၁၀% လျှော့ဈေး"
            />
          </div>
          <div className="input-group">
            <label className="input-label">{t('Promotion Type', 'ပရိုမိုးရှင်းအမျိုးအစား')}</label>
            <select
              className="input"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as PromotionType })}
            >
              <option value="PERCENT_OFF">{t('Percentage Off (%)', 'ရာခိုင်နှုန်းလျှော့ဈေး (%)')}</option>
              <option value="FIXED_OFF">{t('Fixed Amount Off (K)', 'ငွေပမာဏလျှော့ဈေး (K)')}</option>
              <option value="BUY_X_GET_Y">{t('Buy X Get Y Free', 'X ခုဝယ် Y ခုလက်ဆောင်')}</option>
              <option value="MIN_SPEND_PERCENT">{t('Min Spend % Off', 'အနည်းဆုံးဝယ်ယူမှု % လျှော့')}</option>
              <option value="MIN_SPEND_FIXED">{t('Min Spend Fixed Off', 'အနည်းဆုံးဝယ်ယူမှု K လျှော့')}</option>
            </select>
          </div>
          <div className="input-group">
            <label className="input-label">
              {t('Promo Code (Leave blank for Auto)', 'Promo Code (ဗလာ = အလိုအလျောက်)')}
            </label>
            <input
              type="text"
              className="input"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="SAVE10"
            />
          </div>

          {form.type === 'BUY_X_GET_Y' ? (
            <>
              <div className="input-group">
                <label className="input-label">{t('Buy Qty (X)', 'ဝယ်ရမည့်အရေအတွက် (X)')} *</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={form.buyQty}
                  onChange={(e) => setForm({ ...form, buyQty: e.target.value })}
                />
              </div>
              <div className="input-group">
                <label className="input-label">{t('Get Free Qty (Y)', 'လက်ဆောင်အရေအတွက် (Y)')} *</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={form.getQty}
                  onChange={(e) => setForm({ ...form, getQty: e.target.value })}
                />
              </div>
            </>
          ) : (
            <div className="input-group">
              <label className="input-label">
                {form.type === 'PERCENT_OFF' || form.type === 'MIN_SPEND_PERCENT'
                  ? t('Discount (%)', 'လျှော့ဈေး (%)')
                  : t('Discount Amount (MMK)', 'လျှော့ဈေးပမာဏ (ကျပ်)')}{' '}
                *
              </label>
              <input
                type="number"
                min="0"
                className="input"
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
              />
            </div>
          )}

          {(form.type === 'MIN_SPEND_PERCENT' || form.type === 'MIN_SPEND_FIXED') && (
            <div className="input-group">
              <label className="input-label">{t('Minimum Spend (MMK)', 'အနည်းဆုံးဝယ်ယူငွေ (ကျပ်)')} *</label>
              <input
                type="number"
                min="0"
                className="input"
                value={form.minSpend}
                onChange={(e) => setForm({ ...form, minSpend: e.target.value })}
                placeholder="50000"
              />
            </div>
          )}

          {form.type !== 'MIN_SPEND_PERCENT' && form.type !== 'MIN_SPEND_FIXED' && (
            <>
              <div className="input-group">
                <label className="input-label">{t('Category Scope (Optional)', 'အမျိုးအစား (ရွေးချယ်)')}</label>
                <select
                  className="input"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value, productId: '' })}
                >
                  <option value="">{t('All Categories', 'အမျိုးအစားအားလုံး')}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="input-group">
                <label className="input-label">{t('Specific Product (Optional)', 'သတ်မှတ်ပစ္စည်း (ရွေးချယ်)')}</label>
                <select
                  className="input"
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: e.target.value, categoryId: '' })}
                >
                  <option value="">{t('All Products', 'ကုန်ပစ္စည်းအားလုံး')}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="input-group">
            <label className="input-label">{t('Start Date', 'စတင်ရက်')} *</label>
            <input
              type="date"
              className="input"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </div>
          <div className="input-group">
            <label className="input-label">{t('End Date', 'ပြီးဆုံးရက်')} *</label>
            <input
              type="date"
              className="input"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </div>
          <div className="input-group">
            <label className="input-label">{t('Usage Limit (Optional)', 'အသုံးပြုနိုင်သည့်အကြိမ်ကန့်သတ်ချက်')}</label>
            <input type="number" min="1" className="input" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} placeholder={t('Unlimited', 'အကန့်အသတ်မရှိ')} />
          </div>
          <div className="input-group" style={{ justifyContent: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 18 }}>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              <span>{t('Active', 'ဖွင့်ထားမည်')}</span>
            </label>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? t('Saving...', 'သိမ်းနေသည်...') : t('Save Promotion', 'သိမ်းဆည်းရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
