import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { hasModulePermission } from '@/lib/permissions';
import {
  assertPlanFeature,
  evaluateLifecycleTransition,
  getPlatformConfig,
  getStoreUsageSummary,
  resolveUserStoreBranchEntitlement,
} from '@/lib/plans';
import { serializePrismaData } from '@/lib/number';
import { pruneExpiredRateLimits } from '@/lib/rateLimit';
import { createStoreWithOwner } from '@/lib/tenantContext';
import type { UpdateSettingsInput } from '@/lib/validations';
import { logAudit } from '@/services/auditService';

export async function getUserStoresOverview(user: AuthUser, wantUsage: boolean) {
  const canViewUsage =
    user.isPlatformAdmin ||
    user.store.isOwner ||
    hasModulePermission(user.store.permissions, 'settings', 'view', user.store.isOwner);
  const includeUsage = wantUsage && Boolean(user.storeId) && canViewUsage;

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

  return {
    activeStoreId: user.storeId,
    activeStore: user.store,
    stores: user.stores,
    ...(usage ? { usage } : {}),
  };
}

export async function createStoreBranch(
  input: { name: string; businessType: string; phone?: string | null; address?: string | null },
  user: AuthUser
) {
  if (!user.store.isOwner && !user.isPlatformAdmin) {
    throw new ApiError('Only store owners can create additional store branches', 403);
  }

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
      name: input.name,
      businessType: input.businessType,
      phone: input.phone ?? null,
      address: input.address ?? null,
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

  return {
    id: store.id,
    name: store.name,
    slug: store.slug,
    planCode: store.planCode,
    subscriptionStatus: store.subscriptionStatus,
  };
}

export async function getStoreSettings(user: AuthUser) {
  const existing = await prisma.settings.findUnique({
    where: { storeId: user.storeId },
  });

  const settings =
    existing ??
    (await prisma.settings.upsert({
      where: { storeId: user.storeId },
      update: {},
      create: {
        storeId: user.storeId,
        businessName: user.store.name || 'ShwePOS',
        businessNameMm: user.store.name || 'ရွှေPOS',
        taxRate: 0,
        currencySymbol: 'K',
      },
    }));

  return serializePrismaData(settings);
}

export async function updateStoreSettings(parsed: UpdateSettingsInput, user: AuthUser) {
  const {
    businessName,
    businessNameMm,
    address,
    phone,
    email,
    taxRate,
    currencySymbol,
    logo,
    receiptFooter,
    loyaltyEnabled,
    loyaltyEarnRate,
    loyaltyRedeemRate,
    mobileBankingQrUrl,
    mobileBankingName,
  } = parsed;

  if (
    loyaltyEnabled !== undefined ||
    loyaltyEarnRate !== undefined ||
    loyaltyRedeemRate !== undefined
  ) {
    assertPlanFeature(user.store.planFeatures, 'loyaltyPoints');
  }

  const settings = await prisma.$transaction(async (tx) => {
    const saved = await tx.settings.upsert({
      where: { storeId: user.storeId },
      update: {
        ...(businessName !== undefined && { businessName }),
        ...(businessNameMm !== undefined && { businessNameMm: businessNameMm || null }),
        ...(address !== undefined && { address: address || null }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(email !== undefined && { email: email || null }),
        ...(taxRate !== undefined && { taxRate: Number(taxRate) }),
        ...(currencySymbol !== undefined && { currencySymbol }),
        ...(logo !== undefined && { logo: logo || null }),
        ...(receiptFooter !== undefined && { receiptFooter: receiptFooter || null }),
        ...(loyaltyEnabled !== undefined && { loyaltyEnabled }),
        ...(loyaltyEarnRate !== undefined && { loyaltyEarnRate }),
        ...(loyaltyRedeemRate !== undefined && { loyaltyRedeemRate }),
        ...(mobileBankingQrUrl !== undefined && { mobileBankingQrUrl: mobileBankingQrUrl || null }),
        ...(mobileBankingName !== undefined && { mobileBankingName: mobileBankingName || null }),
      },
      create: {
        storeId: user.storeId,
        businessName: businessName || user.store.name || 'ShwePOS',
        businessNameMm: businessNameMm || 'ရွှေPOS',
        address: address || null,
        phone: phone || null,
        email: email || null,
        taxRate: taxRate !== undefined ? Number(taxRate) : 0,
        currencySymbol: currencySymbol || 'K',
        logo: logo || null,
        receiptFooter: receiptFooter || null,
        loyaltyEnabled: loyaltyEnabled ?? true,
        loyaltyEarnRate: loyaltyEarnRate ?? 1000,
        loyaltyRedeemRate: loyaltyRedeemRate ?? 10,
        mobileBankingQrUrl: mobileBankingQrUrl || null,
        mobileBankingName: mobileBankingName || 'KBZPay / WavePay',
      },
    });

    const storeSyncData: { name?: string; phone?: string | null; address?: string | null } = {};
    if (businessName !== undefined && businessName.trim()) {
      storeSyncData.name = businessName.trim();
    }
    if (phone !== undefined) storeSyncData.phone = phone || null;
    if (address !== undefined) storeSyncData.address = address || null;
    if (Object.keys(storeSyncData).length > 0) {
      await tx.store.update({
        where: { id: user.storeId },
        data: storeSyncData,
      });
    }

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'SETTINGS_UPDATED',
        entityType: 'SETTINGS',
        entityId: saved.id,
        summary: `Updated store settings (${Object.keys(parsed).join(', ')})`,
        metadata: { updatedFields: Object.keys(parsed) },
      },
      tx
    );

    return saved;
  });

  return serializePrismaData(settings);
}

export async function runSubscriptionLifecycleCron(now = new Date()) {
  const platform = await getPlatformConfig();

  const candidateStores = await prisma.store.findMany({
    where: {
      isActive: true,
      planCode: { not: 'FREE' },
      subscriptionStatus: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] },
    },
    select: {
      id: true,
      name: true,
      planCode: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      graceEndsAt: true,
      isActive: true,
    },
  });

  let trialsExpired = 0;
  let enteredGrace = 0;
  let downgradedToFree = 0;
  let skippedConcurrent = 0;
  let failedStores = 0;

  for (const store of candidateStores) {
    try {
      const transition = evaluateLifecycleTransition(store, platform.gracePeriodDays, now);
      if (!transition.changed) continue;

      const updated = await prisma.store.updateMany({
        where: {
          id: store.id,
          planCode: store.planCode,
          subscriptionStatus: store.subscriptionStatus,
          trialEndsAt: store.trialEndsAt,
          currentPeriodEnd: store.currentPeriodEnd,
          graceEndsAt: store.graceEndsAt,
        },
        data: {
          planCode: transition.nextPlanCode,
          subscriptionStatus: transition.nextStatus,
          graceEndsAt: transition.nextGraceEndsAt,
        },
      });

      if (updated.count === 0) {
        skippedConcurrent += 1;
        continue;
      }

      if (transition.reason === 'TRIAL_EXPIRED') trialsExpired += 1;
      else if (transition.reason === 'ENTERED_GRACE') enteredGrace += 1;
      else if (transition.reason === 'GRACE_EXPIRED') downgradedToFree += 1;
    } catch (storeErr) {
      failedStores += 1;
      console.error(`[cron/subscriptions] Failed processing store ${store.id}:`, storeErr);
    }
  }

  const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [prunedTokens, prunedRateLimits] = await Promise.all([
    prisma.verificationToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: cutoff24h } }, { consumedAt: { lt: cutoff24h } }],
      },
    }),
    pruneExpiredRateLimits(now),
  ]);

  return {
    ok: true,
    ranAt: now.toISOString(),
    checkedStores: candidateStores.length,
    trialsExpired,
    enteredGrace,
    downgradedToFree,
    skippedConcurrent,
    failedStores,
    prunedVerificationTokens: prunedTokens.count,
    prunedRateLimits: prunedRateLimits.count,
  };
}
