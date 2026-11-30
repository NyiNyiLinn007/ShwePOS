'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { signOut } from 'next-auth/react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import { formatDate } from '@/lib/utils';
import {
  OWNER_PERMISSIONS,
  isPermissionSubset,
  normalizeRolePermissions,
  type RolePermissions,
} from '@/lib/permissions';
import { Plus, User, Pencil, Trash2, X, Shield, Users } from '@/components/ui/Icons';
import { StoreRolesSection, type StoreRoleRecord } from '@/components/users/StoreRolesSection';

interface UserRecord {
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

interface UserFormData {
  name: string;
  email: string;
  password: string;
  role: string;
  storeRoleId: string;
  phone: string;
  isActive: boolean;
}

const emptyUserForm: UserFormData = {
  name: '',
  email: '',
  password: '',
  role: 'CASHIER',
  storeRoleId: '',
  phone: '',
  isActive: true,
};

interface UsersClientProps {
  currentUserId: string;
  currentStoreRoleId?: string;
  isStoreOwner?: boolean;
  operatorPermissions?: RolePermissions;
  canViewUsers?: boolean;
  canEditUsers?: boolean;
  canDeleteUsers?: boolean;
  canManageRoles?: boolean;
  canEditRoles?: boolean;
  canDeleteRoles?: boolean;
  canUseCustomRoles?: boolean;
  currentPlanCode?: string;
}

export function UsersClient({
  currentUserId,
  currentStoreRoleId,
  isStoreOwner = true,
  operatorPermissions = OWNER_PERMISSIONS,
  canViewUsers = true,
  canEditUsers = true,
  canDeleteUsers = true,
  canManageRoles = true,
  canEditRoles = true,
  canDeleteRoles = true,
  canUseCustomRoles = true,
  currentPlanCode = 'PRO',
}: UsersClientProps) {
  const { t } = useI18n();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState<'users' | 'roles'>(
    canViewUsers ? 'users' : 'roles'
  );
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [roles, setRoles] = useState<StoreRoleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [form, setForm] = useState<UserFormData>(emptyUserForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [usersRes, rolesRes] = await Promise.all([
        canViewUsers ? fetch('/api/users', { cache: 'no-store' }) : Promise.resolve(null),
        canManageRoles || canViewUsers
          ? fetch('/api/roles', { cache: 'no-store' })
          : Promise.resolve(null),
      ]);
      if (usersRes?.ok) {
        setUsers(await usersRes.json());
      }
      if (rolesRes?.ok) {
        setRoles(await rolesRes.json());
      }
    } catch {
      addToast(t('failedLoadUsers'), 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, canManageRoles, canViewUsers, t]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  function getRoleBadgeClass(user: UserRecord): string {
    if (user.isOwner || user.storeRoleSystemKey === 'OWNER' || user.role === 'ADMIN') {
      return 'badge-primary';
    }
    if (user.storeRoleSystemKey === 'MANAGER' || user.role === 'MANAGER') {
      return 'badge-success';
    }
    return 'badge-neutral';
  }

  function getRoleDisplayName(user: UserRecord): string {
    if (user.storeRoleName) return user.storeRoleName;
    return t(user.role.toLowerCase());
  }

  function openAdd() {
    const defaultCashier =
      roles.find((r) => r.systemKey === 'CASHIER') ?? roles[roles.length - 1];
    setEditingUser(null);
    setForm({
      ...emptyUserForm,
      storeRoleId: defaultCashier?.id ?? '',
    });
    setFormErrors({});
    setShowModal(true);
  }

  function openEdit(user: UserRecord) {
    setEditingUser(user);
    setForm({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role,
      storeRoleId: user.storeRoleId || '',
      phone: user.phone || '',
      isActive: user.isActive,
    });
    setFormErrors({});
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingUser(null);
    setForm(emptyUserForm);
    setFormErrors({});
  }

  function handleChange(field: keyof UserFormData, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (!form.name.trim()) errors.name = t('Name is required', 'အမည် ထည့်ရန်လိုအပ်ပါသည်');
    if (!form.email.trim()) errors.email = t('Email is required', 'အီးမေးလ် ထည့်ရန်လိုအပ်ပါသည်');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (form.email && !emailRegex.test(form.email)) {
      errors.email = t('Invalid email format', 'အီးမေးလ်ပုံစံ မမှန်ကန်ပါ');
    }
    if (!editingUser && !form.password) {
      errors.password = t('Password is required for new users', 'အသုံးပြုသူအသစ်အတွက် စကားဝှက်ထည့်ရန်လိုအပ်ပါသည်');
    }
    if (form.password && form.password.length > 0) {
      if (
        form.password.length < 8 ||
        form.password.length > 72 ||
        !form.password.trim() ||
        !/[A-Za-z]/.test(form.password) ||
        !/[0-9]/.test(form.password)
      ) {
        errors.password = t(
          'Password must be 8–72 characters with letters and numbers',
          'စကားဝှက်သည် စာလုံးနှင့် ဂဏန်းပါဝင်ပြီး ၈ လုံးမှ ၇၂ လုံးအတွင်းရှိရမည်'
        );
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        isActive: form.isActive,
      };
      if (form.storeRoleId) {
        payload.storeRoleId = form.storeRoleId;
      } else {
        payload.role = form.role;
      }
      if (form.password) {
        payload.password = form.password;
      }

      const url = editingUser ? `/api/users/${editingUser.id}` : '/api/users';
      const method = editingUser ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        const detailMsg = Array.isArray(data.details) ? data.details[0]?.message : null;
        addToast(detailMsg || data.error || t('saveUserFailed'), 'error');
        return;
      }

      addToast(
        editingUser
          ? t('User updated', 'အသုံးပြုသူအပ်ဒိတ်ပြီး')
          : t('User created', 'အသုံးပြုသူအသစ်ဖန်တီးပြီး'),
        'success'
      );

      closeModal();
      if (data.reauthRequired) {
        await signOut({ callbackUrl: '/login?reason=session_expired' });
        return;
      }
      await fetchData();
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (!res.ok) {
        addToast(data.error || t('deactivateUserFailed'), 'error');
        return;
      }

      addToast(t('userDeactivated'), 'success');
      setDeleteTarget(null);
      await fetchData();
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.storeRoleName || u.role).toLowerCase().includes(q)
    );
  });

  const activeCount = users.filter((u) => u.isActive).length;
  const isEditingSelf = editingUser?.id === currentUserId;
  const normalizedOperatorPerms = normalizeRolePermissions(operatorPermissions);
  const roleById = new Map(roles.map((r) => [r.id, r]));

  const canModifyTargetUser = (user: UserRecord) => {
    if (isStoreOwner) return true;
    if (user.isOwner || user.storeRoleSystemKey === 'OWNER') return false;
    const targetRole = user.storeRoleId ? roleById.get(user.storeRoleId) : undefined;
    if (!targetRole) return false;
    return isPermissionSubset(
      normalizeRolePermissions(targetRole.permissions),
      normalizedOperatorPerms
    );
  };

  const assignableRoles = roles.filter((r) => {
    if (isStoreOwner) return true;
    if (r.systemKey === 'OWNER') return false;
    return isPermissionSubset(normalizeRolePermissions(r.permissions), normalizedOperatorPerms);
  });

  if (loading) {
    return (
      <div className="loading-page" style={{ minHeight: '50vh' }}>
        <div className="loading-spinner" />
        <span>{t('Loading users...', 'အသုံးပြုသူစာရင်း ဖတ်နေသည်...')}</span>
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Staff & Roles', 'ဝန်ထမ်းနှင့် ရာထူးစီမံခန့်ခွဲရေး')}</h1>
          <p className="page-subtitle mm-text">
            {t(
              'Manage store staff accounts and customizable module permissions',
              'ဆိုင်ဝန်ထမ်းအကောင့်များနှင့် စိတ်ကြိုက်ဖောင်ခွင့်ပြုချက်များ စီမံပါ'
            )}
          </p>
        </div>
        {activeTab === 'users' && canEditUsers && (
          <button
            className="btn btn-primary"
            onClick={openAdd}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={16} strokeWidth={2} />
            {t('Add User', 'အသုံးပြုသူထည့်ရန်')}
          </button>
        )}
      </div>

      <div className="page-body">
        {canManageRoles && canViewUsers && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 'var(--space-lg)' }}>
            <button
              type="button"
              className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('users')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Users size={15} />
              {t('Staff Members', 'ဝန်ထမ်းများ')} ({users.length})
            </button>
            <button
              type="button"
              className={`btn ${activeTab === 'roles' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('roles')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Shield size={15} />
              {t('Roles & Permissions', 'ရာထူးနှင့် ခွင့်ပြုချက်များ')} ({roles.length})
            </button>
          </div>
        )}

        {(activeTab === 'roles' || !canViewUsers) && canManageRoles ? (
          <StoreRolesSection
            roles={roles}
            currentStoreRoleId={currentStoreRoleId}
            isStoreOwner={isStoreOwner}
            operatorPermissions={operatorPermissions}
            canEditRoles={canEditRoles && canUseCustomRoles}
            canDeleteRoles={canDeleteRoles && canUseCustomRoles}
            canUseCustomRoles={canUseCustomRoles}
            currentPlanCode={currentPlanCode}
            onRolesChanged={fetchData}
          />
        ) : (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 'var(--space-md)',
                marginBottom: 'var(--space-xl)',
              }}
            >
              <div className="glass-card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
                <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--primary)' }}>
                  {users.length}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  {t('Total Users', 'စုစုပေါင်း')}
                </div>
              </div>
              <div className="glass-card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
                <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--success)' }}>
                  {activeCount}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  {t('Active', 'အသုံးပြုနေဆဲ')}
                </div>
              </div>
              <div className="glass-card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
                <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--warning)' }}>
                  {roles.length}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  {t('Store Roles', 'ဆိုင်ရာထူးများ')}
                </div>
              </div>
              <div className="glass-card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
                <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--info)' }}>
                  {users.length - activeCount}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  {t('Inactive', 'ပိတ်ထားသည်')}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
              <div style={{ marginBottom: 'var(--space-md)' }}>
                <input
                  type="text"
                  className="input"
                  placeholder={t(
                    'Search users by name, email, or role...',
                    'အမည်၊ အီးမေးလ်၊ ရာထူးဖြင့်ရှာဖွေပါ...'
                  )}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ maxWidth: 400 }}
                />
              </div>

              {filteredUsers.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <User size={28} strokeWidth={1.5} />
                  </div>
                  <div className="empty-state-title">
                    {t('No users found', 'အသုံးပြုသူမတွေ့ပါ')}
                  </div>
                </div>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t('Name', 'အမည်')}</th>
                        <th>{t('Email', 'အီးမေးလ်')}</th>
                        <th>{t('Role', 'ရာထူး')}</th>
                        <th>{t('Status', 'အခြေအနေ')}</th>
                        <th>{t('Created', 'ဖန်တီးသည့်ရက်')}</th>
                        <th style={{ width: 100 }}>{t('Actions', 'လုပ်ဆောင်ချက်')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((user) => {
                        const isSelf = user.id === currentUserId;
                        return (
                          <tr key={user.id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                                <div
                                  style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: '50%',
                                    background: 'var(--bg-tertiary)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: 14,
                                    fontWeight: 700,
                                    color: 'var(--primary)',
                                    flexShrink: 0,
                                  }}
                                >
                                  {user.name
                                    .split(' ')
                                    .map((p) => p[0])
                                    .join('')
                                    .toUpperCase()
                                    .slice(0, 2)}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 600 }}>
                                    {user.name}
                                    {isSelf && (
                                      <span
                                        className="badge badge-neutral"
                                        style={{ marginLeft: 6, fontSize: 10 }}
                                      >
                                        {t('You', 'သင်')}
                                      </span>
                                    )}
                                  </div>
                                  {user.phone && (
                                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                                      {user.phone}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td style={{ fontSize: 'var(--text-sm)' }}>{user.email}</td>
                            <td>
                              <span className={`badge ${getRoleBadgeClass(user)}`}>
                                {getRoleDisplayName(user)}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`badge ${user.isActive ? 'badge-success' : 'badge-neutral'}`}
                              >
                                {user.isActive ? t('active') : t('inactive')}
                              </span>
                            </td>
                            <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                              {formatDate(user.createdAt)}
                            </td>
                            <td>
                              <div className="table-actions">
                                {canEditUsers && canModifyTargetUser(user) && (
                                  <button
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => openEdit(user)}
                                    title={t('edit')}
                                  >
                                    <Pencil size={15} strokeWidth={1.75} />
                                  </button>
                                )}
                                {canDeleteUsers &&
                                  !isSelf &&
                                  user.isActive &&
                                  canModifyTargetUser(user) && (
                                    <button
                                      className="btn btn-ghost btn-sm"
                                      onClick={() => setDeleteTarget(user)}
                                      title={t('deactivate')}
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
          </>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">
                {editingUser
                  ? t('Edit User', 'အသုံးပြုသူပြင်ဆင်ရန်')
                  : t('Add New User', 'အသုံးပြုသူအသစ်ထည့်ရန်')}
              </span>
              <button
                className="btn btn-ghost btn-icon"
                onClick={closeModal}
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
              <div className="input-group">
                <label className="input-label">{t('Name', 'အမည်')} *</label>
                <input
                  type="text"
                  className={`input ${formErrors.name ? 'input-error' : ''}`}
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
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
                  onChange={(e) => handleChange('email', e.target.value)}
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
                  onChange={(e) => handleChange('password', e.target.value)}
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
                  onChange={(e) => handleChange('storeRoleId', e.target.value)}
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
                  onChange={(e) => handleChange('phone', e.target.value)}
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
                      onChange={(e) => handleChange('isActive', e.target.checked)}
                    />
                    <span style={{ fontSize: 'var(--text-sm)' }}>
                      {t('Active', 'အသုံးပြုခွင့်ပေးရန်')}
                    </span>
                  </label>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeModal} disabled={saving}>
                {t('Cancel', 'ပယ်ဖျက်ရန်')}
              </button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving
                  ? t('Saving...', 'သိမ်းနေသည်...')
                  : editingUser
                    ? t('Update', 'အပ်ဒိတ်')
                    : t('Create', 'ဖန်တီးရန်')}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <span className="modal-title">
                {t('Deactivate User', 'အသုံးပြုသူပိတ်ရန်')}
              </span>
              <button
                className="btn btn-ghost btn-icon"
                onClick={() => setDeleteTarget(null)}
                type="button"
                aria-label="Close"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <div className="modal-body">
              <p>
                {t(
                  `Are you sure you want to deactivate "${deleteTarget.name}"? They will no longer be able to log in to this store.`,
                  `"${deleteTarget.name}" ကို ဤဆိုင်တွင် ပိတ်ထားလိုသည်မှာ သေချာပါသလား?`
                )}
              </p>
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                {t('Cancel', 'ပယ်ဖျက်ရန်')}
              </button>
              <button className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
                {deleting
                  ? t('Deactivating...', 'ပိတ်နေသည်...')
                  : t('Deactivate', 'ပိတ်ထားရန်')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
