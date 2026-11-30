'use client';

import React from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/utils';
import { Users, User, Shield } from '@/components/ui/Icons';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  storeRoleId?: string;
  storeRoleName?: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

interface UserManagementSectionProps {
  users: UserRecord[];
  setUsers?: React.Dispatch<React.SetStateAction<UserRecord[]>>;
}

export function UserManagementSection({ users }: UserManagementSectionProps) {
  const { t } = useI18n();

  function getRoleLabel(role: string): string {
    return t(role.toLowerCase());
  }

  function getRoleBadgeClass(role: string): string {
    if (role === 'ADMIN') return 'badge-primary';
    if (role === 'MANAGER') return 'badge-success';
    return 'badge-neutral';
  }

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 'var(--space-md)',
          marginBottom: 'var(--space-lg)',
        }}
      >
        <div>
          <h3
            className="heading-4"
            style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <Users size={18} strokeWidth={1.75} />
            {t('Staff & Store Roles', 'ဝန်ထမ်းနှင့် ဆိုင်ရာထူးများ')}
          </h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {t(
              'Add staff accounts or customize role permissions in the Staff & Roles workspace',
              'ဝန်ထမ်းအကောင့်များနှင့် စိတ်ကြိုက်ရာထူးခွင့်ပြုချက်များကို Staff & Roles စာမျက်နှာတွင် စီမံနိုင်သည်'
            )}
          </p>
        </div>
        <Link
          href="/users"
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Shield size={15} strokeWidth={1.75} />
          {t('Manage Staff & Roles', 'ဝန်ထမ်းနှင့် ရာထူးများ စီမံရန်')}
        </Link>
      </div>

      {users.length === 0 ? (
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
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          background: 'var(--bg-tertiary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 14,
                          fontWeight: 700,
                          color: 'var(--primary)',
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
                        <div style={{ fontWeight: 600 }}>{user.name}</div>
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
                    <span className={`badge ${getRoleBadgeClass(user.role)}`}>
                      {user.storeRoleName || getRoleLabel(user.role)}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${user.isActive ? 'badge-success' : 'badge-neutral'}`}>
                      {user.isActive ? t('Active', 'အသုံးပြုနေဆဲ') : t('Inactive', 'ပိတ်ထားသည်')}
                    </span>
                  </td>
                  <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    {formatDate(user.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
