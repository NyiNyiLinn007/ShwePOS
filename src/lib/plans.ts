import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import { computeEffectivePlanCode, type PlanFeatureKey } from '@/lib/permissions';
import { getPlanConfig } from '@/lib/planCache';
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
}): Promise<QuotaUsageEvaluation> {
  const { storeId, planQuotas, quota, tx = prisma } = params;

  if (quota === 'products') {
    const limit = planQuotas.maxProducts;
    if (isUnlimitedQuota(limit)) {
      return evaluateQuotaUsage(0, limit);
    }
    const current = await tx.product.count({
      where: { storeId, isActive: true },
    });
    const evalResult = evaluateQuotaUsage(current, limit);
    if (evalResult.isAtOrOverLimit) {
      throw new ApiError(
        `Active product limit reached (${current}/${limit}). Upgrade your plan to add more products.`,
        403,
        'PLAN_LIMIT_REACHED',
        { quota: 'maxProducts', current, limit }
      );
    }
    return evalResult;
  }

  if (quota === 'users') {
    const limit = planQuotas.maxUsers;
    if (isUnlimitedQuota(limit)) {
      return evaluateQuotaUsage(0, limit);
    }
    const current = await tx.storeMember.count({
      where: { storeId, isActive: true, user: { isActive: true } },
    });
    const evalResult = evaluateQuotaUsage(current, limit);
    if (evalResult.isAtOrOverLimit) {
      throw new ApiError(
        `Staff member limit reached (${current}/${limit}). Upgrade your plan to add more staff.`,
        403,
        'PLAN_LIMIT_REACHED',
        { quota: 'maxUsers', current, limit }
      );
    }
    return evalResult;
  }

  // monthlySales
  const limit = planQuotas.maxMonthlySales;
  if (isUnlimitedQuota(limit)) {
    return evaluateQuotaUsage(0, limit);
  }
  const { start, end } = getMyanmarCurrentMonthRange();
  const current = await tx.sale.count({
    where: {
      storeId,
      status: { not: 'VOIDED' },
      createdAt: { gte: start, lte: end },
    },
  });
  const evalResult = evaluateQuotaUsage(current, limit);
  if (evalResult.isAtOrOverLimit) {
    throw new ApiError(
      `Monthly sales limit reached (${current}/${limit} bills this month). Upgrade your plan to continue selling.`,
      403,
      'PLAN_LIMIT_REACHED',
      { quota: 'maxMonthlySales', current, limit }
    );
  }
  return evalResult;
}

/**
 * Evaluates a user's multi-branch creation entitlement using effective (non-expired) plans
 * across all active stores they own.
 */
export async function resolveUserStoreBranchEntitlement(userId: string) {
  const ownedMemberships = await prisma.storeMember.findMany({
    where: { userId, isOwner: true, isActive: true, store: { isActive: true } },
    include: {
      store: {
        select: {
          id: true,
          planCode: true,
          subscriptionStatus: true,
          trialEndsAt: true,
          currentPeriodEnd: true,
          graceEndsAt: true,
          plan: { select: { maxStores: true } },
        },
      },
    },
  });

  const freePlan = await getPlanConfig('FREE');
  const freeMaxStores = freePlan?.maxStores ?? 1;

  let hasUnlimited = false;
  let maxAllowed = freeMaxStores;
  let activeBusinessStore: (typeof ownedMemberships)[number]['store'] | null = null;

  for (const membership of ownedMemberships) {
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(membership.store);
    const effectiveLimit =
      effectivePlanCode === membership.store.planCode
        ? membership.store.plan.maxStores
        : freeMaxStores;

    if (isUnlimitedQuota(effectiveLimit)) {
      hasUnlimited = true;
    } else if (effectiveLimit > maxAllowed) {
      maxAllowed = effectiveLimit;
    }

    if (
      effectivePlanCode === 'BUSINESS' &&
      (effectiveStatus === 'ACTIVE' || effectiveStatus === 'TRIALING')
    ) {
      activeBusinessStore = membership.store;
    }
  }

  return {
    ownedCount: ownedMemberships.length,
    hasUnlimited,
    maxAllowed,
    activeBusinessStore,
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
