import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requireAuth, validateCsrf } from '@/lib/apiAuth';
import { createStoreSchema } from '@/lib/validations';
import { ACTIVE_STORE_COOKIE, createStoreWithOwner } from '@/lib/tenantContext';
import { getStoreUsageSummary, resolveUserStoreBranchEntitlement } from '@/lib/plans';
import { logAudit } from '@/services/auditService';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const includeUsage = request.nextUrl.searchParams.get('includeUsage') === 'true';
    const usage = includeUsage
      ? await getStoreUsageSummary({
          storeId: user.storeId,
          ownerUserId: user.store.isOwner ? user.id : undefined,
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
    const user = await requireAuth();
    const parsed = createStoreSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Check maxStores quota using effective (non-expired) plans across all stores owned by this user
    const { ownedCount, hasUnlimited, maxAllowed, activeBusinessStore } =
      await resolveUserStoreBranchEntitlement(user.id);

    if (!user.isPlatformAdmin && !hasUnlimited && ownedCount >= maxAllowed) {
      throw new ApiError(
        `Your current plan allows up to ${maxAllowed} store(s). Upgrade to Business plan to create additional branches.`,
        403,
        'PLAN_LIMIT_REACHED',
        { quota: 'maxStores', current: ownedCount, limit: maxAllowed }
      );
    }

    const { store } = await createStoreWithOwner({
      ownerUserId: user.id,
      name: parsed.data.name,
      businessType: parsed.data.businessType,
      phone: parsed.data.phone ?? null,
      address: parsed.data.address ?? null,
      planCode: activeBusinessStore ? 'BUSINESS' : 'FREE',
      subscriptionStatus: activeBusinessStore?.subscriptionStatus ?? 'ACTIVE',
      currentPeriodEnd: activeBusinessStore?.currentPeriodEnd ?? null,
      trialEndsAt: activeBusinessStore?.trialEndsAt ?? null,
      onboardingCompleted: true,
    });

    await logAudit({
      storeId: store.id,
      userId: user.id,
      action: 'STORE_CREATED',
      entityType: 'STORE',
      entityId: store.id,
      summary: `Created new store branch "${store.name}"`,
      metadata: { storeId: store.id, slug: store.slug, planCode: store.planCode },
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
