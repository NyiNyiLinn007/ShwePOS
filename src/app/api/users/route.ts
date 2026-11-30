import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { ApiError, requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { assertStoreQuota } from '@/lib/plans';
import { createUserSchema } from '@/lib/validations';
import { deriveLegacyRole, isPermissionSubset, normalizeRolePermissions } from '@/lib/permissions';
import { logAudit } from '@/services/auditService';

function mapRoleKeyFromLegacy(legacyRole: string): 'OWNER' | 'MANAGER' | 'CASHIER' {
  if (legacyRole === 'ADMIN') return 'OWNER';
  if (legacyRole === 'MANAGER') return 'MANAGER';
  return 'CASHIER';
}

export async function GET() {
  try {
    const operator = await requirePermission('users', 'view');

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

    const users = members.map((m) => ({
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

    return NextResponse.json(users);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch users');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const operator = await requirePermission('users', 'edit');

    const body = await request.json();
    const parsed = createUserSchema.parse(body);
    const { name, password, role, storeRoleId, phone, isActive } = parsed;
    const email = parsed.email.toLowerCase().trim();

    // Resolve target StoreRole within operator's active store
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

    const legacyRole = deriveLegacyRole(
      targetRole.systemKey,
      assignsOwner,
      targetPerms
    );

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
        return NextResponse.json(
          { error: 'A staff member with this email already belongs to this store' },
          { status: 409 }
        );
      }

      // Cross-branch staff attachment requires active Store Owner authority on the current store
      // and active membership in another active store owned by the same operator (H-2).
      if (!operator.store.isOwner) {
        return NextResponse.json(
          { error: 'A user with this email already exists' },
          { status: 409 }
        );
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
        return NextResponse.json(
          { error: 'A user with this email already exists' },
          { status: 409 }
        );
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

      return NextResponse.json(
        {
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
        },
        { status: 201 }
      );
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

    return NextResponse.json(
      {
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
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to create user');
  }
}
