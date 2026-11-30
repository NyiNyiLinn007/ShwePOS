import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requireAuth, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { createStoreRoleSchema } from '@/lib/validations';
import {
  hasModulePermission,
  isPermissionSubset,
  normalizeRolePermissions,
} from '@/lib/permissions';
import { logAudit } from '@/services/auditService';

export async function GET() {
  try {
    const user = await requireAuth();
    const canView =
      user.store.isOwner ||
      hasModulePermission(user.store.permissions, 'roles', 'view') ||
      hasModulePermission(user.store.permissions, 'users', 'view');
    if (!canView) {
      throw new ApiError('Insufficient permissions to view store roles', 403);
    }

    const roles = await prisma.storeRole.findMany({
      where: { storeId: user.storeId },
      include: {
        _count: { select: { members: true } },
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    const orderWeight = (systemKey: string | null) =>
      systemKey === 'OWNER' ? 0 : systemKey === 'MANAGER' ? 1 : systemKey === 'CASHIER' ? 2 : 3;

    const formatted = roles
      .sort((a, b) => orderWeight(a.systemKey) - orderWeight(b.systemKey) || a.name.localeCompare(b.name))
      .map((r) => ({
        id: r.id,
        storeId: r.storeId,
        name: r.name,
        description: r.description,
        systemKey: r.systemKey,
        permissions: normalizeRolePermissions(r.permissions),
        memberCount: r._count.members,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }));

    return NextResponse.json(formatted, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch store roles');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('roles', 'edit');
    assertPlanFeature(user.store.planFeatures, 'customRoles');

    const parsed = createStoreRoleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const name = parsed.data.name.trim();
    const dup = await prisma.storeRole.findFirst({
      where: { storeId: user.storeId, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (dup) {
      throw new ApiError(`A role named "${name}" already exists in this store`, 409);
    }

    const normalizedPermissions = normalizeRolePermissions(parsed.data.permissions);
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
        description: parsed.data.description?.trim() || null,
        systemKey: null,
        permissions: normalizedPermissions as unknown as object,
      },
      include: {
        _count: { select: { members: true } },
      },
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

    return NextResponse.json(
      {
        id: created.id,
        storeId: created.storeId,
        name: created.name,
        description: created.description,
        systemKey: created.systemKey,
        permissions: normalizeRolePermissions(created.permissions),
        memberCount: created._count.members,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to create store role');
  }
}
