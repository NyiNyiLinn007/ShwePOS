'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Tag, Plus, Pencil, Trash2, Sparkles } from '@/components/ui/Icons';
import type { PromotionDTO, PromotionType } from '@/types';
import { PromotionFormModal, type OptionItem } from '@/components/promotions/PromotionFormModal';

interface PromotionsClientProps {
  initialPromotions: PromotionDTO[];
  categories: OptionItem[];
  products: OptionItem[];
  canEdit?: boolean;
  canDelete?: boolean;
}

export function PromotionsClient({
  initialPromotions,
  categories,
  products,
  canEdit = true,
  canDelete = true,
}: PromotionsClientProps) {
  const { language, t } = useI18n();
  const { addToast } = useToast();

  const [promotions, setPromotions] = useState<PromotionDTO[]>(initialPromotions);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PromotionDTO | null>(null);

  function openAdd() {
    setEditing(null);
    setShowModal(true);
  }

  function openEdit(promo: PromotionDTO) {
    setEditing(promo);
    setShowModal(true);
  }

  async function handleDelete(promo: PromotionDTO) {
    try {
      const res = await fetch(`/api/promotions/${promo.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to delete promotion', 'ဖျက်မရပါ'), 'error');
        return;
      }
      if (data.deactivated) {
        setPromotions((prev) =>
          prev.map((p) => (p.id === promo.id ? { ...p, isActive: false } : p))
        );
        addToast(
          t('Promotion deactivated (used in past sales)', 'အရောင်းမှတ်တမ်းရှိသဖြင့် ပိတ်ထားလိုက်ပါပြီ'),
          'info'
        );
      } else {
        setPromotions((prev) => prev.filter((p) => p.id !== promo.id));
        addToast(t('Promotion deleted', 'ပရိုမိုးရှင်း ဖျက်ပြီးပါပြီ'), 'success');
      }
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    }
  }

  function getTypeLabel(type: PromotionType) {
    switch (type) {
      case 'PERCENT_OFF':
        return t('Percentage Off (%)', 'ရာခိုင်နှုန်းလျှော့ဈေး (%)');
      case 'FIXED_OFF':
        return t('Fixed Amount Off (K)', 'ငွေပမာဏလျှော့ဈေး (K)');
      case 'BUY_X_GET_Y':
        return t('Buy X Get Y Free', 'X ခုဝယ် Y ခုလက်ဆောင်');
      case 'MIN_SPEND_PERCENT':
        return t('Min Spend % Off', 'အနည်းဆုံးဝယ်ယူမှု % လျှော့');
      case 'MIN_SPEND_FIXED':
        return t('Min Spend Fixed Off', 'အနည်းဆုံးဝယ်ယူမှု K လျှော့');
    }
  }

  function formatRuleSummary(promo: PromotionDTO) {
    if (promo.type === 'PERCENT_OFF') return `${promo.discountValue}% OFF`;
    if (promo.type === 'FIXED_OFF') return `${formatCurrency(promo.discountValue)} OFF`;
    if (promo.type === 'BUY_X_GET_Y') {
      return t(
        `Buy ${promo.buyQty} Get ${promo.getQty} Free`,
        `${promo.buyQty} ခုဝယ် ${promo.getQty} ခုလက်ဆောင်`
      );
    }
    if (promo.type === 'MIN_SPEND_PERCENT') {
      return `${formatCurrency(promo.minSpend ?? 0)}+ → ${promo.discountValue}% OFF`;
    }
    return `${formatCurrency(promo.minSpend ?? 0)}+ → ${formatCurrency(promo.discountValue)} OFF`;
  }

  function getStatusInfo(promo: PromotionDTO) {
    if (!promo.isActive) return { label: t('Inactive', 'ပိတ်ထား'), cls: 'badge-neutral' };
    const now = Date.now();
    const start = new Date(promo.startDate).getTime();
    const end = new Date(promo.endDate).getTime();
    if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
      return { label: t('Limit Reached', 'ကန့်သတ်ချက်ပြည့်'), cls: 'badge-warning' };
    }
    if (now < start) return { label: t('Scheduled', 'စတင်ရန်စောင့်နေ'), cls: 'badge-info' };
    if (now > end) return { label: t('Expired', 'သက်တမ်းကုန်'), cls: 'badge-danger' };
    return { label: t('Active', 'အသုံးပြုနေ'), cls: 'badge-success' };
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Promotions & Auto-Discounts', 'ပရိုမိုးရှင်းနှင့် အလိုအလျောက်လျှော့ဈေး')}</h1>
          <p className="page-subtitle mm-text">
            {t(
              'Best Single Discount applies automatically at POS checkout (non-stacking)',
              'POS ငွေရှင်းချိန်တွင် အများဆုံးလျှော့ဈေးရမည့် ပရိုမိုးရှင်း ၁ ခုကို အလိုအလျောက်တွက်ပေးပါမည်'
            )}
          </p>
        </div>
        <div className="page-actions">
          {canEdit && (
            <button
              className="btn btn-primary"
              onClick={openAdd}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} strokeWidth={2} />
              {t('New Promotion', 'ပရိုမိုးရှင်းအသစ်')}
            </button>
          )}
        </div>
      </div>

      <div className="page-body">
        {promotions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <Tag size={28} strokeWidth={1.5} />
            </div>
            <div className="empty-state-title">{t('No promotions yet', 'ပရိုမိုးရှင်း မရှိသေးပါ')}</div>
            <div className="empty-state-text">
              {t(
                'Create seasonal discounts, Buy X Get Y offers, or promo codes to boost retail sales.',
                'ရာသီပွဲတော်လျှော့ဈေး၊ X ခုဝယ် Y ခုလက်ဆောင် သို့မဟုတ် Promo Code များ ဖန်တီးပါ။'
              )}
            </div>
            {canEdit && (
              <button
                className="btn btn-primary"
                onClick={openAdd}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={16} strokeWidth={2} />
                {t('New Promotion', 'ပရိုမိုးရှင်းအသစ်')}
              </button>
            )}
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Promotion', 'ပရိုမိုးရှင်း')}</th>
                  <th>{t('Trigger', 'အသုံးပြုပုံ')}</th>
                  <th>{t('Rule', 'စည်းမျဉ်း')}</th>
                  <th>{t('Scope', 'သက်ဆိုင်ရာ')}</th>
                  <th>{t('Valid Period', 'ကာလ')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Used', 'သုံးပြီး')}</th>
                  <th>{t('Status', 'အခြေအနေ')}</th>
                  <th style={{ width: 90 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
                </tr>
              </thead>
              <tbody>
                {promotions.map((promo) => {
                  const status = getStatusInfo(promo);
                  return (
                    <tr key={promo.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {language === 'mm' && promo.nameMm ? promo.nameMm : promo.name}
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {getTypeLabel(promo.type)}
                        </div>
                      </td>
                      <td>
                        {promo.code ? (
                          <code
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 700,
                              background: 'var(--bg-tertiary)',
                              padding: '2px 8px',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            {promo.code}
                          </code>
                        ) : (
                          <span
                            className="badge badge-primary"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <Sparkles size={11} />
                            {t('Auto', 'အလိုအလျောက်')}
                          </span>
                        )}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--primary)' }}>
                        {formatRuleSummary(promo)}
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        {promo.product
                          ? `${promo.product.name} (${promo.product.sku})`
                          : promo.category
                            ? promo.category.name
                            : t('Entire Store', 'ဆိုင်တစ်ဆိုင်လုံး')}
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>
                        {formatDate(promo.startDate)} – {formatDate(promo.endDate)}
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                        {promo.usedCount}
                        {promo.usageLimit ? ` / ${promo.usageLimit}` : ''}
                      </td>
                      <td>
                        <span className={`badge ${status.cls}`}>{status.label}</span>
                      </td>
                      <td>
                        <div className="table-actions">
                          {canEdit && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEdit(promo)}
                              title={t('Edit', 'ပြင်ဆင်ရန်')}
                            >
                              <Pencil size={15} strokeWidth={1.75} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDelete(promo)}
                              title={t('Delete', 'ဖျက်ရန်')}
                              style={{ color: 'var(--danger)' }}
                            >
                              <Trash2 size={15} strokeWidth={1.75} />
                            </button>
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

      {showModal && (
        <PromotionFormModal
          key={editing?.id ?? 'new'}
          editing={editing}
          categories={categories}
          products={products}
          onSaved={(saved, isEdit) => {
            if (isEdit) {
              setPromotions((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
            } else {
              setPromotions((prev) => [saved, ...prev]);
            }
            setShowModal(false);
          }}
          onClose={() => setShowModal(false)}
        />
      )}
    </>
  );
}
