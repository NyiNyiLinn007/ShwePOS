import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { updateStoreRoleSchema } from '@/lib/validations';
import { isPermissionSubset, normalizeRolePermissions } from '@/lib/permissions';
import { logAudit } from '@/services/auditService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('roles', 'edit');
    assertPlanFeature(user.store.planFeatures, 'customRoles');
    const { id } = await params;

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

    const parsed = updateStoreRoleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const nextName =
      parsed.data.name !== undefined && existing.systemKey === null
        ? parsed.data.name.trim()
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
      parsed.data.permissions !== undefined
        ? normalizeRolePermissions(parsed.data.permissions)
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
          ...(parsed.data.description !== undefined && {
            description: parsed.data.description?.trim() || null,
          }),
          permissions: nextPermissions as unknown as object,
        },
        include: {
          _count: { select: { members: true } },
        },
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

    return NextResponse.json({
      id: updated.id,
      storeId: updated.storeId,
      name: updated.name,
      description: updated.description,
      systemKey: updated.systemKey,
      permissions: normalizeRolePermissions(updated.permissions),
      memberCount: updated._count.members,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, 'Failed to update store role');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('roles', 'delete');
    assertPlanFeature(user.store.planFeatures, 'customRoles');
    const { id } = await params;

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

    return NextResponse.json({ success: true, message: 'Role deleted successfully' });
  } catch (error) {
    return handleApiError(error, 'Failed to delete store role');
  }
}
