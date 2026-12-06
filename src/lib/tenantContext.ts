import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { UserRole } from '@/lib/constants';
import {
  ALL_TRUE_PLAN_FEATURES,
  EMPTY_PERMISSIONS,
  FREE_PLAN_FEATURES,
  OWNER_PERMISSIONS,
  buildDefaultStoreRolesSeed,
  computeEffectivePlanCode,
  deriveLegacyRole,
  normalizePlanFeatures,
  normalizeRolePermissions,
  type PlanFeatureFlags,
  type RolePermissions,
} from '@/lib/permissions';
import { getPlanConfig, getPlatformConfig } from '@/lib/planCache';
import {
  computeEffectiveStoreQuotas,
  type StoreAddonSlots,
} from '@/lib/planHelpers';

export { computeEffectivePlanCode };

export const ACTIVE_STORE_COOKIE = 'shwepos_active_store';

export interface StoreSummary {
  id: string;
  name: string;
  slug: string;
  planCode: string;
  effectivePlanCode: string;
  subscriptionStatus: string;
  roleName: string;
  systemKey: string | null;
  isOwner: boolean;
}

export interface ActiveStoreContext {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  planCode: string;
  effectivePlanCode: string;
  subscriptionStatus: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  graceEndsAt: string | null;
  onboardingCompleted: boolean;
  hasDemoData: boolean;
  isOwner: boolean;
  storeRoleId: string;
  roleName: string;
  roleSystemKey: string | null;
  permissions: RolePermissions;
  planFeatures: PlanFeatureFlags;
  planQuotas: {
    maxProducts: number;
    maxUsers: number;
    maxMonthlySales: number;
    maxStores: number;
    reportHistoryDays: number;
  };
  addonSlots: StoreAddonSlots;
}

export interface ResolvedAuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isPlatformAdmin: boolean;
  sessionVersion: number;
  storeId: string;
  store: ActiveStoreContext;
  stores: StoreSummary[];
}

export type ResolveAuthResult =
  | { status: 'ok'; user: ResolvedAuthUser }
  | { status: 'expired'; reason: string }
  | { status: 'no_store'; reason: string }
  | { status: 'suspended'; reason: string };

/**
 * Single authoritative DB resolver for user session, active store membership,
 * StoreRole permissions, and PlanConfig entitlements.
 */
export async function resolveAuthUserFromDb(params: {
  userId: string;
  tokenVersion: number;
  jwtActiveStoreId?: string | null;
}): Promise<ResolveAuthResult> {
  const { userId, tokenVersion, jwtActiveStoreId } = params;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      isPlatformAdmin: true,
      defaultStoreId: true,
      sessionVersion: true,
      storeMemberships: {
        where: { isActive: true },
        orderBy: [{ isOwner: 'desc' }, { joinedAt: 'asc' }],
        select: {
          id: true,
          storeId: true,
          storeRoleId: true,
          isOwner: true,
          storeRole: {
            select: {
              id: true,
              name: true,
              systemKey: true,
              permissions: true,
            },
          },
          store: {
            select: {
              id: true,
              name: true,
              slug: true,
              businessType: true,
              planCode: true,
              subscriptionStatus: true,
              trialEndsAt: true,
              currentPeriodEnd: true,
              graceEndsAt: true,
              extraProductSlots: true,
              extraProductSlotsEndsAt: true,
              extraUserSlots: true,
              extraUserSlotsEndsAt: true,
              extraBranchSlots: true,
              extraBranchSlotsEndsAt: true,
              onboardingCompleted: true,
              hasDemoData: true,
              isActive: true,
              suspendedReason: true,
              plan: {
                select: {
                  code: true,
                  maxProducts: true,
                  maxUsers: true,
                  maxMonthlySales: true,
                  maxStores: true,
                  reportHistoryDays: true,
                  features: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!user || !user.isActive) {
    return { status: 'expired', reason: 'Authentication required' };
  }

  if (tokenVersion !== user.sessionVersion) {
    return {
      status: 'expired',
      reason: 'Session expired — logged in from another device',
    };
  }

  let cookieStoreId: string | undefined;
  try {
    const cookieStore = await cookies();
    cookieStoreId = cookieStore.get(ACTIVE_STORE_COOKIE)?.value;
  } catch {
    // Non-request context (e.g. unit test or static evaluation)
  }

  const activeMemberships = user.storeMemberships.filter((m) => m.store.isActive);
  if (activeMemberships.length === 0) {
    // Allow Platform Super Admin to stay authenticated for /admin even if their own store is suspended/absent,
    // without granting operational store access to any suspended or missing store (H-5).
    if (user.isPlatformAdmin) {
      return {
        status: 'ok',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: 'ADMIN',
          sessionVersion: user.sessionVersion,
          isPlatformAdmin: true,
          storeId: '',
          store: {
            id: '',
            name: 'Platform Admin',
            slug: 'platform-admin',
            businessType: 'RETAIL',
            planCode: 'FREE',
            effectivePlanCode: 'FREE',
            subscriptionStatus: 'ACTIVE',
            trialEndsAt: null,
            currentPeriodEnd: null,
            graceEndsAt: null,
            onboardingCompleted: true,
            hasDemoData: false,
            planFeatures: { ...FREE_PLAN_FEATURES },
            planQuotas: {
              maxProducts: 0,
              maxUsers: 0,
              maxMonthlySales: 0,
              maxStores: 0,
              reportHistoryDays: 0,
            },
            addonSlots: {
              extraProductSlots: 0,
              extraProductSlotsEndsAt: null,
              extraUserSlots: 0,
              extraUserSlotsEndsAt: null,
              extraBranchSlots: 0,
              extraBranchSlotsEndsAt: null,
              activeExtraProductSlots: 0,
              activeExtraUserSlots: 0,
              activeExtraBranchSlots: 0,
            },
            storeRoleId: '',
            roleName: 'Platform Admin',
            roleSystemKey: null,
            isOwner: false,
            permissions: normalizeRolePermissions(EMPTY_PERMISSIONS),
          },
          stores: [],
        },
      };
    }
    const hasSuspended = user.storeMemberships.some((m) => !m.store.isActive);
    if (hasSuspended) {
      return {
        status: 'suspended',
        reason: 'Your store has been suspended. Please contact support.',
      };
    }
    return {
      status: 'no_store',
      reason: 'No active store membership found for this account.',
    };
  }

  const preferredIds = [cookieStoreId, user.defaultStoreId, jwtActiveStoreId].filter(
    (id): id is string => Boolean(id)
  );

  let selected = activeMemberships[0];
  for (const preferredId of preferredIds) {
    const match = activeMemberships.find((m) => m.storeId === preferredId);
    if (match) {
      selected = match;
      break;
    }
  }

  const now = new Date();
  const platformConfig = await getPlatformConfig();
  const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(
    selected.store,
    now,
    platformConfig.gracePeriodDays
  );
  const resolvedGraceEndsAt =
    selected.store.graceEndsAt ??
    (effectiveStatus === 'PAST_DUE' &&
    selected.store.currentPeriodEnd &&
    platformConfig.gracePeriodDays > 0
      ? new Date(
          selected.store.currentPeriodEnd.getTime() +
            platformConfig.gracePeriodDays * 24 * 60 * 60 * 1000
        )
      : null);

  let planFeatures: PlanFeatureFlags;
  let planQuotas = {
    maxProducts: selected.store.plan.maxProducts,
    maxUsers: selected.store.plan.maxUsers,
    maxMonthlySales: selected.store.plan.maxMonthlySales,
    maxStores: selected.store.plan.maxStores,
    reportHistoryDays: selected.store.plan.reportHistoryDays,
  };

  if (effectivePlanCode !== selected.store.planCode) {
    // Load cached fallback FREE PlanConfig dynamically if trial/paid expired
    const freePlan = await getPlanConfig(effectivePlanCode);
    if (freePlan) {
      planFeatures = freePlan.features;
      planQuotas = {
        maxProducts: freePlan.maxProducts,
        maxUsers: freePlan.maxUsers,
        maxMonthlySales: freePlan.maxMonthlySales,
        maxStores: freePlan.maxStores,
        reportHistoryDays: freePlan.reportHistoryDays,
      };
    } else {
      planFeatures = { ...FREE_PLAN_FEATURES };
      planQuotas = {
        maxProducts: 100,
        maxUsers: 1,
        maxMonthlySales: 300,
        maxStores: 1,
        reportHistoryDays: 30,
      };
    }
  } else {
    planFeatures = normalizePlanFeatures(
      selected.store.plan.features ?? ALL_TRUE_PLAN_FEATURES
    );
  }

  const {
    quotas: effectivePlanQuotas,
    activeExtraProductSlots,
    activeExtraUserSlots,
    activeExtraBranchSlots,
  } = computeEffectiveStoreQuotas({
    baseQuotas: planQuotas,
    effectivePlanCode,
    extraProductSlots: selected.store.extraProductSlots,
    extraProductSlotsEndsAt: selected.store.extraProductSlotsEndsAt,
    extraUserSlots: selected.store.extraUserSlots,
    extraUserSlotsEndsAt: selected.store.extraUserSlotsEndsAt,
    extraBranchSlots: selected.store.extraBranchSlots,
    extraBranchSlotsEndsAt: selected.store.extraBranchSlotsEndsAt,
    gracePeriodDays: platformConfig.gracePeriodDays,
    now,
  });

  const permissions: RolePermissions =
    selected.isOwner || selected.storeRole.systemKey === 'OWNER'
      ? normalizeRolePermissions(OWNER_PERMISSIONS)
      : normalizeRolePermissions(selected.storeRole.permissions);

  const derivedRole = deriveLegacyRole(
    selected.storeRole.systemKey,
    selected.isOwner,
    permissions
  );

  const stores: StoreSummary[] = activeMemberships.map((m) => {
    const sub = computeEffectivePlanCode(m.store, now, platformConfig.gracePeriodDays);
    return {
      id: m.store.id,
      name: m.store.name,
      slug: m.store.slug,
      planCode: m.store.planCode,
      effectivePlanCode: sub.effectivePlanCode,
      subscriptionStatus: sub.effectiveStatus,
      roleName: m.storeRole.name,
      systemKey: m.storeRole.systemKey,
      isOwner: m.isOwner,
    };
  });

  return {
    status: 'ok',
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: derivedRole,
      isPlatformAdmin: user.isPlatformAdmin,
      sessionVersion: user.sessionVersion,
      storeId: selected.store.id,
      store: {
        id: selected.store.id,
        name: selected.store.name,
        slug: selected.store.slug,
        businessType: selected.store.businessType,
        planCode: selected.store.planCode,
        effectivePlanCode,
        subscriptionStatus: effectiveStatus,
        trialEndsAt: selected.store.trialEndsAt?.toISOString() ?? null,
        currentPeriodEnd: selected.store.currentPeriodEnd?.toISOString() ?? null,
        graceEndsAt: resolvedGraceEndsAt?.toISOString() ?? null,
        onboardingCompleted: selected.store.onboardingCompleted,
        hasDemoData: selected.store.hasDemoData,
        isOwner: selected.isOwner,
        storeRoleId: selected.storeRole.id,
        roleName: selected.storeRole.name,
        roleSystemKey: selected.storeRole.systemKey,
        permissions,
        planFeatures,
        planQuotas: effectivePlanQuotas,
        addonSlots: {
          extraProductSlots: selected.store.extraProductSlots,
          extraProductSlotsEndsAt: selected.store.extraProductSlotsEndsAt?.toISOString() ?? null,
          extraUserSlots: selected.store.extraUserSlots,
          extraUserSlotsEndsAt: selected.store.extraUserSlotsEndsAt?.toISOString() ?? null,
          extraBranchSlots: selected.store.extraBranchSlots,
          extraBranchSlotsEndsAt: selected.store.extraBranchSlotsEndsAt?.toISOString() ?? null,
          activeExtraProductSlots,
          activeExtraUserSlots,
          activeExtraBranchSlots,
        },
      },
      stores,
    },
  };
}

export function slugifyStoreName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'shop'}-${suffix}`;
}

/**
 * Creates a brand-new Store with its Settings row, default 3 StoreRoles
 * (Owner/Manager/Cashier), and assigns the creator as Owner StoreMember.
 */
export async function createStoreWithOwner(params: {
  ownerUserId: string;
  name: string;
  businessType?: string;
  phone?: string | null;
  address?: string | null;
  planCode?: string;
  subscriptionStatus?: string;
  trialEndsAt?: Date | null;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  graceEndsAt?: Date | null;
  onboardingCompleted?: boolean;
  tx?: Prisma.TransactionClient;
}) {
  const run = async (tx: Prisma.TransactionClient) => {
    let store: Awaited<ReturnType<typeof tx.store.create>> | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = slugifyStoreName(params.name);
      const existingSlug = await tx.store.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (existingSlug && attempt < 4) {
        continue;
      }
      try {
        store = await tx.store.create({
          data: {
            name: params.name.trim(),
            slug,
            businessType: params.businessType ?? 'RETAIL',
            phone: params.phone ?? null,
            address: params.address ?? null,
            planCode: params.planCode ?? 'FREE',
            subscriptionStatus: params.subscriptionStatus ?? 'ACTIVE',
            trialEndsAt: params.trialEndsAt ?? null,
            currentPeriodStart: params.currentPeriodStart ?? null,
            currentPeriodEnd: params.currentPeriodEnd ?? null,
            graceEndsAt: params.graceEndsAt ?? null,
            onboardingCompleted: params.onboardingCompleted ?? false,
          },
        });
        break;
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: string }).code : undefined;
        if (code === 'P2002' && attempt < 4 && !params.tx) {
          continue;
        }
        throw err;
      }
    }
    if (!store) {
      throw new Error('Failed to allocate unique store slug');
    }

    await tx.settings.create({
      data: {
        storeId: store.id,
        businessName: store.name,
        businessNameMm: store.name,
        phone: store.phone,
        address: store.address,
      },
    });

    const roleSeeds = buildDefaultStoreRolesSeed(store.id);
    const createdRoles = [];
    for (const seed of roleSeeds) {
      const role = await tx.storeRole.create({
        data: {
          storeId: seed.storeId,
          name: seed.name,
          description: seed.description,
          systemKey: seed.systemKey,
          permissions: seed.permissions as unknown as object,
        },
      });
      createdRoles.push(role);
    }

    const ownerRole = createdRoles.find((r) => r.systemKey === 'OWNER')!;

    await tx.storeMember.create({
      data: {
        storeId: store.id,
        userId: params.ownerUserId,
        storeRoleId: ownerRole.id,
        isOwner: true,
        isActive: true,
      },
    });

    await tx.user.update({
      where: { id: params.ownerUserId },
      data: { defaultStoreId: store.id },
    });

    return { store, ownerRole };
  };

  if (params.tx) {
    return run(params.tx);
  }
  return prisma.$transaction((tx) => run(tx));
}
