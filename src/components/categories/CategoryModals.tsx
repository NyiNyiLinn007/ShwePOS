'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { X, AlertTriangle } from '@/components/ui/Icons';

export interface CategoryRecord {
  id: string;
  name: string;
  nameMm: string | null;
  description: string | null;
  slug: string;
  isActive: boolean;
  createdAt: string | Date;
  _count: {
    products: number;
  };
}

export interface CategoryFormData {
  name: string;
  nameMm: string;
  description: string;
  slug: string;
  isActive: boolean;
}

interface CategoryFormModalProps {
  isOpen: boolean;
  editingCategory: CategoryRecord | null;
  formData: CategoryFormData;
  formErrors: Record<string, string>;
  autoSlug: boolean;
  allowDelete: boolean;
  saving: boolean;
  onToggleAutoSlug: () => void;
  onDisableAutoSlug: () => void;
  onChange: (field: keyof CategoryFormData, value: string | boolean) => void;
  onSave: () => void;
  onClose: () => void;
}

export function CategoryFormModal({
  isOpen,
  editingCategory,
  formData,
  formErrors,
  autoSlug,
  allowDelete,
  saving,
  onToggleAutoSlug,
  onDisableAutoSlug,
  onChange,
  onSave,
  onClose,
}: CategoryFormModalProps) {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {editingCategory
              ? t('Edit Category', 'အမျိုးအစားပြင်ဆင်ရန်')
              : t('Add Category', 'အမျိုးအစားထည့်ရန်')}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div className="input-group">
              <label className="input-label">{t('Name (English) *', 'အမည် (အင်္ဂလိပ်) *')}</label>
              <input
                type="text"
                className={`input ${formErrors.name ? 'input-error' : ''}`}
                placeholder="e.g. Beverages"
                value={formData.name}
                onChange={(e) => onChange('name', e.target.value)}
              />
              {formErrors.name && (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                  {formErrors.name}
                </span>
              )}
            </div>

            <div className="input-group">
              <label className="input-label">{t('Name (Myanmar)', 'အမည် (မြန်မာ)')}</label>
              <input
                type="text"
                className="input mm-text"
                placeholder="e.g. အဖျော်ယမကာများ"
                value={formData.nameMm}
                onChange={(e) => onChange('nameMm', e.target.value)}
              />
            </div>

            <div className="input-group">
              <label className="input-label">
                Slug *
                {!editingCategory && (
                  <span
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--text-muted)',
                      marginLeft: 'var(--space-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={onToggleAutoSlug}
                  >
                    ({autoSlug ? 'auto' : 'manual'})
                  </span>
                )}
              </label>
              <input
                type="text"
                className={`input ${formErrors.slug ? 'input-error' : ''}`}
                placeholder="e.g. beverages"
                value={formData.slug}
                onChange={(e) => {
                  onDisableAutoSlug();
                  onChange('slug', e.target.value);
                }}
              />
              {formErrors.slug && (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--danger)' }}>
                  {formErrors.slug}
                </span>
              )}
            </div>

            <div className="input-group">
              <label className="input-label">{t('Description', 'ဖော်ပြချက်')}</label>
              <textarea
                className="input"
                placeholder={t('Optional description...', 'ဖော်ပြချက် (ရွေးချယ်)...')}
                rows={3}
                value={formData.description}
                onChange={(e) => onChange('description', e.target.value)}
                style={{ minHeight: 80 }}
              />
            </div>

            <div className="flex items-center gap-md">
              <label
                className="input-label"
                style={{
                  cursor: !allowDelete && editingCategory?.isActive ? 'not-allowed' : 'pointer',
                  opacity: !allowDelete && editingCategory?.isActive ? 0.65 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-sm)',
                }}
              >
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  disabled={!allowDelete && Boolean(editingCategory?.isActive)}
                  onChange={(e) => onChange('isActive', e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
                />
                {t('Active', 'အသုံးပြုနေ')}
              </label>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-primary" onClick={onSave} disabled={saving}>
            {saving
              ? t('Saving...', 'သိမ်းနေသည်...')
              : editingCategory
                ? t('Update', 'ပြင်ဆင်ရန်')
                : t('Create', 'ဖန်တီးရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface CategoryDeleteModalProps {
  target: CategoryRecord | null;
  deleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function CategoryDeleteModal({
  target,
  deleting,
  onConfirm,
  onClose,
}: CategoryDeleteModalProps) {
  const { t } = useI18n();
  if (!target) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 className="modal-title">{t('Delete Category', 'အမျိုးအစားဖျက်ရန်')}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {t('Are you sure you want to delete', 'ဖျက်လိုသည်မှာ သေချာပါသလား')}{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{target.name}</strong>?
          </p>
          {target._count.products > 0 && (
            <div
              style={{
                marginTop: 'var(--space-md)',
                padding: 'var(--space-md)',
                background: 'var(--warning-light)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-sm)',
                color: 'var(--warning)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <AlertTriangle size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {t(
                  `This category has ${target._count.products} product(s). You must reassign them before deleting.`,
                  `ဤအမျိုးအစားတွင် ကုန်ပစ္စည်း ${target._count.products} ခုရှိပါသည်။ ဖျက်မပယ်မီ အခြားအမျိုးအစားသို့ပြောင်းပါ။`
                )}
              </span>
            </div>
          )}
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-md)' }}>
            {t('This action cannot be undone.', 'ဤလုပ်ဆောင်ချက်ကို ပြန်ဖျက်မရပါ။')}
          </p>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={deleting}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={deleting}>
            {deleting ? t('Deleting...', 'ဖျက်နေသည်...') : t('Delete', 'ဖျက်ရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
