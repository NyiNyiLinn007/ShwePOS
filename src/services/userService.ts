import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { assertStoreQuota } from '@/lib/plans';
import type { CreateUserInput, UpdateUserInput } from '@/lib/validations';
import { deriveLegacyRole, isPermissionSubset, normalizeRolePermissions } from '@/lib/permissions';
import { logAudit } from '@/services/auditService';

function mapRoleKeyFromLegacy(legacyRole: string): 'OWNER' | 'MANAGER' | 'CASHIER' {
  if (legacyRole === 'ADMIN') return 'OWNER';
  if (legacyRole === 'MANAGER') return 'MANAGER';
  return 'CASHIER';
}

export async function listStoreUsers(operator: AuthUser) {
  const members = await prisma.storeMember.findMany({
    where: { storeId: operator.storeId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      storeRole: {
        select: {
          id: true,
          name: true,
          systemKey: true,
          permissions: true,
        },
      },
    },
    orderBy: [{ isOwner: 'desc' }, { joinedAt: 'desc' }],
  });

  return members.map((m) => ({
    id: m.user.id,
    memberId: m.id,
    name: m.user.name,
    email: m.user.email,
    role: deriveLegacyRole(
      m.storeRole.systemKey,
      m.isOwner,
      normalizeRolePermissions(m.storeRole.permissions)
    ),
    storeRoleId: m.storeRole.id,
    storeRoleName: m.storeRole.name,
    storeRoleSystemKey: m.storeRole.systemKey,
    isOwner: m.isOwner,
    phone: m.user.phone,
    isActive: m.isActive && m.user.isActive,
    createdAt: m.joinedAt,
    updatedAt: m.updatedAt,
  }));
}

export async function createStoreUser(input: CreateUserInput, operator: AuthUser) {
  const { name, password, role, storeRoleId, phone, isActive } = input;
  const email = input.email.toLowerCase().trim();

  const targetRole = storeRoleId
    ? await prisma.storeRole.findFirst({
        where: { id: storeRoleId, storeId: operator.storeId },
      })
    : await prisma.storeRole.findFirst({
        where: {
          storeId: operator.storeId,
          systemKey: mapRoleKeyFromLegacy(role || 'CASHIER'),
        },
      });

  if (!targetRole) {
    throw new ApiError('Selected store role not found', 400);
  }

  const assignsOwner = targetRole.systemKey === 'OWNER';
  const targetPerms = normalizeRolePermissions(targetRole.permissions);
  if (assignsOwner && !operator.store.isOwner) {
    throw new ApiError('Only store owners can assign the Owner role', 403);
  }
  if (!operator.store.isOwner && !isPermissionSubset(targetPerms, operator.store.permissions)) {
    throw new ApiError(
      'You cannot assign a role with permissions exceeding your own',
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }

  const legacyRole = deriveLegacyRole(targetRole.systemKey, assignsOwner, targetPerms);

  const existingUser = await prisma.user.findUnique({
    where: { email },
    include: {
      storeMemberships: {
        select: {
          storeId: true,
          isActive: true,
          store: { select: { isActive: true } },
        },
      },
    },
  });

  if (existingUser) {
    const alreadyInThisStore = existingUser.storeMemberships.some(
      (m) => m.storeId === operator.storeId
    );
    if (alreadyInThisStore) {
      throw new ApiError('A staff member with this email already belongs to this store', 409);
    }

    if (!operator.store.isOwner) {
      throw new ApiError('A user with this email already exists', 409);
    }

    const operatorOwnedStores = await prisma.storeMember.findMany({
      where: {
        userId: operator.id,
        isOwner: true,
        isActive: true,
        store: { isActive: true },
      },
      select: { storeId: true },
    });
    const operatorOwnedSet = new Set(operatorOwnedStores.map((s) => s.storeId));
    const worksInOperatorBranch =
      operatorOwnedSet.has(operator.storeId) &&
      existingUser.storeMemberships.some(
        (m) => m.isActive && m.store.isActive && operatorOwnedSet.has(m.storeId)
      );
    const belongsToUnrelatedStore = existingUser.storeMemberships.some(
      (m) => !operatorOwnedSet.has(m.storeId)
    );

    if (!worksInOperatorBranch || belongsToUnrelatedStore) {
      throw new ApiError('A user with this email already exists', 409);
    }

    const member = await prisma.$transaction(async (tx) => {
      if (isActive !== false) {
        await assertStoreQuota({
          storeId: operator.storeId,
          planQuotas: operator.store.planQuotas,
          quota: 'users',
          tx,
          lockStore: true,
        });
      }
      if (
        isActive !== false &&
        !existingUser.isActive &&
        !existingUser.isPlatformAdmin &&
        !belongsToUnrelatedStore
      ) {
        await tx.user.update({
          where: { id: existingUser.id },
          data: { isActive: true },
        });
      }
      return tx.storeMember.create({
        data: {
          storeId: operator.storeId,
          userId: existingUser.id,
          storeRoleId: targetRole.id,
          isOwner: assignsOwner,
          isActive: isActive !== undefined ? isActive : true,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              isActive: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          storeRole: {
            select: { id: true, name: true, systemKey: true },
          },
        },
      });
    });

    await logAudit({
      storeId: operator.storeId,
      userId: operator.id,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: existingUser.id,
      summary: `Added existing staff ${existingUser.name} (${existingUser.email}) with role ${targetRole.name}`,
      metadata: {
        email: existingUser.email,
        storeRoleId: targetRole.id,
        storeRoleName: targetRole.name,
      },
    });

    return {
      id: member.user.id,
      memberId: member.id,
      name: member.user.name,
      email: member.user.email,
      role: legacyRole,
      storeRoleId: member.storeRole.id,
      storeRoleName: member.storeRole.name,
      storeRoleSystemKey: member.storeRole.systemKey,
      isOwner: member.isOwner,
      phone: member.user.phone,
      isActive: member.isActive && member.user.isActive,
      createdAt: member.joinedAt,
      updatedAt: member.updatedAt,
    };
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const created = await prisma.$transaction(async (tx) => {
    if (isActive !== false) {
      await assertStoreQuota({
        storeId: operator.storeId,
        planQuotas: operator.store.planQuotas,
        quota: 'users',
        tx,
        lockStore: true,
      });
    }

    const user = await tx.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: legacyRole,
        phone: phone || null,
        isActive: isActive !== undefined ? isActive : true,
        emailVerifiedAt: new Date(),
        defaultStoreId: operator.storeId,
      },
    });

    const member = await tx.storeMember.create({
      data: {
        storeId: operator.storeId,
        userId: user.id,
        storeRoleId: targetRole.id,
        isOwner: assignsOwner,
        isActive: isActive !== undefined ? isActive : true,
      },
    });

    await logAudit(
      {
        storeId: operator.storeId,
        userId: operator.id,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: user.id,
        summary: `Created user ${user.name} (${user.email}) with role ${targetRole.name}`,
        metadata: {
          email: user.email,
          role: legacyRole,
          storeRoleId: targetRole.id,
          storeRoleName: targetRole.name,
          isActive: member.isActive,
        },
      },
      tx
    );

    return { user, member };
  });

  return {
    id: created.user.id,
    memberId: created.member.id,
    name: created.user.name,
    email: created.user.email,
    role: legacyRole,
    storeRoleId: targetRole.id,
    storeRoleName: targetRole.name,
    storeRoleSystemKey: targetRole.systemKey,
    isOwner: created.member.isOwner,
    phone: created.user.phone,
    isActive: created.member.isActive,
    createdAt: created.user.createdAt,
    updatedAt: created.user.updatedAt,
  };
}

export async function updateStoreUser(id: string, input: UpdateUserInput, operator: AuthUser) {
  const membership = await prisma.storeMember.findUnique({
    where: { storeId_userId: { storeId: operator.storeId, userId: id } },
    include: {
      user: true,
      storeRole: true,
    },
  });
  if (!membership) {
    throw new ApiError('User not found in this store', 404);
  }

  const existing = membership.user;

  let targetRole = membership.storeRole;
  if (input.storeRoleId && input.storeRoleId !== membership.storeRoleId) {
    const found = await prisma.storeRole.findFirst({
      where: { id: input.storeRoleId, storeId: operator.storeId },
    });
    if (!found) {
      throw new ApiError('Selected store role not found', 400);
    }
    targetRole = found;
  } else if (input.role && !input.storeRoleId) {
    const desiredKey = mapRoleKeyFromLegacy(input.role);
    if (desiredKey !== membership.storeRole.systemKey) {
      const found = await prisma.storeRole.findFirst({
        where: { storeId: operator.storeId, systemKey: desiredKey },
      });
      if (found) targetRole = found;
    }
  }

  const nextIsOwner = targetRole.systemKey === 'OWNER';
  const nextMemberActive = input.isActive !== undefined ? input.isActive : membership.isActive;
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
    if (input.isActive === false) {
      throw new ApiError('You cannot deactivate your own account', 400);
    }
    if (membership.isOwner && !nextIsOwner) {
      throw new ApiError('You cannot remove your own Owner role', 400);
    }
  }

  const isProtectedPlatformAdmin = existing.isPlatformAdmin && !operator.isPlatformAdmin;
  const requestedGlobalCredentialChange =
    Boolean(input.password && input.password.trim().length > 0) ||
    (input.email !== undefined && input.email.toLowerCase().trim() !== existing.email) ||
    (input.name !== undefined && input.name !== existing.name) ||
    (input.phone !== undefined && (input.phone || null) !== existing.phone);
  if (isProtectedPlatformAdmin && requestedGlobalCredentialChange) {
    throw new ApiError(
      'Platform Administrator account credentials cannot be modified from a store',
      403
    );
  }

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

  const email = input.email ? input.email.toLowerCase().trim() : undefined;
  if (!hasUnrelatedStore && !isProtectedPlatformAdmin && email && email !== existing.email) {
    const emailTaken = await prisma.user.findUnique({ where: { email } });
    if (emailTaken) {
      throw new ApiError('A user with this email already exists', 409);
    }
  }

  const nextLegacyRole = deriveLegacyRole(targetRole.systemKey, nextIsOwner, targetPerms);

  const userUpdateData: Record<string, unknown> = {};
  if (!hasUnrelatedStore && !isProtectedPlatformAdmin) {
    if (input.name !== undefined) userUpdateData.name = input.name;
    if (email !== undefined) userUpdateData.email = email;
    if (input.phone !== undefined) userUpdateData.phone = input.phone || null;
    if (input.password && input.password.trim().length > 0) {
      userUpdateData.password = await bcrypt.hash(input.password, 10);
    }
    if (allUserMemberships.length === 1) {
      userUpdateData.role = nextLegacyRole;
      if (input.isActive !== undefined) {
        userUpdateData.isActive = input.isActive;
      }
    }
  }
  if (!hasUnrelatedStore && !isProtectedPlatformAdmin && nextMemberActive && !existing.isActive) {
    userUpdateData.isActive = true;
  }

  const wasEffectivelyActive = membership.isActive && existing.isActive;
  const nextUserActive =
    userUpdateData.isActive !== undefined ? Boolean(userUpdateData.isActive) : existing.isActive;
  const willBeEffectivelyActive = nextMemberActive && nextUserActive;

  const roleChanged = targetRole.id !== membership.storeRoleId;
  const activeChanged =
    nextMemberActive !== membership.isActive || nextUserActive !== existing.isActive;
  const demotingOrDeactivatingOwner =
    membership.isOwner &&
    membership.isActive &&
    (!nextIsOwner || !nextMemberActive || !nextUserActive);

  const selfCredentialsChanged =
    id === operator.id &&
    ((email !== undefined && email !== existing.email) ||
      Boolean(input.password && input.password.trim().length > 0));

  if (
    roleChanged ||
    activeChanged ||
    (email !== undefined && email !== existing.email) ||
    Boolean(input.password && input.password.trim().length > 0)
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
          passwordChanged: Boolean(!hasUnrelatedStore && input.password && input.password.trim().length > 0),
        },
      },
      tx
    );

    return { updatedUser, updatedMember };
  });

  return {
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
  };
}

export async function deactivateStoreUser(id: string, operator: AuthUser) {
  if (id === operator.id) {
    throw new ApiError('You cannot deactivate your own account', 400);
  }

  const membership = await prisma.storeMember.findUnique({
    where: { storeId_userId: { storeId: operator.storeId, userId: id } },
    include: { user: true, storeRole: true },
  });
  if (!membership) {
    throw new ApiError('User not found in this store', 404);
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

  return {
    success: true,
    message: 'User deactivated successfully',
  };
}
