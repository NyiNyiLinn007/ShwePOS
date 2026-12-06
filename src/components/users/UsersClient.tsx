'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { signOut } from 'next-auth/react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import {
  OWNER_PERMISSIONS,
  isPermissionSubset,
  normalizeRolePermissions,
  type RolePermissions,
} from '@/lib/permissions';
import { Plus, Shield, Users } from '@/components/ui/Icons';
import { StoreRolesSection, type StoreRoleRecord } from '@/components/users/StoreRolesSection';
import { UsersTableSection } from '@/components/users/UsersTableSection';
import {
  UserFormModal,
  UserDeactivateModal,
  emptyUserForm,
  type UserRecord,
  type UserFormData,
} from '@/components/users/UserModals';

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
  const [quotaError, setQuotaError] = useState<string | null>(null);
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

  function openAdd() {
    const defaultCashier =
      roles.find((r) => r.systemKey === 'CASHIER') ?? roles[roles.length - 1];
    setEditingUser(null);
    setForm({
      ...emptyUserForm,
      storeRoleId: defaultCashier?.id ?? '',
    });
    setFormErrors({});
    setQuotaError(null);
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
    setQuotaError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingUser(null);
    setForm(emptyUserForm);
    setFormErrors({});
    setQuotaError(null);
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
        const msg = detailMsg || data.error || t('saveUserFailed');
        if (data.code === 'PLAN_LIMIT_REACHED') {
          setQuotaError(msg);
        }
        addToast(msg, 'error');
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
          <UsersTableSection
            totalUsers={users.length}
            activeCount={activeCount}
            rolesCount={roles.length}
            filteredUsers={filteredUsers}
            currentUserId={currentUserId}
            searchQuery={searchQuery}
            canEditUsers={canEditUsers}
            canDeleteUsers={canDeleteUsers}
            canModifyTargetUser={canModifyTargetUser}
            onSearchChange={setSearchQuery}
            onEditUser={openEdit}
            onDeleteUser={setDeleteTarget}
          />
        )}
      </div>

      <UserFormModal
        isOpen={showModal}
        editingUser={editingUser}
        isEditingSelf={isEditingSelf}
        form={form}
        formErrors={formErrors}
        quotaError={quotaError}
        assignableRoles={assignableRoles}
        saving={saving}
        onChange={handleChange}
        onSave={handleSave}
        onClose={closeModal}
      />

      <UserDeactivateModal
        target={deleteTarget}
        deleting={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
