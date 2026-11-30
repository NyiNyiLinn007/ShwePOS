import { requirePagePermission } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';
import { UsersClient } from '@/components/users/UsersClient';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const session = await requirePagePermission('users', 'view');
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
  const canManageRoles = hasModulePermission(
    session.user.store.permissions,
    'roles',
    'view',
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
      isStoreOwner={session.user.store.isOwner}
      operatorPermissions={session.user.store.permissions}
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
