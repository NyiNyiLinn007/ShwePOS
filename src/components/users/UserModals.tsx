'use client';

import React from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { X } from '@/components/ui/Icons';
import type { StoreRoleRecord } from '@/components/users/StoreRolesSection';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  storeRoleId?: string;
  storeRoleName?: string;
  storeRoleSystemKey?: string | null;
  isOwner?: boolean;
  phone: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface UserFormData {
  name: string;
  email: string;
  password: string;
  role: string;
  storeRoleId: string;
  phone: string;
  isActive: boolean;
}

export const emptyUserForm: UserFormData = {
  name: '',
  email: '',
  password: '',
  role: 'CASHIER',
  storeRoleId: '',
  phone: '',
  isActive: true,
};

interface UserFormModalProps {
  isOpen: boolean;
  editingUser: UserRecord | null;
  isEditingSelf: boolean;
  form: UserFormData;
  formErrors: Record<string, string>;
  quotaError?: string | null;
  assignableRoles: StoreRoleRecord[];
  saving: boolean;
  onChange: (field: keyof UserFormData, value: string | boolean) => void;
  onSave: () => void;
  onClose: () => void;
}

export function UserFormModal({
  isOpen,
  editingUser,
  isEditingSelf,
  form,
  formErrors,
  quotaError,
  assignableRoles,
  saving,
  onChange,
  onSave,
  onClose,
}: UserFormModalProps) {
  const { t } = useI18n();

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">
            {editingUser
              ? t('Edit User', 'အသုံးပြုသူပြင်ဆင်ရန်')
              : t('Add New User', 'အသုံးပြုသူအသစ်ထည့်ရန်')}
          </span>
          <button
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            type="button"
            aria-label="Close"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div
          className="modal-body"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
        >
          {quotaError && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--warning-light)',
                border: '1px solid var(--warning)',
                fontSize: 'var(--text-xs)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <span>{quotaError}</span>
              <Link
                href="/billing"
                onClick={onClose}
                style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
              >
                {t('Add Extra Staff User Add-On in Billing →', 'Billing တွင် ဝန်ထမ်း Add-On ထပ်တိုးရန် →')}
              </Link>
            </div>
          )}
          <div className="input-group">
            <label className="input-label">{t('Name', 'အမည်')} *</label>
            <input
              type="text"
              className={`input ${formErrors.name ? 'input-error' : ''}`}
              value={form.name}
              onChange={(e) => onChange('name', e.target.value)}
              placeholder={t('Full name', 'အမည်အပြည့်အစုံ')}
            />
            {formErrors.name && (
              <span style={{ color: 'var(--danger)', fontSize: 'var(--text-xs)' }}>
                {formErrors.name}
              </span>
            )}
          </div>
          <div className="input-group">
            <label className="input-label">{t('Email', 'အီးမေးလ်')} *</label>
            <input
              type="email"
              className={`input ${formErrors.email ? 'input-error' : ''}`}
              value={form.email}
              onChange={(e) => onChange('email', e.target.value)}
              placeholder="user@shwepos.com"
            />
            {formErrors.email && (
              <span style={{ color: 'var(--danger)', fontSize: 'var(--text-xs)' }}>
                {formErrors.email}
              </span>
            )}
          </div>
          <div className="input-group">
            <label className="input-label">
              {t('Password', 'စကားဝှက်')} {editingUser ? '' : '*'}
            </label>
            <input
              type="password"
              className={`input ${formErrors.password ? 'input-error' : ''}`}
              value={form.password}
              onChange={(e) => onChange('password', e.target.value)}
              placeholder={
                editingUser
                  ? t('Leave blank to keep current', 'မပြောင်းလိုပါက ဗလာထားပါ')
                  : t('Min 8 chars (letters & numbers)', 'အနည်းဆုံး ၈ လုံး (စာလုံးနှင့်ဂဏန်း)')
              }
            />
            {formErrors.password && (
              <span style={{ color: 'var(--danger)', fontSize: 'var(--text-xs)' }}>
                {formErrors.password}
              </span>
            )}
          </div>
          <div className="input-group">
            <label className="input-label">{t('Store Role', 'ဆိုင်ရာထူး')}</label>
            <select
              className="input"
              value={form.storeRoleId}
              disabled={isEditingSelf}
              onChange={(e) => onChange('storeRoleId', e.target.value)}
            >
              {assignableRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.systemKey ? '' : ` (${t('Custom', 'စိတ်ကြိုက်')})`}
                </option>
              ))}
            </select>
          </div>
          <div className="input-group">
            <label className="input-label">{t('phone')}</label>
            <input
              type="text"
              className="input"
              value={form.phone}
              onChange={(e) => onChange('phone', e.target.value)}
              placeholder="09-xxxxxxxxx"
            />
          </div>
          {editingUser && !isEditingSelf && (
            <div className="input-group">
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-sm)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => onChange('isActive', e.target.checked)}
                />
                <span style={{ fontSize: 'var(--text-sm)' }}>
                  {t('Active', 'အသုံးပြုခွင့်ပေးရန်')}
                </span>
              </label>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('Cancel', 'ပယ်ဖျက်ရန်')}
          </button>
          <button className="btn btn-primary" onClick={onSave} disabled={saving}>
            {saving
              ? t('Saving...', 'သိမ်းနေသည်...')
              : editingUser
                ? t('Update', 'အပ်ဒိတ်')
                : t('Create', 'ဖန်တီးရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface UserDeactivateModalProps {
  target: UserRecord | null;
  deleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function UserDeactivateModal({
  target,
  deleting,
  onConfirm,
  onClose,
}: UserDeactivateModalProps) {
  const { t } = useI18n();

  if (!target) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <span className="modal-title">
            {t('Deactivate User', 'အသုံးပြုသူပိတ်ရန်')}
          </span>
          <button
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            type="button"
            aria-label="Close"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">
          <p>
            {t(
              `Are you sure you want to deactivate "${target.name}"? They will no longer be able to log in to this store.`,
              `"${target.name}" ကို ဤဆိုင်တွင် ပိတ်ထားလိုသည်မှာ သေချာပါသလား?`
            )}
          </p>
        </div>
        <div className="modal-footer">
          <button
            className="btn btn-secondary"
            onClick={onClose}
            disabled={deleting}
          >
            {t('Cancel', 'ပယ်ဖျက်ရန်')}
          </button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={deleting}>
            {deleting
              ? t('Deactivating...', 'ပိတ်နေသည်...')
              : t('Deactivate', 'ပိတ်ထားရန်')}
          </button>
        </div>
      </div>
    </div>
  );
}
