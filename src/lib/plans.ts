import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import { computeEffectivePlanCode, type PlanFeatureKey } from '@/lib/permissions';
import { getPlanConfig, getPlatformConfig } from '@/lib/planCache';
import {
  computeActiveAddonSlots,
  evaluateQuotaUsage,
  getMyanmarCurrentMonthRange,
  getPlanFeatureDefinition,
  isUnlimitedQuota,
  type PlanQuotas,
  type QuotaUsageEvaluation,
} from '@/lib/planHelpers';

export * from '@/lib/planHelpers';
export * from '@/lib/planCache';

type DbClient = Prisma.TransactionClient | typeof prisma;

/**
 * Throws ApiError(403, 'PLAN_FEATURE_LOCKED') if the active store's effective plan
 * does not include the specified feature flag.
 */
export function assertPlanFeature(
  planFeatures: Record<PlanFeatureKey, boolean>,
  feature: PlanFeatureKey
): void {
  if (!planFeatures[feature]) {
    const def = getPlanFeatureDefinition(feature);
    throw new ApiError(
      `${def.labelEn} requires the ${def.recommendedPlan} plan. Please upgrade your subscription.`,
      403,
      'PLAN_FEATURE_LOCKED',
      {
        feature,
        featureLabelEn: def.labelEn,
        featureLabelMm: def.labelMm,
        recommendedPlan: def.recommendedPlan,
      }
    );
  }
}

export type EnforceableStoreQuota = 'products' | 'users' | 'monthlySales';

/**
 * Enforces active store creation quotas while preserving graceful downgrade
 * (existing records above limit remain viewable/editable; only creating/reactivating new ones is blocked).
 */
export async function assertStoreQuota(params: {
  storeId: string;
  planQuotas: PlanQuotas;
  quota: EnforceableStoreQuota;
  tx?: DbClient;
  lockStore?: boolean;
  additionalCount?: number;
}): Promise<QuotaUsageEvaluation> {
  const {
    storeId,
    planQuotas,
    quota,
    tx = prisma,
    lockStore = false,
    additionalCount = 1,
  } = params;
  const increment = Math.max(1, Math.floor(additionalCount));

  const maybeLockStore = async () => {
    if (lockStore && tx !== prisma) {
      await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
    }
  };

  if (quota === 'products') {
    const limit = planQuotas.maxProducts;
    if (isUnlimitedQuota(limit)) {
      return evaluateQuotaUsage(0, limit);
    }
    await maybeLockStore();
    const current = await tx.product.count({
      where: { storeId, isActive: true },
    });
    const evalResult = evaluateQuotaUsage(current, limit);
    if (current + increment > limit) {
      throw new ApiError(
        `Active product limit reached (${current}/${limit}). Upgrade your plan to add more products.`,
        403,
        'PLAN_LIMIT_REACHED',
        { quota: 'maxProducts', current, limit, requested: increment }
      );
    }
    return evalResult;
  }

  if (quota === 'users') {
    const limit = planQuotas.maxUsers;
    if (isUnlimitedQuota(limit)) {
      return evaluateQuotaUsage(0, limit);
    }
    await maybeLockStore();
    const current = await tx.storeMember.count({
      where: { storeId, isActive: true, user: { isActive: true } },
    });
    const evalResult = evaluateQuotaUsage(current, limit);
    if (current + increment > limit) {
      throw new ApiError(
        `Staff member limit reached (${current}/${limit}). Upgrade your plan to add more staff.`,
        403,
        'PLAN_LIMIT_REACHED',
        { quota: 'maxUsers', current, limit, requested: increment }
      );
    }
    return evalResult;
  }

  // monthlySales
  const limit = planQuotas.maxMonthlySales;
  if (isUnlimitedQuota(limit)) {
    return evaluateQuotaUsage(0, limit);
  }
  await maybeLockStore();
  const { start, end } = getMyanmarCurrentMonthRange();
  const current = await tx.sale.count({
    where: {
      storeId,
      status: { not: 'VOIDED' },
      createdAt: { gte: start, lte: end },
    },
  });
  const evalResult = evaluateQuotaUsage(current, limit);
  if (current + increment > limit) {
    throw new ApiError(
      `Monthly sales limit reached (${current}/${limit} bills this month). Upgrade your plan to continue selling.`,
      403,
      'PLAN_LIMIT_REACHED',
      { quota: 'maxMonthlySales', current, limit, requested: increment }
    );
  }
  return evalResult;
}

/**
 * Evaluates a user's multi-branch creation entitlement using effective (non-expired) plans
 * across all active stores they own, honoring dynamic maxStores & grace periods (M-8).
 */
export async function resolveUserStoreBranchEntitlement(
  userId: string,
  tx: DbClient = prisma
) {
  const [ownedMemberships, freePlan, platformConfig] = await Promise.all([
    tx.storeMember.findMany({
      // Count ALL owned stores (including suspended) so suspended branches cannot be bypassed by creating new ones (H-13)
      where: { userId, isOwner: true, isActive: true },
      include: {
        store: {
          select: {
            id: true,
            isActive: true,
            planCode: true,
            subscriptionStatus: true,
            trialEndsAt: true,
            currentPeriodStart: true,
            currentPeriodEnd: true,
            graceEndsAt: true,
            extraUserSlots: true,
            extraUserSlotsEndsAt: true,
            extraBranchSlots: true,
            extraBranchSlotsEndsAt: true,
            plan: { select: { maxStores: true, sortOrder: true } },
          },
        },
      },
    }),
    getPlanConfig('FREE'),
    getPlatformConfig(),
  ]);

  const freeMaxStores = freePlan?.maxStores ?? 1;
  const now = new Date();
  const safeGraceMs = Math.max(0, Math.floor(platformConfig.gracePeriodDays)) * 86_400_000;

  let hasUnlimited = false;
  let maxBaseAllowed = freeMaxStores;
  let totalExtraBranchSlots = 0;
  let qualifyingStore: (typeof ownedMemberships)[number]['store'] | null = null;
  let bestSortOrder = -1;
  let bestExpiryMs = -1;

  for (const membership of ownedMemberships) {
    if (!membership.store.isActive) continue;

    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(
      membership.store,
      now,
      platformConfig.gracePeriodDays
    );
    const baseLimit =
      effectivePlanCode === membership.store.planCode
        ? membership.store.plan.maxStores
        : freeMaxStores;

    const { activeExtraBranchSlots } = computeActiveAddonSlots({
      effectivePlanCode,
      extraUserSlots: membership.store.extraUserSlots,
      extraUserSlotsEndsAt: membership.store.extraUserSlotsEndsAt,
      extraBranchSlots: membership.store.extraBranchSlots,
      extraBranchSlotsEndsAt: membership.store.extraBranchSlotsEndsAt,
      gracePeriodDays: platformConfig.gracePeriodDays,
      now,
    });

    if (isUnlimitedQuota(baseLimit)) {
      hasUnlimited = true;
    } else if (baseLimit > maxBaseAllowed) {
      maxBaseAllowed = baseLimit;
    }

    totalExtraBranchSlots += activeExtraBranchSlots;

    const supportsMultiBranch =
      isUnlimitedQuota(baseLimit) || baseLimit > 1 || activeExtraBranchSlots > 0;
    const isEligibleStatus =
      effectiveStatus === 'ACTIVE' ||
      effectiveStatus === 'TRIALING' ||
      effectiveStatus === 'PAST_DUE';

    if (supportsMultiBranch && isEligibleStatus && effectivePlanCode !== 'FREE') {
      const sortOrder = membership.store.plan.sortOrder;
      const computedGraceEnd =
        membership.store.graceEndsAt ??
        (membership.store.currentPeriodEnd
          ? new Date(membership.store.currentPeriodEnd.getTime() + safeGraceMs)
          : null);
      const expiryMs =
        effectiveStatus === 'TRIALING'
          ? (membership.store.trialEndsAt?.getTime() ?? 0)
          : effectiveStatus === 'PAST_DUE'
            ? (computedGraceEnd?.getTime() ?? 0)
            : (membership.store.currentPeriodEnd?.getTime() ?? Number.MAX_SAFE_INTEGER);

      if (
        !qualifyingStore ||
        sortOrder > bestSortOrder ||
        (sortOrder === bestSortOrder && expiryMs > bestExpiryMs)
      ) {
        qualifyingStore = {
          ...membership.store,
          subscriptionStatus: effectiveStatus,
          graceEndsAt:
            effectiveStatus === 'PAST_DUE' ? computedGraceEnd : membership.store.graceEndsAt,
        };
        bestSortOrder = sortOrder;
        bestExpiryMs = expiryMs;
      }
    }
  }

  let ownedCount = ownedMemberships.length;
  // Prevent finite maxStores multiplication across co-owners of the same qualifyingStore (H-13)
  if (qualifyingStore && !hasUnlimited) {
    const coOwners = await tx.storeMember.findMany({
      where: { storeId: qualifyingStore.id, isOwner: true, isActive: true },
      select: { userId: true },
    });
    const groupOwnerIds = [...new Set([userId, ...coOwners.map((c) => c.userId)])].sort();
    if (groupOwnerIds.length > 1) {
      if (tx !== prisma) {
        for (const ownerId of groupOwnerIds) {
          if (ownerId === userId) continue;
          await tx.$executeRaw`SELECT 1 FROM "User" WHERE "id" = ${ownerId} FOR UPDATE`;
        }
      }
      const groupStores = await tx.storeMember.findMany({
        where: { userId: { in: groupOwnerIds }, isOwner: true, isActive: true },
        select: { storeId: true },
        distinct: ['storeId'],
      });
      ownedCount = Math.max(ownedCount, groupStores.length);
    }
  }

  const maxAllowed = hasUnlimited ? -1 : maxBaseAllowed + totalExtraBranchSlots;

  return {
    ownedCount,
    hasUnlimited,
    maxAllowed,
    totalExtraBranchSlots,
    qualifyingStore,
    activeBusinessStore: qualifyingStore,
  };
}

export interface StoreUsageSummary {
  products: QuotaUsageEvaluation;
  users: QuotaUsageEvaluation;
  monthlySales: QuotaUsageEvaluation;
  stores: QuotaUsageEvaluation;
}

export async function getStoreUsageSummary(params: {
  storeId: string;
  ownerUserId?: string;
  planQuotas: PlanQuotas;
}): Promise<StoreUsageSummary> {
  const { storeId, ownerUserId, planQuotas } = params;
  const { start, end } = getMyanmarCurrentMonthRange();

  const [productCount, userCount, monthlySalesCount, branchEntitlement] = await Promise.all([
    prisma.product.count({ where: { storeId, isActive: true } }),
    prisma.storeMember.count({
      where: { storeId, isActive: true, user: { isActive: true } },
    }),
    prisma.sale.count({
      where: {
        storeId,
        status: { not: 'VOIDED' },
        createdAt: { gte: start, lte: end },
      },
    }),
    ownerUserId
      ? resolveUserStoreBranchEntitlement(ownerUserId)
      : Promise.resolve(null),
  ]);

  const ownedStoreCount = branchEntitlement ? branchEntitlement.ownedCount : 1;
  const effectiveMaxStores = branchEntitlement
    ? branchEntitlement.hasUnlimited
      ? -1
      : Math.max(planQuotas.maxStores, branchEntitlement.maxAllowed)
    : planQuotas.maxStores;

  return {
    products: evaluateQuotaUsage(productCount, planQuotas.maxProducts),
    users: evaluateQuotaUsage(userCount, planQuotas.maxUsers),
    monthlySales: evaluateQuotaUsage(monthlySalesCount, planQuotas.maxMonthlySales),
    stores: evaluateQuotaUsage(ownedStoreCount, effectiveMaxStores),
  };
}

/**
 * Synchronizes active non-suspended sibling branches owned by the same active Store Owner
 * whenever a multi-branch plan (maxStores === -1 || maxStores > 1) is activated or extended,
 * preventing split-brain expiry across existing branches while preserving higher/longer plans (H-11).
 */
export async function syncMultiBranchSiblingStores(
  tx: Prisma.TransactionClient,
  params: {
    sourceStoreId: string;
    targetPlanCode: string;
    targetPlanMaxStores: number;
    targetPlanSortOrder: number;
    nextStatus: 'ACTIVE' | 'TRIALING';
    periodStart: Date | null;
    periodEnd: Date | null;
    trialEndsAt: Date | null;
    hasActiveExtraBranches?: boolean;
    now: Date;
  }
): Promise<number> {
  const {
    sourceStoreId,
    targetPlanCode,
    targetPlanMaxStores,
    targetPlanSortOrder,
    nextStatus,
    periodStart,
    periodEnd,
    trialEndsAt,
    hasActiveExtraBranches = false,
    now,
  } = params;

  if (
    targetPlanCode === 'FREE' ||
    !(isUnlimitedQuota(targetPlanMaxStores) || targetPlanMaxStores > 1 || hasActiveExtraBranches)
  ) {
    return 0;
  }

  const ownerMembers = await tx.storeMember.findMany({
    where: {
      storeId: sourceStoreId,
      isOwner: true,
      isActive: true,
      user: { isActive: true },
    },
    select: { userId: true },
  });
  if (ownerMembers.length === 0) return 0;

  const ownerIds = ownerMembers.map((m) => m.userId);
  const candidateLinks = await tx.storeMember.findMany({
    where: {
      userId: { in: ownerIds },
      isOwner: true,
      isActive: true,
      storeId: { not: sourceStoreId },
      store: { isActive: true, subscriptionStatus: { not: 'SUSPENDED' } },
    },
    select: { storeId: true },
  });
  const siblingIds = [...new Set(candidateLinks.map((l) => l.storeId))].sort();
  if (siblingIds.length === 0) return 0;

  // Lock source + sibling stores in deterministic sorted ID order to eliminate AB-BA deadlocks (M-1)
  const orderedIdsToLock = [...new Set([sourceStoreId, ...siblingIds])].sort();
  for (const lockId of orderedIdsToLock) {
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${lockId} FOR UPDATE`;
  }

  const siblings = await tx.store.findMany({
    where: {
      id: { in: siblingIds },
      isActive: true,
      subscriptionStatus: { not: 'SUSPENDED' },
    },
    select: {
      id: true,
      planCode: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      plan: { select: { sortOrder: true } },
    },
  });

  const targetExpiryMs =
    nextStatus === 'TRIALING'
      ? (trialEndsAt?.getTime() ?? 0)
      : periodEnd === null
        ? Number.MAX_SAFE_INTEGER
        : periodEnd.getTime();

  let synced = 0;
  for (const sib of siblings) {
    const isIndefinitePaid =
      sib.planCode !== 'FREE' &&
      sib.subscriptionStatus === 'ACTIVE' &&
      sib.currentPeriodEnd === null;
    const sibEndMs = isIndefinitePaid
      ? Number.MAX_SAFE_INTEGER
      : sib.subscriptionStatus === 'TRIALING'
        ? (sib.trialEndsAt?.getTime() ?? 0)
        : sib.subscriptionStatus === 'ACTIVE' || sib.subscriptionStatus === 'PAST_DUE'
          ? (sib.currentPeriodEnd?.getTime() ?? 0)
          : 0;
    const sibHasActiveEntitlement = sib.planCode !== 'FREE' && sibEndMs > now.getTime();

    if (sibHasActiveEntitlement) {
      if (sib.plan.sortOrder > targetPlanSortOrder) continue;
      if (sib.plan.sortOrder === targetPlanSortOrder && sibEndMs >= targetExpiryMs) continue;
      if (
        nextStatus === 'TRIALING' &&
        (sib.subscriptionStatus === 'ACTIVE' || sib.subscriptionStatus === 'PAST_DUE')
      ) {
        continue;
      }
    }

    await tx.store.update({
      where: { id: sib.id },
      data: {
        planCode: targetPlanCode,
        subscriptionStatus: nextStatus,
        trialEndsAt: nextStatus === 'TRIALING' ? trialEndsAt : null,
        currentPeriodStart: nextStatus === 'ACTIVE' ? periodStart : null,
        currentPeriodEnd: nextStatus === 'ACTIVE' ? periodEnd : null,
        graceEndsAt: null,
      },
    });
    synced += 1;
  }

  return synced;
}

/**
 * Downgrades inherited multi-branch sibling stores when a source store is downgraded
 * from a multi-branch plan to FREE, EXPIRED, or a single-store tier, unless the sibling
 * holds its own active multi-branch SubscriptionInvoice (H-12).
 */
export async function downgradeInheritedMultiBranchSiblings(
  tx: Prisma.TransactionClient,
  params: {
    sourceStoreId: string;
    fallbackStatus: 'ACTIVE' | 'EXPIRED';
    now: Date;
  }
): Promise<number> {
  const { sourceStoreId, fallbackStatus, now } = params;

  const ownerMembers = await tx.storeMember.findMany({
    where: {
      storeId: sourceStoreId,
      isOwner: true,
      isActive: true,
    },
    select: { userId: true },
  });
  if (ownerMembers.length === 0) return 0;

  const ownerIds = ownerMembers.map((m) => m.userId);
  const candidateLinks = await tx.storeMember.findMany({
    where: {
      userId: { in: ownerIds },
      isOwner: true,
      isActive: true,
      storeId: { not: sourceStoreId },
      store: { isActive: true, subscriptionStatus: { not: 'SUSPENDED' } },
    },
    select: { storeId: true },
  });
  const siblingIds = [...new Set(candidateLinks.map((l) => l.storeId))].sort();
  if (siblingIds.length === 0) return 0;

  const orderedIdsToLock = [...new Set([sourceStoreId, ...siblingIds])].sort();
  for (const lockId of orderedIdsToLock) {
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${lockId} FOR UPDATE`;
  }

  const siblings = await tx.store.findMany({
    where: {
      id: { in: siblingIds },
      isActive: true,
      planCode: { not: 'FREE' },
      subscriptionStatus: { not: 'SUSPENDED' },
    },
    select: {
      id: true,
      planCode: true,
      plan: { select: { maxStores: true } },
    },
  });

  let downgraded = 0;
  for (const sib of siblings) {
    const isMultiBranchTier =
      isUnlimitedQuota(sib.plan.maxStores) || sib.plan.maxStores > 1;
    if (!isMultiBranchTier) continue;

    // Preserve sibling if it paid for or redeemed its own active multi-branch subscription invoice
    const ownActiveInvoice = await tx.subscriptionInvoice.findFirst({
      where: {
        storeId: sib.id,
        planCode: sib.planCode,
        periodEnd: { gt: now },
      },
      select: { id: true },
    });
    if (ownActiveInvoice) continue;

    await tx.store.update({
      where: { id: sib.id },
      data: {
        planCode: 'FREE',
        subscriptionStatus: fallbackStatus,
        trialEndsAt: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        graceEndsAt: null,
      },
    });
    downgraded += 1;
  }

  return downgraded;
}
