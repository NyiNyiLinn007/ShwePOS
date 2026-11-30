import { redirect } from 'next/navigation';
import { requirePageAuth } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';
import { UsersClient } from '@/components/users/UsersClient';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const session = await requirePageAuth();
  if (!session.user.storeId) {
    redirect(session.user.isPlatformAdmin ? '/admin' : '/login?reason=store_suspended');
  }
  const canViewUsers = hasModulePermission(
    session.user.store.permissions,
    'users',
    'view',
    session.user.store.isOwner
  );
  const canManageRoles = hasModulePermission(
    session.user.store.permissions,
    'roles',
    'view',
    session.user.store.isOwner
  );
  if (!canViewUsers && !canManageRoles) {
    redirect('/');
  }
  const canEditUsers = hasModulePermission(
    session.user.store.permissions,
    'users',
    'edit',
    session.user.store.isOwner
  );
  const canDeleteUsers = hasModulePermission(
    session.user.store.permissions,
    'users',
    'delete',
    session.user.store.isOwner
  );
  const canEditRoles = hasModulePermission(
    session.user.store.permissions,
    'roles',
    'edit',
    session.user.store.isOwner
  );
  const canDeleteRoles = hasModulePermission(
    session.user.store.permissions,
    'roles',
    'delete',
    session.user.store.isOwner
  );

  return (
    <UsersClient
      currentUserId={session.user.id}
      currentStoreRoleId={session.user.store.storeRoleId}
      isStoreOwner={session.user.store.isOwner}
      operatorPermissions={session.user.store.permissions}
      canViewUsers={canViewUsers}
      canEditUsers={canEditUsers}
      canDeleteUsers={canDeleteUsers}
      canManageRoles={canManageRoles}
      canEditRoles={canEditRoles}
      canDeleteRoles={canDeleteRoles}
      canUseCustomRoles={session.user.store.planFeatures.customRoles}
      currentPlanCode={session.user.store.effectivePlanCode}
    />
  );
}
