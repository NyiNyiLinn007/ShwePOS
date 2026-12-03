import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import {
  hasModulePermission,
  isPermissionSubset,
  normalizeRolePermissions,
} from '@/lib/permissions';
import { logAudit } from '@/services/auditService';

function formatRoleResponse(role: {
  id: string;
  storeId: string;
  name: string;
  description: string | null;
  systemKey: string | null;
  permissions: unknown;
  createdAt: Date;
  updatedAt: Date;
  _count: { members: number };
}) {
  return {
    id: role.id,
    storeId: role.storeId,
    name: role.name,
    description: role.description,
    systemKey: role.systemKey,
    permissions: normalizeRolePermissions(role.permissions),
    memberCount: role._count.members,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}

export async function listStoreRoles(user: AuthUser) {
  const canView =
    user.store.isOwner ||
    hasModulePermission(user.store.permissions, 'roles', 'view') ||
    hasModulePermission(user.store.permissions, 'users', 'view');
  if (!canView) {
    throw new ApiError('Insufficient permissions to view store roles', 403);
  }

  const roles = await prisma.storeRole.findMany({
    where: { storeId: user.storeId },
    include: { _count: { select: { members: true } } },
    orderBy: [{ createdAt: 'asc' }],
  });

  const orderWeight = (systemKey: string | null) =>
    systemKey === 'OWNER' ? 0 : systemKey === 'MANAGER' ? 1 : systemKey === 'CASHIER' ? 2 : 3;

  return roles
    .sort((a, b) => orderWeight(a.systemKey) - orderWeight(b.systemKey) || a.name.localeCompare(b.name))
    .map(formatRoleResponse);
}

export async function createStoreRole(
  input: { name: string; description?: string | null; permissions: unknown },
  user: AuthUser
) {
  const name = input.name.trim();
  const dup = await prisma.storeRole.findFirst({
    where: { storeId: user.storeId, name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  });
  if (dup) {
    throw new ApiError(`A role named "${name}" already exists in this store`, 409);
  }

  const normalizedPermissions = normalizeRolePermissions(input.permissions);
  if (!user.store.isOwner && !isPermissionSubset(normalizedPermissions, user.store.permissions)) {
    throw new ApiError(
      'You cannot create a role with permissions or capabilities that you do not possess',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }

  const created = await prisma.storeRole.create({
    data: {
      storeId: user.storeId,
      name,
      description: input.description?.trim() || null,
      systemKey: null,
      permissions: normalizedPermissions as unknown as object,
    },
    include: { _count: { select: { members: true } } },
  });

  await logAudit({
    storeId: user.storeId,
    userId: user.id,
    action: 'ROLE_CREATED',
    entityType: 'ROLE',
    entityId: created.id,
    summary: `Created custom role "${created.name}"`,
    metadata: { roleName: created.name },
  });

  return formatRoleResponse(created);
}

export async function updateStoreRole(
  id: string,
  input: { name?: string; description?: string | null; permissions?: unknown },
  user: AuthUser
) {
  const existing = await prisma.storeRole.findFirst({
    where: { id, storeId: user.storeId },
  });
  if (!existing) {
    throw new ApiError('Role not found', 404);
  }
  if (existing.systemKey === 'OWNER') {
    throw new ApiError('The built-in Owner role cannot be modified', 400);
  }
  if (!user.store.isOwner && existing.id === user.store.storeRoleId) {
    throw new ApiError('You cannot modify your own assigned role', 403, 'ROLE_PERMISSION_DENIED');
  }

  const nextName =
    input.name !== undefined && existing.systemKey === null
      ? input.name.trim()
      : existing.name;

  if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
    const dup = await prisma.storeRole.findFirst({
      where: {
        storeId: user.storeId,
        id: { not: existing.id },
        name: { equals: nextName, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (dup) {
      throw new ApiError(`A role named "${nextName}" already exists in this store`, 409);
    }
  }

  const prevPermissions = normalizeRolePermissions(existing.permissions);
  const nextPermissions =
    input.permissions !== undefined
      ? normalizeRolePermissions(input.permissions)
      : prevPermissions;

  if (!user.store.isOwner) {
    if (!isPermissionSubset(prevPermissions, user.store.permissions)) {
      throw new ApiError(
        'You cannot modify a role whose current permissions exceed your own',
        403,
        'ROLE_PERMISSION_DENIED'
      );
    }
    if (!isPermissionSubset(nextPermissions, user.store.permissions)) {
      throw new ApiError(
        'You cannot grant permissions or capabilities that you do not possess',
        403,
        'ROLE_PERMISSION_DENIED'
      );
    }
  }

  const permissionsRevoked = !isPermissionSubset(prevPermissions, nextPermissions);

  const updated = await prisma.$transaction(async (tx) => {
    const roleRow = await tx.storeRole.update({
      where: { id: existing.id },
      data: {
        name: nextName,
        ...(input.description !== undefined && {
          description: input.description?.trim() || null,
        }),
        permissions: nextPermissions as unknown as object,
      },
      include: { _count: { select: { members: true } } },
    });

    if (permissionsRevoked) {
      await tx.user.updateMany({
        where: {
          id: { not: user.id },
          storeMemberships: {
            some: {
              storeId: user.storeId,
              storeRoleId: existing.id,
              isActive: true,
            },
          },
        },
        data: { sessionVersion: { increment: 1 } },
      });
    }

    return roleRow;
  });

  await logAudit({
    storeId: user.storeId,
    userId: user.id,
    action: 'ROLE_UPDATED',
    entityType: 'ROLE',
    entityId: updated.id,
    summary: `Updated role permissions for "${updated.name}"`,
    metadata: { roleName: updated.name, systemKey: updated.systemKey },
  });

  return formatRoleResponse(updated);
}

export async function deleteStoreRole(id: string, user: AuthUser) {
  const existing = await prisma.storeRole.findFirst({
    where: { id, storeId: user.storeId },
    include: { _count: { select: { members: true } } },
  });
  if (!existing) {
    throw new ApiError('Role not found', 404);
  }
  if (existing.systemKey) {
    throw new ApiError('Built-in system roles cannot be deleted', 400);
  }
  const existingPerms = normalizeRolePermissions(existing.permissions);
  if (!user.store.isOwner && !isPermissionSubset(existingPerms, user.store.permissions)) {
    throw new ApiError(
      'You cannot delete a role whose permissions exceed your own',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }
  if (existing._count.members > 0) {
    throw new ApiError(
      `Cannot delete role "${existing.name}": ${existing._count.members} staff member(s) are still assigned to it. Reassign them first.`,
      409
    );
  }

  await prisma.storeRole.delete({ where: { id: existing.id } });

  await logAudit({
    storeId: user.storeId,
    userId: user.id,
    action: 'ROLE_DELETED',
    entityType: 'ROLE',
    entityId: existing.id,
    summary: `Deleted custom role "${existing.name}"`,
    metadata: { roleName: existing.name },
  });

  return { success: true, message: 'Role deleted successfully' };
}
