'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/utils';
import { User, Pencil, Trash2 } from '@/components/ui/Icons';
import type { UserRecord } from '@/components/users/UserModals';

interface UsersTableSectionProps {
  totalUsers: number;
  activeCount: number;
  rolesCount: number;
  filteredUsers: UserRecord[];
  currentUserId: string;
  searchQuery: string;
  canEditUsers: boolean;
  canDeleteUsers: boolean;
  canModifyTargetUser: (user: UserRecord) => boolean;
  onSearchChange: (value: string) => void;
  onEditUser: (user: UserRecord) => void;
  onDeleteUser: (user: UserRecord) => void;
}

function getRoleBadgeClass(user: UserRecord): string {
  if (user.isOwner || user.storeRoleSystemKey === 'OWNER' || user.role === 'ADMIN') {
    return 'badge-primary';
  }
  if (user.storeRoleSystemKey === 'MANAGER' || user.role === 'MANAGER') {
    return 'badge-success';
  }
  return 'badge-neutral';
}

export function UsersTableSection({
  totalUsers,
  activeCount,
  rolesCount,
  filteredUsers,
  currentUserId,
  searchQuery,
  canEditUsers,
  canDeleteUsers,
  canModifyTargetUser,
  onSearchChange,
  onEditUser,
  onDeleteUser,
}: UsersTableSectionProps) {
  const { t } = useI18n();

  function getRoleDisplayName(user: UserRecord): string {
    if (user.storeRoleName) return user.storeRoleName;
    return t(user.role.toLowerCase());
  }

  return (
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
            {totalUsers}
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
            {rolesCount}
          </div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t('Store Roles', 'ဆိုင်ရာထူးများ')}
          </div>
        </div>
        <div className="glass-card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
          <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--info)' }}>
            {totalUsers - activeCount}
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
            onChange={(e) => onSearchChange(e.target.value)}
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
                              onClick={() => onEditUser(user)}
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
                                onClick={() => onDeleteUser(user)}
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
  );
}
