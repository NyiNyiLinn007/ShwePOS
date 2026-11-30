import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import { computeEffectivePlanCode, type PlanFeatureKey } from '@/lib/permissions';
import { getPlanConfig, getPlatformConfig } from '@/lib/planCache';
import {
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
      where: { userId, isOwner: true, isActive: true, store: { isActive: true } },
      include: {
        store: {
          select: {
            id: true,
            planCode: true,
            subscriptionStatus: true,
            trialEndsAt: true,
            currentPeriodStart: true,
            currentPeriodEnd: true,
            graceEndsAt: true,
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
  let maxAllowed = freeMaxStores;
  let qualifyingStore: (typeof ownedMemberships)[number]['store'] | null = null;
  let bestSortOrder = -1;
  let bestExpiryMs = -1;

  for (const membership of ownedMemberships) {
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(
      membership.store,
      now,
      platformConfig.gracePeriodDays
    );
    const effectiveLimit =
      effectivePlanCode === membership.store.planCode
        ? membership.store.plan.maxStores
        : freeMaxStores;

    if (isUnlimitedQuota(effectiveLimit)) {
      hasUnlimited = true;
    } else if (effectiveLimit > maxAllowed) {
      maxAllowed = effectiveLimit;
    }

    const supportsMultiBranch = isUnlimitedQuota(effectiveLimit) || effectiveLimit > 1;
    const isEligibleStatus =
      effectiveStatus === 'ACTIVE' ||
      effectiveStatus === 'TRIALING' ||
      effectiveStatus === 'PAST_DUE';

    if (supportsMultiBranch && isEligibleStatus && effectivePlanCode !== 'FREE') {
      const sortOrder = membership.store.plan.sortOrder;
      const expiryMs =
        effectiveStatus === 'TRIALING'
          ? (membership.store.trialEndsAt?.getTime() ?? 0)
          : effectiveStatus === 'PAST_DUE'
            ? (membership.store.graceEndsAt?.getTime() ??
              (membership.store.currentPeriodEnd
                ? membership.store.currentPeriodEnd.getTime() + safeGraceMs
                : 0))
            : (membership.store.currentPeriodEnd?.getTime() ?? Number.MAX_SAFE_INTEGER);

      if (
        !qualifyingStore ||
        sortOrder > bestSortOrder ||
        (sortOrder === bestSortOrder && expiryMs > bestExpiryMs)
      ) {
        qualifyingStore = {
          ...membership.store,
          subscriptionStatus: effectiveStatus,
        };
        bestSortOrder = sortOrder;
        bestExpiryMs = expiryMs;
      }
    }
  }

  return {
    ownedCount: ownedMemberships.length,
    hasUnlimited,
    maxAllowed,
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

  const [productCount, userCount, monthlySalesCount, ownedStoreCount] = await Promise.all([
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
      ? prisma.storeMember.count({
          where: { userId: ownerUserId, isOwner: true, isActive: true, store: { isActive: true } },
        })
      : Promise.resolve(1),
  ]);

  return {
    products: evaluateQuotaUsage(productCount, planQuotas.maxProducts),
    users: evaluateQuotaUsage(userCount, planQuotas.maxUsers),
    monthlySales: evaluateQuotaUsage(monthlySalesCount, planQuotas.maxMonthlySales),
    stores: evaluateQuotaUsage(ownedStoreCount, planQuotas.maxStores),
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
    now,
  } = params;

  if (
    targetPlanCode === 'FREE' ||
    !(isUnlimitedQuota(targetPlanMaxStores) || targetPlanMaxStores > 1)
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

  for (const sibId of siblingIds) {
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${sibId} FOR UPDATE`;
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
