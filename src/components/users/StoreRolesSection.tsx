'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import {
  CAPABILITY_DEFINITIONS,
  CASHIER_PERMISSIONS,
  EMPTY_PERMISSIONS,
  MANAGER_PERMISSIONS,
  MODULE_DEFINITIONS,
  OWNER_PERMISSIONS,
  VIEW_ONLY_PERMISSIONS,
  isPermissionSubset,
  normalizeRolePermissions,
  type CapabilityKey,
  type ModuleKey,
  type PermissionAction,
  type RolePermissions,
} from '@/lib/permissions';
import { Plus, Pencil, Trash2, X, Lock, Shield } from '@/components/ui/Icons';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export interface StoreRoleRecord {
  id: string;
  storeId: string;
  name: string;
  description: string | null;
  systemKey: string | null;
  permissions: RolePermissions;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

interface StoreRolesSectionProps {
  roles: StoreRoleRecord[];
  currentStoreRoleId?: string;
  isStoreOwner?: boolean;
  operatorPermissions?: RolePermissions;
  canEditRoles: boolean;
  canDeleteRoles: boolean;
  canUseCustomRoles?: boolean;
  currentPlanCode?: string;
  onRolesChanged: () => Promise<void>;
}

const GROUP_LABELS: Record<string, { en: string; mm: string }> = {
  core: { en: 'Core POS', mm: 'အဓိက POS' },
  catalog: { en: 'Catalog & Stock', mm: 'ကုန်ပစ္စည်းနှင့် လက်ကျန်' },
  growth: { en: 'Purchasing & Growth', mm: 'အဝယ်နှင့် ပရိုမိုးရှင်း' },
  finance: { en: 'Finance & Reports', mm: 'ငွေစာရင်းနှင့် အစီရင်ခံစာ' },
  admin: { en: 'Administration', mm: 'စီမံခန့်ခွဲရေး' },
};

export function StoreRolesSection({
  roles,
  currentStoreRoleId,
  isStoreOwner = true,
  operatorPermissions = OWNER_PERMISSIONS,
  canEditRoles,
  canDeleteRoles,
  canUseCustomRoles = true,
  currentPlanCode = 'PRO',
  onRolesChanged,
}: StoreRolesSectionProps) {
  const { t, language } = useI18n();
  const { addToast } = useToast();
  const normalizedOperatorPerms = normalizeRolePermissions(operatorPermissions);

  const canModifyRole = (role: StoreRoleRecord) => {
    if (role.systemKey === 'OWNER') return false;
    if (isStoreOwner) return true;
    if (currentStoreRoleId && role.id === currentStoreRoleId) return false;
    return isPermissionSubset(normalizeRolePermissions(role.permissions), normalizedOperatorPerms);
  };

  const [showModal, setShowModal] = useState(false);
  const [editingRole, setEditingRole] = useState<StoreRoleRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [permissions, setPermissions] = useState<RolePermissions>(
    normalizeRolePermissions(EMPTY_PERMISSIONS)
  );
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StoreRoleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  function openCreate() {
    setEditingRole(null);
    setName('');
    setDescription('');
    setPermissions(normalizeRolePermissions(EMPTY_PERMISSIONS));
    setShowModal(true);
  }

  function openEdit(role: StoreRoleRecord) {
    setEditingRole(role);
    setName(role.name);
    setDescription(role.description || '');
    setPermissions(normalizeRolePermissions(role.permissions));
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingRole(null);
  }

  function toggleModuleAction(moduleKey: ModuleKey, action: PermissionAction, checked: boolean) {
    setPermissions((prev) => {
      const current = prev.modules[moduleKey];
      const nextMod = { ...current, [action]: checked };
      if ((action === 'edit' || action === 'delete') && checked) {
        nextMod.view = true;
      }
      if (action === 'view' && !checked) {
        nextMod.edit = false;
        nextMod.delete = false;
      }
      return {
        ...prev,
        modules: {
          ...prev.modules,
          [moduleKey]: nextMod,
        },
      };
    });
  }

  function toggleCapability(key: CapabilityKey, checked: boolean) {
    setPermissions((prev) => ({
      ...prev,
      capabilities: {
        ...prev.capabilities,
        [key]: checked,
      },
    }));
  }

  function applyPreset(preset: RolePermissions) {
    const normalized = normalizeRolePermissions(preset);
    if (isStoreOwner) {
      setPermissions(normalized);
      return;
    }
    const clamped: RolePermissions = {
      modules: { ...normalized.modules },
      capabilities: { ...normalized.capabilities },
    };
    for (const def of MODULE_DEFINITIONS) {
      const m = clamped.modules[def.key];
      const ceil = normalizedOperatorPerms.modules[def.key];
      const edit = m.edit && ceil.edit;
      const del = m.delete && ceil.delete;
      const view = (m.view && ceil.view) || edit || del;
      clamped.modules[def.key] = { view, edit, delete: del };
    }
    for (const cap of CAPABILITY_DEFINITIONS) {
      clamped.capabilities[cap.key] =
        clamped.capabilities[cap.key] && normalizedOperatorPerms.capabilities[cap.key];
    }
    setPermissions(clamped);
  }

  async function handleSave() {
    if (!name.trim()) {
      addToast(t('Role name is required', 'ရာထူးအမည် ထည့်ရန်လိုအပ်ပါသည်'), 'error');
      return;
    }

    setSaving(true);
    try {
      const url = editingRole ? `/api/roles/${editingRole.id}` : '/api/roles';
      const method = editingRole ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          permissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to save role', 'ရာထူးသိမ်းဆည်းမှု မအောင်မြင်ပါ'), 'error');
        return;
      }

      addToast(
        editingRole
          ? t('Role permissions updated', 'ရာထူးခွင့်ပြုချက်များ အပ်ဒိတ်ပြီးပါပြီ')
          : t('Custom role created', 'စိတ်ကြိုက်ရာထူးအသစ် ဖန်တီးပြီးပါပြီ'),
        'success'
      );
      closeModal();
      await onRolesChanged();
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
      const res = await fetch(`/api/roles/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to delete role', 'ရာထူးဖျက်မှု မအောင်မြင်ပါ'), 'error');
        return;
      }
      addToast(t('Custom role deleted', 'စိတ်ကြိုက်ရာထူး ဖျက်ပြီးပါပြီ'), 'success');
      setDeleteTarget(null);
      await onRolesChanged();
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  function summarizeRole(role: StoreRoleRecord) {
    const perms = normalizeRolePermissions(role.permissions);
    let viewCount = 0;
    let editCount = 0;
    let delCount = 0;
    for (const def of MODULE_DEFINITIONS) {
      const m = perms.modules[def.key];
      if (m.view) viewCount += 1;
      if (m.edit) editCount += 1;
      if (m.delete) delCount += 1;
    }
    return { viewCount, editCount, delCount };
  }

  const isLockedOwner = editingRole?.systemKey === 'OWNER';

  return (
    <div>
      {!canUseCustomRoles && (
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <PlanUpgradeGate
            feature="customRoles"
            currentPlanCode={currentPlanCode}
            canManageBilling={isStoreOwner}
            compact
          />
        </div>
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 'var(--space-md)',
          marginBottom: 'var(--space-lg)',
        }}
      >
        <div>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: 0 }}>
            {t('Store Roles & Permission Matrix', 'ဆိုင်ရာထူးနှင့် ခွင့်ပြုချက်ဇယား')}
          </h2>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
            {t(
              'Configure module-level View, Edit, and Delete permissions for each staff role.',
              'ဝန်ထမ်းရာထူးတစ်ခုချင်းစီအတွက် ဖောင်အလိုက် ကြည့်ရှုခွင့်၊ ပြင်ဆင်ခွင့်နှင့် ဖျက်ခွင့်များ သတ်မှတ်ပါ။'
            )}
          </p>
        </div>
        {canEditRoles && (
          <button
            className="btn btn-primary"
            onClick={openCreate}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={16} strokeWidth={2} />
            {t('Create Custom Role', 'စိတ်ကြိုက်ရာထူးအသစ် ဖန်တီးရန်')}
          </button>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: 'var(--space-md)',
        }}
      >
        {roles.map((role) => {
          const stats = summarizeRole(role);
          const isOwner = role.systemKey === 'OWNER';
          const isSystem = Boolean(role.systemKey);
          return (
            <div
              key={role.id}
              className="glass-card"
              style={{
                padding: 'var(--space-lg)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-sm)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isOwner ? (
                    <Lock size={16} style={{ color: 'var(--primary)' }} />
                  ) : (
                    <Shield size={16} style={{ color: 'var(--text-secondary)' }} />
                  )}
                  <span style={{ fontWeight: 700, fontSize: 'var(--text-base)' }}>{role.name}</span>
                  <span
                    className={`badge ${
                      isOwner ? 'badge-primary' : isSystem ? 'badge-success' : 'badge-neutral'
                    }`}
                  >
                    {isOwner
                      ? t('Locked', 'ပိတ်ထားသည်')
                      : isSystem
                        ? t('Default', 'မူလ')
                        : t('Custom', 'စိတ်ကြိုက်')}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {canEditRoles && !isOwner && canModifyRole(role) && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => openEdit(role)}
                      title={t('Edit permissions', 'ခွင့်ပြုချက်ပြင်ဆင်ရန်')}
                    >
                      <Pencil size={14} strokeWidth={1.75} />
                    </button>
                  )}
                  {canDeleteRoles && !isSystem && canModifyRole(role) && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setDeleteTarget(role)}
                      title={t('Delete role', 'ရာထူးဖျက်ရန်')}
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>

              {role.description && (
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 0 }}>
                  {role.description}
                </p>
              )}

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 4,
                  fontSize: 'var(--text-xs)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span className="badge badge-neutral">
                  {t('View', 'ကြည့်')}: {stats.viewCount}/{MODULE_DEFINITIONS.length}
                </span>
                <span className="badge badge-neutral">
                  {t('Edit', 'ပြင်')}: {stats.editCount}/{MODULE_DEFINITIONS.length}
                </span>
                <span className="badge badge-neutral">
                  {t('Delete', 'ဖျက်')}: {stats.delCount}/{MODULE_DEFINITIONS.length}
                </span>
              </div>

              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: 'var(--space-sm)',
                  borderTop: '1px solid var(--border-subtle)',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>
                  {t('Assigned staff', 'တာဝန်ပေးထားသောဝန်ထမ်း')}: <strong>{role.memberCount}</strong>
                </span>
                {isOwner && (
                  <span>{t('Full access', 'အပြည့်အဝ ခွင့်ပြု')}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 820, width: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="modal-header">
              <span className="modal-title">
                {editingRole
                  ? t(`Edit Role: ${editingRole.name}`, `ရာထူးပြင်ဆင်ရန်: ${editingRole.name}`)
                  : t('Create Custom Store Role', 'စိတ်ကြိုက်ဆိုင်ရာထူးအသစ် ဖန်တီးရန်')}
              </span>
              <button className="btn btn-ghost btn-icon" onClick={closeModal} type="button">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div
              className="modal-body"
              style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 'var(--space-md)' }}>
                <div className="input-group">
                  <label className="input-label">{t('Role Name', 'ရာထူးအမည်')} *</label>
                  <input
                    type="text"
                    className="input"
                    value={name}
                    disabled={Boolean(editingRole?.systemKey)}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('e.g. Stock Clerk, Role 1', 'ဥပမာ - စတော့စာရေး၊ Role 1')}
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">{t('Description', 'ဖော်ပြချက်')}</label>
                  <input
                    type="text"
                    className="input"
                    value={description}
                    disabled={isLockedOwner}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('Optional short note for this role', 'ရာထူးအတွက် မှတ်ချက်အတို')}
                  />
                </div>
              </div>

              {!isLockedOwner && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginRight: 4 }}>
                    {t('Quick Presets:', 'အမြန်ပုံစံများ:')}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyPreset(MANAGER_PERMISSIONS)}
                  >
                    {t('Manager', 'မန်နေဂျာ')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyPreset(CASHIER_PERMISSIONS)}
                  >
                    {t('Cashier', 'ငွေကိုင်')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyPreset(VIEW_ONLY_PERMISSIONS)}
                  >
                    {t('View Only', 'ကြည့်ရှုခွင့်သာ')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyPreset(OWNER_PERMISSIONS)}
                  >
                    {t('Select All', 'အားလုံးရွေး')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => applyPreset(EMPTY_PERMISSIONS)}
                  >
                    {t('Clear All', 'အားလုံးဖျက်')}
                  </button>
                </div>
              )}

              {/* Module x Action Matrix */}
              <div className="table-container" style={{ border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                <table className="table" style={{ marginBottom: 0 }}>
                  <thead>
                    <tr>
                      <th>{t('Module / Form', 'ဖောင် / မော်ဂျူး')}</th>
                      <th style={{ width: 90, textAlign: 'center' }}>{t('View', 'ကြည့်')}</th>
                      <th style={{ width: 110, textAlign: 'center' }}>{t('Edit / Add', 'ပြင် / ထည့်')}</th>
                      <th style={{ width: 110, textAlign: 'center' }}>{t('Delete / Void', 'ဖျက် / ပယ်')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['core', 'catalog', 'growth', 'finance', 'admin'] as const).map((group) => {
                      const items = MODULE_DEFINITIONS.filter((m) => m.group === group);
                      const grpLabel = GROUP_LABELS[group];
                      return (
                        <React.Fragment key={group}>
                          <tr style={{ background: 'var(--bg-secondary)' }}>
                            <td colSpan={4} style={{ fontWeight: 700, fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.04em', padding: '6px 12px' }}>
                              {language === 'mm' ? grpLabel.mm : grpLabel.en}
                            </td>
                          </tr>
                          {items.map((mod) => {
                            const perm = permissions.modules[mod.key];
                            const ceil = normalizedOperatorPerms.modules[mod.key];
                            return (
                              <tr key={mod.key}>
                                <td style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                                  {language === 'mm' ? mod.labelMm : mod.labelEn}
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <input
                                    type="checkbox"
                                    checked={perm.view}
                                    disabled={isLockedOwner || (!isStoreOwner && !ceil.view)}
                                    onChange={(e) =>
                                      toggleModuleAction(mod.key, 'view', e.target.checked)
                                    }
                                  />
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <input
                                    type="checkbox"
                                    checked={perm.edit}
                                    disabled={isLockedOwner || (!isStoreOwner && !ceil.edit)}
                                    onChange={(e) =>
                                      toggleModuleAction(mod.key, 'edit', e.target.checked)
                                    }
                                  />
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <input
                                    type="checkbox"
                                    checked={perm.delete}
                                    disabled={isLockedOwner || (!isStoreOwner && !ceil.delete)}
                                    onChange={(e) =>
                                      toggleModuleAction(mod.key, 'delete', e.target.checked)
                                    }
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Sensitive Capabilities */}
              <div
                style={{
                  border: '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-md)',
                  background: 'var(--bg-secondary)',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', marginBottom: 'var(--space-sm)' }}>
                  {t('Sensitive POS & Financial Permissions', 'အရေးကြီး POS နှင့် ငွေကြေးခွင့်ပြုချက်များ')}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-sm)' }}>
                  {CAPABILITY_DEFINITIONS.map((cap) => {
                    const capAllowed = isStoreOwner || normalizedOperatorPerms.capabilities[cap.key];
                    return (
                      <label
                        key={cap.key}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                          padding: 8,
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          cursor: isLockedOwner || !capAllowed ? 'default' : 'pointer',
                          opacity: capAllowed ? 1 : 0.6,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={permissions.capabilities[cap.key]}
                          disabled={isLockedOwner || !capAllowed}
                          onChange={(e) => toggleCapability(cap.key, e.target.checked)}
                          style={{ marginTop: 3 }}
                        />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                            {language === 'mm' ? cap.labelMm : cap.labelEn}
                          </div>
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            {language === 'mm' ? cap.descriptionMm : cap.descriptionEn}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeModal} disabled={saving}>
                {t('Cancel', 'ပယ်ဖျက်ရန်')}
              </button>
              {!isLockedOwner && (
                <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                  {saving
                    ? t('Saving...', 'သိမ်းနေသည်...')
                    : editingRole
                      ? t('Save Permissions', 'ခွင့်ပြုချက်သိမ်းရန်')
                      : t('Create Role', 'ရာထူးဖန်တီးရန်')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <span className="modal-title">{t('Delete Custom Role', 'စိတ်ကြိုက်ရာထူးဖျက်ရန်')}</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setDeleteTarget(null)} type="button">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <div className="modal-body">
              <p>
                {t(
                  `Delete custom role "${deleteTarget.name}"? This cannot be undone.`,
                  `"${deleteTarget.name}" စိတ်ကြိုက်ရာထူးကို ဖျက်လိုသည်မှာ သေချာပါသလား?`
                )}
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                {t('Cancel', 'ပယ်ဖျက်ရန်')}
              </button>
              <button className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
                {deleting ? t('Deleting...', 'ဖျက်နေသည်...') : t('Delete', 'ဖျက်ရန်')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
