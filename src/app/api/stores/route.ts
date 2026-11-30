import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requireAuth, validateCsrf } from '@/lib/apiAuth';
import { createStoreSchema } from '@/lib/validations';
import { ACTIVE_STORE_COOKIE, createStoreWithOwner } from '@/lib/tenantContext';
import { hasModulePermission } from '@/lib/permissions';
import { getStoreUsageSummary, resolveUserStoreBranchEntitlement } from '@/lib/plans';
import { logAudit } from '@/services/auditService';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth({ allowEmptyStore: true });
    const canViewUsage =
      user.isPlatformAdmin ||
      user.store.isOwner ||
      hasModulePermission(user.store.permissions, 'settings', 'view', user.store.isOwner);
    const includeUsage =
      request.nextUrl.searchParams.get('includeUsage') === 'true' &&
      Boolean(user.storeId) &&
      canViewUsage;
    let ownerUserId: string | undefined = user.store.isOwner ? user.id : undefined;
    if (includeUsage && !ownerUserId) {
      const storeOwner = await prisma.storeMember.findFirst({
        where: { storeId: user.storeId, isOwner: true, isActive: true },
        select: { userId: true },
      });
      ownerUserId = storeOwner?.userId;
    }
    const usage = includeUsage
      ? await getStoreUsageSummary({
          storeId: user.storeId,
          ownerUserId,
          planQuotas: user.store.planQuotas,
        })
      : undefined;

    return NextResponse.json(
      {
        activeStoreId: user.storeId,
        activeStore: user.store,
        stores: user.stores,
        ...(usage ? { usage } : {}),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to fetch stores');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth({ allowEmptyStore: true });

    // Only store owners (or Platform Admins) can create new store branches (M-8)
    if (!user.store.isOwner && !user.isPlatformAdmin) {
      throw new ApiError('Only store owners can create additional store branches', 403);
    }

    const parsed = createStoreSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Lock the User row inside a single transaction to serialize concurrent branch creations (H-14)
    const { store } = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;

      const { ownedCount, hasUnlimited, maxAllowed, qualifyingStore } =
        await resolveUserStoreBranchEntitlement(user.id, tx);

      if (!user.isPlatformAdmin && !hasUnlimited && ownedCount >= maxAllowed) {
        throw new ApiError(
          `Your current plan allows up to ${maxAllowed} store(s). Upgrade to a multi-branch plan to create additional branches.`,
          403,
          'PLAN_LIMIT_REACHED',
          { quota: 'maxStores', current: ownedCount, limit: maxAllowed }
        );
      }

      const created = await createStoreWithOwner({
        ownerUserId: user.id,
        name: parsed.data.name,
        businessType: parsed.data.businessType,
        phone: parsed.data.phone ?? null,
        address: parsed.data.address ?? null,
        planCode: qualifyingStore ? qualifyingStore.planCode : 'FREE',
        subscriptionStatus: qualifyingStore?.subscriptionStatus ?? 'ACTIVE',
        currentPeriodStart: qualifyingStore?.currentPeriodStart ?? null,
        currentPeriodEnd: qualifyingStore?.currentPeriodEnd ?? null,
        trialEndsAt: qualifyingStore?.trialEndsAt ?? null,
        graceEndsAt: qualifyingStore?.graceEndsAt ?? null,
        onboardingCompleted: true,
        tx,
      });

      await logAudit(
        {
          storeId: created.store.id,
          userId: user.id,
          action: 'STORE_CREATED',
          entityType: 'STORE',
          entityId: created.store.id,
          summary: `Created new store branch "${created.store.name}"`,
          metadata: {
            storeId: created.store.id,
            slug: created.store.slug,
            planCode: created.store.planCode,
          },
        },
        tx
      );

      return created;
    });

    const response = NextResponse.json(
      {
        id: store.id,
        name: store.name,
        slug: store.slug,
        planCode: store.planCode,
        subscriptionStatus: store.subscriptionStatus,
      },
      { status: 201 }
    );

    response.cookies.set(ACTIVE_STORE_COOKIE, store.id, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error) {
    return handleApiError(error, 'Failed to create store');
  }
}
