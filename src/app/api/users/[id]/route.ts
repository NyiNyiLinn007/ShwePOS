import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { ApiError, requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { assertStoreQuota } from '@/lib/plans';
import { updateUserSchema } from '@/lib/validations';
import { deriveLegacyRole, isPermissionSubset, normalizeRolePermissions } from '@/lib/permissions';
import { logAudit } from '@/services/auditService';

function mapRoleKeyFromLegacy(legacyRole: string): 'OWNER' | 'MANAGER' | 'CASHIER' {
  if (legacyRole === 'ADMIN') return 'OWNER';
  if (legacyRole === 'MANAGER') return 'MANAGER';
  return 'CASHIER';
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const operator = await requirePermission('users', 'edit');

    const { id } = await params;
    const body = await request.json();
    const parsed = updateUserSchema.parse(body);

    const membership = await prisma.storeMember.findUnique({
      where: { storeId_userId: { storeId: operator.storeId, userId: id } },
      include: {
        user: true,
        storeRole: true,
      },
    });
    if (!membership) {
      return NextResponse.json({ error: 'User not found in this store' }, { status: 404 });
    }

    const existing = membership.user;

    // Resolve target StoreRole if changed
    let targetRole = membership.storeRole;
    if (parsed.storeRoleId && parsed.storeRoleId !== membership.storeRoleId) {
      const found = await prisma.storeRole.findFirst({
        where: { id: parsed.storeRoleId, storeId: operator.storeId },
      });
      if (!found) {
        throw new ApiError('Selected store role not found', 400);
      }
      targetRole = found;
    } else if (parsed.role && !parsed.storeRoleId) {
      const desiredKey = mapRoleKeyFromLegacy(parsed.role);
      if (desiredKey !== membership.storeRole.systemKey) {
        const found = await prisma.storeRole.findFirst({
          where: { storeId: operator.storeId, systemKey: desiredKey },
        });
        if (found) targetRole = found;
      }
    }

    const nextIsOwner = targetRole.systemKey === 'OWNER';
    const nextMemberActive = parsed.isActive !== undefined ? parsed.isActive : membership.isActive;
    const existingPerms = normalizeRolePermissions(membership.storeRole.permissions);
    const targetPerms = normalizeRolePermissions(targetRole.permissions);

    if ((nextIsOwner || membership.isOwner) && !operator.store.isOwner) {
      throw new ApiError('Only store owners can modify Owner accounts or roles', 403);
    }

    if (!operator.store.isOwner) {
      if (!isPermissionSubset(existingPerms, operator.store.permissions)) {
        throw new ApiError(
          'You cannot modify a user whose current role permissions exceed your own',
          403,
          'ROLE_PERMISSION_DENIED'
        );
      }
      if (targetRole.id !== membership.storeRoleId) {
        if (id === operator.id) {
          throw new ApiError('You cannot change your own role', 403, 'ROLE_PERMISSION_DENIED');
        }
        if (!isPermissionSubset(targetPerms, operator.store.permissions)) {
          throw new ApiError(
            'You cannot assign a role with permissions exceeding your own',
            403,
            'ROLE_PERMISSION_DENIED'
          );
        }
      }
    }

    if (id === operator.id) {
      if (parsed.isActive === false) {
        throw new ApiError('You cannot deactivate your own account', 400);
      }
      if (membership.isOwner && !nextIsOwner) {
        throw new ApiError('You cannot remove your own Owner role', 400);
      }
    }

    // Protect Platform Super Admin credentials from tenant-level takeover (C-7)
    const isProtectedPlatformAdmin = existing.isPlatformAdmin && !operator.isPlatformAdmin;
    const requestedGlobalCredentialChange =
      Boolean(parsed.password && parsed.password.trim().length > 0) ||
      (parsed.email !== undefined && parsed.email.toLowerCase().trim() !== existing.email) ||
      (parsed.name !== undefined && parsed.name !== existing.name) ||
      (parsed.phone !== undefined && (parsed.phone || null) !== existing.phone);
    if (isProtectedPlatformAdmin && requestedGlobalCredentialChange) {
      throw new ApiError(
        'Platform Administrator account credentials cannot be modified from a store',
        403
      );
    }

    // Check whether this user belongs to unrelated stores (protects shared multi-store credentials)
    const [allUserMemberships, operatorOwnedStores] = await Promise.all([
      prisma.storeMember.findMany({
        where: { userId: id },
        select: { storeId: true },
      }),
      prisma.storeMember.findMany({
        where: {
          userId: operator.id,
          isOwner: true,
          isActive: true,
          store: { isActive: true },
        },
        select: { storeId: true },
      }),
    ]);
    const operatorOwnedSet = new Set(operatorOwnedStores.map((s) => s.storeId));
    const hasUnrelatedStore = allUserMemberships.some(
      (m) => m.storeId !== operator.storeId && !operatorOwnedSet.has(m.storeId)
    );

    if (hasUnrelatedStore && requestedGlobalCredentialChange) {
      throw new ApiError(
        'Shared multi-store user credentials (name, email, phone, password) cannot be modified from an unrelated store',
        403
      );
    }

    const email = parsed.email ? parsed.email.toLowerCase().trim() : undefined;
    if (!hasUnrelatedStore && !isProtectedPlatformAdmin && email && email !== existing.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email } });
      if (emailTaken) {
        return NextResponse.json(
          { error: 'A user with this email already exists' },
          { status: 409 }
        );
      }
    }

    const nextLegacyRole = deriveLegacyRole(
      targetRole.systemKey,
      nextIsOwner,
      targetPerms
    );

    const userUpdateData: Record<string, unknown> = {};
    if (!hasUnrelatedStore && !isProtectedPlatformAdmin) {
      if (parsed.name !== undefined) userUpdateData.name = parsed.name;
      if (email !== undefined) userUpdateData.email = email;
      if (parsed.phone !== undefined) userUpdateData.phone = parsed.phone || null;
      if (parsed.password && parsed.password.trim().length > 0) {
        userUpdateData.password = await bcrypt.hash(parsed.password, 10);
      }
      if (allUserMemberships.length === 1) {
        userUpdateData.role = nextLegacyRole;
        if (parsed.isActive !== undefined) {
          userUpdateData.isActive = parsed.isActive;
        }
      }
    }
    if (!hasUnrelatedStore && !isProtectedPlatformAdmin && nextMemberActive && !existing.isActive) {
      // Re-enable global User.isActive only when account does not belong to unrelated tenants (H-2)
      userUpdateData.isActive = true;
    }

    const wasEffectivelyActive = membership.isActive && existing.isActive;
    const nextUserActive =
      userUpdateData.isActive !== undefined ? Boolean(userUpdateData.isActive) : existing.isActive;
    const willBeEffectivelyActive = nextMemberActive && nextUserActive;

    const roleChanged = targetRole.id !== membership.storeRoleId;
    const activeChanged = nextMemberActive !== membership.isActive || nextUserActive !== existing.isActive;
    const demotingOrDeactivatingOwner =
      membership.isOwner &&
      membership.isActive &&
      (!nextIsOwner || !nextMemberActive || !nextUserActive);

    const selfCredentialsChanged =
      id === operator.id &&
      ((email !== undefined && email !== existing.email) ||
        Boolean(parsed.password && parsed.password.trim().length > 0));

    if (
      roleChanged ||
      activeChanged ||
      (email !== undefined && email !== existing.email) ||
      Boolean(parsed.password && parsed.password.trim().length > 0)
    ) {
      userUpdateData.sessionVersion = { increment: 1 };
    }

    const updated = await prisma.$transaction(async (tx) => {
      let storeLocked = false;
      if (!wasEffectivelyActive && willBeEffectivelyActive) {
        await assertStoreQuota({
          storeId: operator.storeId,
          planQuotas: operator.store.planQuotas,
          quota: 'users',
          tx,
          lockStore: true,
        });
        storeLocked = true;
      }

      if (demotingOrDeactivatingOwner) {
        // Serialize concurrent owner demotions/deactivations to prevent zero-owner write skew (H-4)
        if (!storeLocked) {
          await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${operator.storeId} FOR UPDATE`;
        }
        const remainingOwners = await tx.storeMember.count({
          where: {
            storeId: operator.storeId,
            isOwner: true,
            isActive: true,
            user: { isActive: true },
            userId: { not: id },
          },
        });
        if (remainingOwners < 1) {
          throw new ApiError('Cannot deactivate or demote the last active Owner of this store', 409);
        }
      }

      const updatedMember = await tx.storeMember.update({
        where: { id: membership.id },
        data: {
          storeRoleId: targetRole.id,
          isOwner: nextIsOwner,
          isActive: nextMemberActive,
        },
      });

      const updatedUser =
        Object.keys(userUpdateData).length > 0
          ? await tx.user.update({
              where: { id },
              data: userUpdateData,
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                isActive: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : {
              id: existing.id,
              name: existing.name,
              email: existing.email,
              phone: existing.phone,
              isActive: existing.isActive,
              createdAt: existing.createdAt,
              updatedAt: existing.updatedAt,
            };

      await logAudit(
        {
          storeId: operator.storeId,
          userId: operator.id,
          action: 'USER_UPDATED',
          entityType: 'USER',
          entityId: updatedUser.id,
          summary: `Updated staff ${updatedUser.name} (Role: ${membership.storeRole.name} -> ${targetRole.name}, Active: ${membership.isActive} -> ${updatedMember.isActive})`,
          metadata: {
            targetUserId: updatedUser.id,
            targetEmail: updatedUser.email,
            oldRoleName: membership.storeRole.name,
            newRoleName: targetRole.name,
            oldActive: membership.isActive,
            newActive: updatedMember.isActive,
            passwordChanged: Boolean(!hasUnrelatedStore && parsed.password && parsed.password.trim().length > 0),
          },
        },
        tx
      );

      return { updatedUser, updatedMember };
    });

    return NextResponse.json({
      id: updated.updatedUser.id,
      memberId: updated.updatedMember.id,
      name: updated.updatedUser.name,
      email: updated.updatedUser.email,
      role: nextLegacyRole,
      storeRoleId: targetRole.id,
      storeRoleName: targetRole.name,
      storeRoleSystemKey: targetRole.systemKey,
      isOwner: updated.updatedMember.isOwner,
      phone: updated.updatedUser.phone,
      isActive: updated.updatedMember.isActive && updated.updatedUser.isActive,
      createdAt: updated.updatedUser.createdAt,
      updatedAt: updated.updatedUser.updatedAt,
      ...(selfCredentialsChanged ? { reauthRequired: true } : {}),
    });
  } catch (error) {
    return handleApiError(error, 'Failed to update user');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const operator = await requirePermission('users', 'delete');

    const { id } = await params;

    if (id === operator.id) {
      throw new ApiError('You cannot deactivate your own account', 400);
    }

    const membership = await prisma.storeMember.findUnique({
      where: { storeId_userId: { storeId: operator.storeId, userId: id } },
      include: { user: true, storeRole: true },
    });
    if (!membership) {
      return NextResponse.json({ error: 'User not found in this store' }, { status: 404 });
    }
    if (membership.isOwner && !operator.store.isOwner) {
      throw new ApiError('Only store owners can deactivate an Owner account', 403);
    }
    const existingPerms = normalizeRolePermissions(membership.storeRole.permissions);
    if (!operator.store.isOwner && !isPermissionSubset(existingPerms, operator.store.permissions)) {
      throw new ApiError(
        'You cannot deactivate a user whose role permissions exceed your own',
        403,
        'ROLE_PERMISSION_DENIED'
      );
    }

    await prisma.$transaction(async (tx) => {
      if (membership.isOwner && membership.isActive) {
        await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${operator.storeId} FOR UPDATE`;
        const remainingOwners = await tx.storeMember.count({
          where: {
            storeId: operator.storeId,
            isOwner: true,
            isActive: true,
            user: { isActive: true },
            userId: { not: id },
          },
        });
        if (remainingOwners < 1) {
          throw new ApiError('Cannot deactivate the last active Owner of this store', 409);
        }
      }

      await tx.storeMember.update({
        where: { id: membership.id },
        data: { isActive: false },
      });

      const otherActiveMemberships = await tx.storeMember.count({
        where: { userId: id, isActive: true, storeId: { not: operator.storeId } },
      });

      await tx.user.update({
        where: { id },
        data: {
          sessionVersion: { increment: 1 },
          ...(otherActiveMemberships === 0 && !membership.user.isPlatformAdmin
            ? { isActive: false }
            : {}),
        },
      });

      await logAudit(
        {
          storeId: operator.storeId,
          userId: operator.id,
          action: 'USER_UPDATED',
          entityType: 'USER',
          entityId: membership.user.id,
          summary: `Deactivated staff ${membership.user.name} (${membership.user.email})`,
          metadata: { targetUserId: membership.user.id, deactivated: true },
        },
        tx
      );
    });

    return NextResponse.json({
      success: true,
      message: 'User deactivated successfully',
    });
  } catch (error) {
    return handleApiError(error, 'Failed to deactivate user');
  }
}
