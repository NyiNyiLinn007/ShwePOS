import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import { toNumber } from '@/lib/number';
import { computeEffectivePlanCode, normalizePlanFeatures } from '@/lib/permissions';
import {
  computeNextSubscriptionPeriod,
  downgradeInheritedMultiBranchSiblings,
  getAllPlanConfigs,
  getMyanmarCurrentMonthRange,
  getPlatformConfig,
  invalidatePlanCache,
  invalidatePlatformConfigCache,
  isUnlimitedQuota,
  syncMultiBranchSiblingStores,
} from '@/lib/plans';
import { getMyanmarDateCompact } from '@/lib/utils';
import type {
  AdminUpdateStoreInput,
  UpdatePlanConfigInput,
  UpdatePlatformConfigInput,
} from '@/lib/validations';

type DbClient = Prisma.TransactionClient | typeof prisma;

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'P2002'
  );
}

async function createAdminGrantInvoiceWithRetry(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.SubscriptionInvoiceUncheckedCreateInput, 'invoiceNumber'>,
  now: Date
) {
  const dateCompact = getMyanmarDateCompact(now);
  for (let attempt = 0; attempt < 5; attempt++) {
    const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
    const invoiceNumber = `SUB-${dateCompact}-${rand}`;
    try {
      return await tx.subscriptionInvoice.create({
        data: { ...data, invoiceNumber },
      });
    } catch (err) {
      if (isUniqueConstraintError(err) && attempt < 4) {
        continue;
      }
      throw err;
    }
  }
  throw new ApiError('Failed to allocate a unique grant invoice number', 500);
}

export async function logPlatformAudit(
  params: {
    actorUserId: string;
    action: string;
    summary: string;
    targetStoreId?: string | null;
    metadata?: Record<string, unknown>;
  },
  tx: DbClient = prisma
): Promise<void> {
  await tx.platformAuditLog.create({
    data: {
      actorUserId: params.actorUserId,
      action: params.action,
      summary: params.summary,
      targetStoreId: params.targetStoreId ?? null,
      metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}

export async function getPlatformOverview() {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const { start: monthStart, end: monthEnd } = getMyanmarCurrentMonthRange(now);

  const [stores, plans, platformConfig, totalUsers, pendingSlips, newFeedbacks, monthlyInvoices] = await Promise.all([
    prisma.store.findMany({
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
        isActive: true,
        createdAt: true,
        members: {
          where: { isOwner: true, isActive: true },
          orderBy: { id: 'desc' },
          take: 1,
          select: {
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    getAllPlanConfigs({ includeInactive: true, bypassCache: true }),
    getPlatformConfig({ bypassCache: true }),
    prisma.user.count(),
    prisma.subscriptionRequest.count({ where: { status: 'PENDING' } }),
    prisma.storeFeedback.count({ where: { status: 'NEW' } }),
    prisma.subscriptionInvoice.aggregate({
      where: { issuedAt: { gte: monthStart, lte: monthEnd } },
      _sum: { amountMmk: true },
    }),
  ]);

  let activePaidStores = 0;
  let trialingStores = 0;
  let freeStores = 0;
  let pastDueOrExpiredStores = 0;
  let suspendedStores = 0;

  const planCounts = new Map<string, number>();
  const expiringStores: Array<{
    id: string;
    name: string;
    slug: string;
    planCode: string;
    effectiveStatus: string;
    expiresAt: string;
    ownerName: string;
    ownerEmail: string;
  }> = [];

  for (const s of stores) {
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(
      s,
      now,
      platformConfig.gracePeriodDays
    );
    planCounts.set(effectivePlanCode, (planCounts.get(effectivePlanCode) ?? 0) + 1);

    if (!s.isActive || effectiveStatus === 'SUSPENDED') {
      suspendedStores += 1;
    } else if (effectiveStatus === 'TRIALING') {
      trialingStores += 1;
    } else if (effectiveStatus === 'PAST_DUE' || effectiveStatus === 'EXPIRED') {
      pastDueOrExpiredStores += 1;
    } else if (effectivePlanCode === 'FREE') {
      freeStores += 1;
    } else {
      activePaidStores += 1;
    }

    const syntheticGraceEnd =
      s.graceEndsAt ??
      (effectiveStatus === 'PAST_DUE' && s.currentPeriodEnd && platformConfig.gracePeriodDays > 0
        ? new Date(s.currentPeriodEnd.getTime() + platformConfig.gracePeriodDays * 86_400_000)
        : s.currentPeriodEnd);

    const expiryCandidate =
      effectiveStatus === 'TRIALING'
        ? s.trialEndsAt
        : effectiveStatus === 'PAST_DUE'
          ? syntheticGraceEnd
          : s.currentPeriodEnd;

    if (
      s.isActive &&
      effectivePlanCode !== 'FREE' &&
      effectiveStatus !== 'EXPIRED' &&
      effectiveStatus !== 'SUSPENDED' &&
      expiryCandidate &&
      expiryCandidate.getTime() >= now.getTime() &&
      expiryCandidate.getTime() <= in7Days.getTime()
    ) {
      expiringStores.push({
        id: s.id,
        name: s.name,
        slug: s.slug,
        planCode: effectivePlanCode,
        effectiveStatus,
        expiresAt: expiryCandidate.toISOString(),
        ownerName: s.members[0]?.user.name ?? '—',
        ownerEmail: s.members[0]?.user.email ?? '—',
      });
    }
  }

  expiringStores.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));

  const planDistribution = plans.map((p) => ({
    code: p.code,
    nameEn: p.nameEn,
    nameMm: p.nameMm,
    count: planCounts.get(p.code) ?? 0,
  }));

  const recentStores = stores.slice(0, 10).map((s) => {
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(
      s,
      now,
      platformConfig.gracePeriodDays
    );
    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      businessType: s.businessType,
      planCode: s.planCode,
      effectivePlanCode,
      effectiveStatus: !s.isActive ? 'SUSPENDED' : effectiveStatus,
      isActive: s.isActive,
      ownerName: s.members[0]?.user.name ?? '—',
      ownerEmail: s.members[0]?.user.email ?? '—',
      createdAt: s.createdAt.toISOString(),
    };
  });

  return {
    kpis: {
      totalStores: stores.length,
      activePaidStores,
      trialingStores,
      freeStores,
      pastDueOrExpiredStores,
      suspendedStores,
      expiringIn7Days: expiringStores.length,
      pendingSlips,
      newFeedbacks,
      totalUsers,
      monthlyRevenueMmk: toNumber(monthlyInvoices._sum.amountMmk),
    },
    planDistribution,
    expiringStores: expiringStores.slice(0, 10),
    recentStores,
  };
}

export async function updatePlanConfigAsAdmin(
  code: string,
  input: UpdatePlanConfigInput,
  actorUserId: string
) {
  const normalizedCode = code.trim().toUpperCase();
  const existing = await prisma.planConfig.findUnique({ where: { code: normalizedCode } });
  if (!existing) {
    throw new ApiError(`Plan '${normalizedCode}' not found`, 404);
  }
  if (normalizedCode === 'FREE' && !input.isActive) {
    throw new ApiError('The FREE fallback plan cannot be deactivated', 400);
  }
  if (!input.isActive) {
    const platformConfig = await getPlatformConfig({ bypassCache: true });
    if (
      platformConfig.defaultTrialDays > 0 &&
      platformConfig.defaultTrialPlanCode.trim().toUpperCase() === normalizedCode
    ) {
      throw new ApiError(
        `Cannot deactivate plan '${normalizedCode}' while it is configured as the default free-trial plan. Change the default trial plan in Platform Settings first.`,
        400
      );
    }
  }
  const effectiveMonthlyPrice = normalizedCode === 'FREE' ? 0 : input.monthlyPriceMmk;
  const effectiveYearlyPrice = normalizedCode === 'FREE' ? 0 : input.yearlyPriceMmk;
  if (
    normalizedCode !== 'FREE' &&
    input.isActive &&
    input.isPublic &&
    (effectiveMonthlyPrice <= 0 || effectiveYearlyPrice <= 0)
  ) {
    throw new ApiError(
      'Active public paid plans must have monthly and yearly prices greater than 0 MMK',
      400
    );
  }

  const normalizedFeatures = normalizePlanFeatures(input.features);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.planConfig.update({
      where: { code: normalizedCode },
      data: {
        nameEn: input.nameEn,
        nameMm: input.nameMm,
        descriptionEn: input.descriptionEn?.trim() || null,
        descriptionMm: input.descriptionMm?.trim() || null,
        badgeTextEn: input.badgeTextEn?.trim() || null,
        badgeTextMm: input.badgeTextMm?.trim() || null,
        monthlyPriceMmk: effectiveMonthlyPrice,
        yearlyPriceMmk: effectiveYearlyPrice,
        sortOrder: input.sortOrder,
        isPublic: input.isPublic,
        isActive: input.isActive,
        maxProducts: input.maxProducts,
        maxUsers: input.maxUsers,
        maxMonthlySales: input.maxMonthlySales,
        maxStores: input.maxStores,
        reportHistoryDays: input.reportHistoryDays,
        features: normalizedFeatures as unknown as Prisma.InputJsonValue,
        updatedBy: actorUserId,
      },
    });

    await logPlatformAudit(
      {
        actorUserId,
        action: 'PLAN_UPDATED',
        summary: `Updated plan ${normalizedCode} (${effectiveMonthlyPrice} MMK/mo, ${effectiveYearlyPrice} MMK/yr)`,
        metadata: {
          planCode: normalizedCode,
          monthlyPriceMmk: effectiveMonthlyPrice,
          yearlyPriceMmk: effectiveYearlyPrice,
          quotas: {
            maxProducts: input.maxProducts,
            maxUsers: input.maxUsers,
            maxMonthlySales: input.maxMonthlySales,
            maxStores: input.maxStores,
            reportHistoryDays: input.reportHistoryDays,
          },
          features: normalizedFeatures,
        },
      },
      tx
    );

    return row;
  });

  invalidatePlanCache(normalizedCode);

  return {
    code: updated.code,
    nameEn: updated.nameEn,
    nameMm: updated.nameMm,
    descriptionEn: updated.descriptionEn,
    descriptionMm: updated.descriptionMm,
    badgeTextEn: updated.badgeTextEn,
    badgeTextMm: updated.badgeTextMm,
    monthlyPriceMmk: toNumber(updated.monthlyPriceMmk),
    yearlyPriceMmk: toNumber(updated.yearlyPriceMmk),
    sortOrder: updated.sortOrder,
    isPublic: updated.isPublic,
    isActive: updated.isActive,
    maxProducts: updated.maxProducts,
    maxUsers: updated.maxUsers,
    maxMonthlySales: updated.maxMonthlySales,
    maxStores: updated.maxStores,
    reportHistoryDays: updated.reportHistoryDays,
    features: normalizePlanFeatures(updated.features),
    updatedBy: updated.updatedBy,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function updatePlatformConfigAsAdmin(
  input: UpdatePlatformConfigInput,
  actorUserId: string
) {
  const trialPlanCode = input.defaultTrialPlanCode.trim().toUpperCase();
  const planExists = await prisma.planConfig.findUnique({
    where: { code: trialPlanCode },
    select: { code: true, isActive: true },
  });
  if (!planExists || !planExists.isActive) {
    throw new ApiError(
      `Default trial plan '${trialPlanCode}' does not exist or is inactive`,
      400
    );
  }

  const data = {
    defaultTrialPlanCode: trialPlanCode,
    defaultTrialDays: input.defaultTrialDays,
    gracePeriodDays: input.gracePeriodDays,
    extraProductPackSize: input.extraProductPackSize,
    extraProductMonthlyMmk: input.extraProductMonthlyMmk,
    extraProductYearlyMmk: input.extraProductYearlyMmk,
    extraUserMonthlyMmk: input.extraUserMonthlyMmk,
    extraUserYearlyMmk: input.extraUserYearlyMmk,
    extraBranchMonthlyMmk: input.extraBranchMonthlyMmk,
    extraBranchYearlyMmk: input.extraBranchYearlyMmk,
    kbzPayName: input.kbzPayName?.trim() || null,
    kbzPayPhone: input.kbzPayPhone?.trim() || null,
    kbzPayQrImage: input.kbzPayQrImage?.trim() || null,
    wavePayName: input.wavePayName?.trim() || null,
    wavePayPhone: input.wavePayPhone?.trim() || null,
    wavePayQrImage: input.wavePayQrImage?.trim() || null,
    bankTransferNotes: input.bankTransferNotes?.trim() || null,
    supportPhone: input.supportPhone?.trim() || null,
    supportViber: input.supportViber?.trim() || null,
    supportEmail: input.supportEmail?.trim() || null,
    allowSelfRegistration: input.allowSelfRegistration,
    requireEmailVerification: input.requireEmailVerification,
    maintenanceMode: input.maintenanceMode,
    announcementBannerEn: input.announcementBannerEn?.trim() || null,
    announcementBannerMm: input.announcementBannerMm?.trim() || null,
  };

  await prisma.$transaction(async (tx) => {
    await tx.platformConfig.upsert({
      where: { id: 'platform' },
      create: { id: 'platform', ...data },
      update: data,
    });

    await logPlatformAudit(
      {
        actorUserId,
        action: 'PLATFORM_CONFIG_UPDATED',
        summary: `Updated platform settings (Trial: ${data.defaultTrialDays}d ${data.defaultTrialPlanCode}, Grace: ${data.gracePeriodDays}d)`,
        metadata: {
          defaultTrialPlanCode: data.defaultTrialPlanCode,
          defaultTrialDays: data.defaultTrialDays,
          gracePeriodDays: data.gracePeriodDays,
          allowSelfRegistration: data.allowSelfRegistration,
          requireEmailVerification: data.requireEmailVerification,
          maintenanceMode: data.maintenanceMode,
          hasKbzQr: Boolean(data.kbzPayQrImage),
          hasWaveQr: Boolean(data.wavePayQrImage),
          hasAnnouncement: Boolean(data.announcementBannerEn || data.announcementBannerMm),
        },
      },
      tx
    );
  });

  invalidatePlatformConfigCache();
  return getPlatformConfig({ bypassCache: true });
}

export async function listAdminStores(params: {
  search?: string | null;
  planCode?: string | null;
  status?: string | null;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 25));
  const search = params.search?.trim() || '';
  const planCode = params.planCode?.trim().toUpperCase() || '';
  const status = params.status?.trim().toUpperCase() || '';

  const searchWhere: Prisma.StoreWhereInput = {};
  if (search) {
    searchWhere.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { slug: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search, mode: 'insensitive' } },
      {
        members: {
          some: {
            isOwner: true,
            isActive: true,
            user: {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            },
          },
        },
      },
    ];
  }

  const now = new Date();
  const { start: monthStart, end: monthEnd } = getMyanmarCurrentMonthRange(now);
  const platformConfig = await getPlatformConfig({ bypassCache: true });
  const hasEffectiveFilter =
    (planCode && planCode !== 'ALL') || (status && status !== 'ALL');

  let total = 0;
  let totalPages = 1;
  let safePage = page;
  let pageStoreIds: string[] | null = null;

  if (hasEffectiveFilter) {
    // Evaluate timestamp-aware effectivePlanCode & effectiveStatus so expired trials and
    // lazy grace-period stores match Admin filters accurately even between cron runs (M-13).
    const candidates = await prisma.store.findMany({
      where: searchWhere,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        planCode: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        currentPeriodEnd: true,
        graceEndsAt: true,
        isActive: true,
      },
    });
    const matchedIds = candidates
      .filter((s) => {
        const eff = computeEffectivePlanCode(s, now, platformConfig.gracePeriodDays);
        const effStatus = !s.isActive ? 'SUSPENDED' : eff.effectiveStatus;
        if (planCode && planCode !== 'ALL' && eff.effectivePlanCode !== planCode) {
          return false;
        }
        if (status && status !== 'ALL' && effStatus !== status) {
          return false;
        }
        return true;
      })
      .map((s) => s.id);
    total = matchedIds.length;
    totalPages = Math.max(1, Math.ceil(total / limit));
    safePage = Math.min(page, totalPages);
    pageStoreIds = matchedIds.slice((safePage - 1) * limit, safePage * limit);
  } else {
    total = await prisma.store.count({ where: searchWhere });
    totalPages = Math.max(1, Math.ceil(total / limit));
    safePage = Math.min(page, totalPages);
  }

  const stores =
    pageStoreIds !== null
      ? pageStoreIds.length > 0
        ? await prisma.store.findMany({
            where: { id: { in: pageStoreIds } },
            orderBy: { createdAt: 'desc' },
            include: {
              members: {
                where: { isOwner: true, isActive: true },
                orderBy: { id: 'desc' },
                take: 1,
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      emailVerifiedAt: true,
                      phone: true,
                    },
                  },
                },
              },
            },
          })
        : []
      : await prisma.store.findMany({
          where: searchWhere,
          skip: (safePage - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            members: {
              where: { isOwner: true, isActive: true },
              orderBy: { id: 'desc' },
              take: 1,
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    emailVerifiedAt: true,
                    phone: true,
                  },
                },
              },
            },
          },
        });

  const storeIds = stores.map((s) => s.id);
  const [productCounts, memberCounts, salesCounts] = storeIds.length
    ? await Promise.all([
        prisma.product.groupBy({
          by: ['storeId'],
          where: { storeId: { in: storeIds }, isActive: true },
          _count: { _all: true },
        }),
        prisma.storeMember.groupBy({
          by: ['storeId'],
          where: { storeId: { in: storeIds }, isActive: true, user: { isActive: true } },
          _count: { _all: true },
        }),
        prisma.sale.groupBy({
          by: ['storeId'],
          where: {
            storeId: { in: storeIds },
            status: { not: 'VOIDED' },
            createdAt: { gte: monthStart, lte: monthEnd },
          },
          _count: { _all: true },
        }),
      ])
    : [[], [], []];

  const prodMap = new Map(productCounts.map((r) => [r.storeId, r._count._all]));
  const userMap = new Map(memberCounts.map((r) => [r.storeId, r._count._all]));
  const saleMap = new Map(salesCounts.map((r) => [r.storeId, r._count._all]));

  const items = stores.map((s) => {
    const owner = s.members[0]?.user ?? null;
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(
      s,
      now,
      platformConfig.gracePeriodDays
    );
    const resolvedGraceEndsAt =
      s.graceEndsAt ??
      (effectiveStatus === 'PAST_DUE' && s.currentPeriodEnd && platformConfig.gracePeriodDays > 0
        ? new Date(s.currentPeriodEnd.getTime() + platformConfig.gracePeriodDays * 86_400_000)
        : null);
    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      businessType: s.businessType,
      phone: s.phone,
      planCode: s.planCode,
      effectivePlanCode,
      subscriptionStatus: s.subscriptionStatus,
      effectiveStatus: !s.isActive ? 'SUSPENDED' : effectiveStatus,
      trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
      currentPeriodStart: s.currentPeriodStart?.toISOString() ?? null,
      currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
      graceEndsAt: resolvedGraceEndsAt?.toISOString() ?? null,
      extraProductSlots: s.extraProductSlots,
      extraProductSlotsEndsAt: s.extraProductSlotsEndsAt?.toISOString() ?? null,
      extraUserSlots: s.extraUserSlots,
      extraUserSlotsEndsAt: s.extraUserSlotsEndsAt?.toISOString() ?? null,
      extraBranchSlots: s.extraBranchSlots,
      extraBranchSlotsEndsAt: s.extraBranchSlotsEndsAt?.toISOString() ?? null,
      isActive: s.isActive,
      suspendedReason: s.suspendedReason,
      createdAt: s.createdAt.toISOString(),
      owner: owner
        ? {
            id: owner.id,
            name: owner.name,
            email: owner.email,
            phone: owner.phone,
            emailVerifiedAt: owner.emailVerifiedAt?.toISOString() ?? null,
          }
        : null,
      usage: {
        products: prodMap.get(s.id) ?? 0,
        users: userMap.get(s.id) ?? 0,
        monthlySales: saleMap.get(s.id) ?? 0,
      },
    };
  });

  return {
    stores: items,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
    },
  };
}

export async function updateAdminStore(
  storeId: string,
  input: AdminUpdateStoreInput,
  actorUserId: string
) {
  const platformConfig = await getPlatformConfig({ bypassCache: true });

  const hasSubscriptionMutation =
    input.planCode !== undefined ||
    input.subscriptionStatus !== undefined ||
    (input.extendDays !== undefined && input.extendDays > 0) ||
    input.trialEndsAt !== undefined ||
    input.currentPeriodEnd !== undefined ||
    input.graceEndsAt !== undefined ||
    input.extraProductSlots !== undefined ||
    input.extraProductSlotsEndsAt !== undefined ||
    input.extraUserSlots !== undefined ||
    input.extraUserSlotsEndsAt !== undefined ||
    input.extraBranchSlots !== undefined ||
    input.extraBranchSlotsEndsAt !== undefined ||
    (input.extendAddonDays !== undefined && input.extendAddonDays > 0) ||
    input.isActive !== undefined ||
    input.suspendedReason !== undefined;

  const result = await prisma.$transaction(async (tx) => {
    const ownerMembers = await tx.storeMember.findMany({
      where: { storeId, isOwner: true, isActive: true },
      select: { userId: true },
    });
    const ownerUserIds = ownerMembers.map((m) => m.userId);
    const siblingLinks =
      ownerUserIds.length > 0
        ? await tx.storeMember.findMany({
            where: { userId: { in: ownerUserIds }, isOwner: true, isActive: true },
            select: { storeId: true },
          })
        : [];
    const orderedLockIds = [
      ...new Set([storeId, ...siblingLinks.map((l) => l.storeId)]),
    ].sort();
    for (const lockId of orderedLockIds) {
      await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${lockId} FOR UPDATE`;
    }

    const existing = await tx.store.findUnique({
      where: { id: storeId },
      include: {
        plan: { select: { maxStores: true } },
        members: {
          where: { isOwner: true },
          select: { userId: true },
        },
      },
    });
    if (!existing) {
      throw new ApiError('Store not found', 404);
    }

    const now = new Date();

    if (!hasSubscriptionMutation) {
      let verifiedOwners = 0;
      if (input.verifyOwnerEmail && existing.members.length > 0) {
        const ownerIds = existing.members.map((m) => m.userId);
        const res = await tx.user.updateMany({
          where: { id: { in: ownerIds }, emailVerifiedAt: null },
          data: { emailVerifiedAt: now },
        });
        verifiedOwners = res.count;
      }

      const action = verifiedOwners > 0 ? 'USER_EMAIL_VERIFIED' : 'STORE_PLAN_UPDATED';
      await logPlatformAudit(
        {
          actorUserId,
          action,
          summary:
            verifiedOwners > 0
              ? `Verified owner email(s) for store "${existing.name}"`
              : `Added admin note for store "${existing.name}"`,
          targetStoreId: existing.id,
          metadata: {
            storeName: existing.name,
            planCode: existing.planCode,
            subscriptionStatus: existing.subscriptionStatus,
            verifiedOwners,
            note: input.note?.trim() || null,
          },
        },
        tx
      );

      return { updatedStore: existing, verifiedOwners, grantInvoiceNumber: null as string | null };
    }

    let nextPlanCode = existing.planCode;
    if (input.planCode) {
      const targetCode = input.planCode.trim().toUpperCase();
      const planExists = await tx.planConfig.findUnique({
        where: { code: targetCode },
        select: { code: true, isActive: true },
      });
      if (!planExists || (targetCode !== 'FREE' && !planExists.isActive)) {
        throw new ApiError(`Plan '${targetCode}' does not exist or is inactive`, 400);
      }
      nextPlanCode = targetCode;
    }

    const targetPlanInfo = await tx.planConfig.findUnique({
      where: { code: nextPlanCode },
      select: { code: true, maxStores: true, sortOrder: true },
    });

    let nextTrialEndsAt =
      input.trialEndsAt !== undefined
        ? input.trialEndsAt
          ? new Date(input.trialEndsAt)
          : null
        : existing.trialEndsAt;
    let nextPeriodStart = existing.currentPeriodStart;
    let nextPeriodEnd =
      input.currentPeriodEnd !== undefined
        ? input.currentPeriodEnd
          ? new Date(input.currentPeriodEnd)
          : null
        : existing.currentPeriodEnd;
    let nextGraceEndsAt =
      input.graceEndsAt !== undefined
        ? input.graceEndsAt
          ? new Date(input.graceEndsAt)
          : null
        : existing.graceEndsAt;

    const nextExtraProductSlots =
      input.extraProductSlots !== undefined ? input.extraProductSlots : existing.extraProductSlots;
    const nextExtraUserSlots =
      input.extraUserSlots !== undefined ? input.extraUserSlots : existing.extraUserSlots;
    const nextExtraBranchSlots =
      input.extraBranchSlots !== undefined ? input.extraBranchSlots : existing.extraBranchSlots;
    let nextExtraProductSlotsEndsAt =
      input.extraProductSlotsEndsAt !== undefined
        ? input.extraProductSlotsEndsAt
          ? new Date(input.extraProductSlotsEndsAt)
          : null
        : existing.extraProductSlotsEndsAt;
    let nextExtraUserSlotsEndsAt =
      input.extraUserSlotsEndsAt !== undefined
        ? input.extraUserSlotsEndsAt
          ? new Date(input.extraUserSlotsEndsAt)
          : null
        : existing.extraUserSlotsEndsAt;
    let nextExtraBranchSlotsEndsAt =
      input.extraBranchSlotsEndsAt !== undefined
        ? input.extraBranchSlotsEndsAt
          ? new Date(input.extraBranchSlotsEndsAt)
          : null
        : existing.extraBranchSlotsEndsAt;

    if (input.extendAddonDays && input.extendAddonDays > 0) {
      const addonMs = input.extendAddonDays * 86_400_000;
      if (nextExtraProductSlots > 0) {
        const base =
          nextExtraProductSlotsEndsAt && nextExtraProductSlotsEndsAt.getTime() > now.getTime()
            ? nextExtraProductSlotsEndsAt.getTime()
            : now.getTime();
        nextExtraProductSlotsEndsAt = new Date(base + addonMs);
      }
      if (nextExtraUserSlots > 0) {
        const base =
          nextExtraUserSlotsEndsAt && nextExtraUserSlotsEndsAt.getTime() > now.getTime()
            ? nextExtraUserSlotsEndsAt.getTime()
            : now.getTime();
        nextExtraUserSlotsEndsAt = new Date(base + addonMs);
      }
      if (nextExtraBranchSlots > 0) {
        const base =
          nextExtraBranchSlotsEndsAt && nextExtraBranchSlotsEndsAt.getTime() > now.getTime()
            ? nextExtraBranchSlotsEndsAt.getTime()
            : now.getTime();
        nextExtraBranchSlotsEndsAt = new Date(base + addonMs);
      }
    }
    if (nextExtraProductSlots === 0) nextExtraProductSlotsEndsAt = null;
    if (nextExtraUserSlots === 0) nextExtraUserSlotsEndsAt = null;
    if (nextExtraBranchSlots === 0) nextExtraBranchSlotsEndsAt = null;

    let nextIsActive = input.isActive !== undefined ? input.isActive : existing.isActive;
    let nextStatus = input.subscriptionStatus ?? existing.subscriptionStatus;
    let nextSuspendedReason =
      input.suspendedReason !== undefined
        ? input.suspendedReason?.trim() || null
        : existing.suspendedReason;

    // Keep Store.isActive and subscriptionStatus strictly synchronized (H-15, C-8)
    if (
      input.isActive === false ||
      input.subscriptionStatus === 'SUSPENDED' ||
      (nextStatus === 'SUSPENDED' && input.isActive !== true)
    ) {
      nextIsActive = false;
      nextStatus = 'SUSPENDED';
    } else if (input.isActive === true || input.subscriptionStatus !== undefined) {
      nextIsActive = true;
      nextSuspendedReason = null;
      if (nextStatus === 'SUSPENDED') {
        // Derive restored status from existing dates when unsuspending without explicit status (C-8)
        if (nextPlanCode === 'FREE') {
          nextStatus = nextTrialEndsAt || nextPeriodEnd ? 'EXPIRED' : 'ACTIVE';
        } else if (nextPeriodEnd && nextPeriodEnd.getTime() >= now.getTime()) {
          nextStatus = 'ACTIVE';
        } else if (nextTrialEndsAt && nextTrialEndsAt.getTime() >= now.getTime()) {
          nextStatus = 'TRIALING';
        } else if (nextPeriodEnd && nextPeriodEnd.getTime() < now.getTime()) {
          const safeGraceDays = Math.max(0, Math.floor(platformConfig.gracePeriodDays));
          const graceDeadline =
            nextGraceEndsAt ??
            (safeGraceDays > 0
              ? new Date(nextPeriodEnd.getTime() + safeGraceDays * 86_400_000)
              : nextPeriodEnd);
          if (graceDeadline.getTime() >= now.getTime()) {
            nextStatus = 'PAST_DUE';
            nextGraceEndsAt = graceDeadline;
          } else {
            nextPlanCode = 'FREE';
            nextStatus = 'EXPIRED';
            nextGraceEndsAt = null;
          }
        } else if (nextTrialEndsAt && nextTrialEndsAt.getTime() < now.getTime()) {
          nextPlanCode = 'FREE';
          nextStatus = 'EXPIRED';
        } else if (!nextTrialEndsAt && !nextPeriodEnd && existing.planCode === nextPlanCode) {
          nextStatus = 'ACTIVE';
        } else {
          nextPlanCode = 'FREE';
          nextStatus = 'ACTIVE';
        }
      }
    }

    // Clear stale paid/trial period dates when moving a store to FREE or EXPIRED (H-15, C-8)
    if (nextPlanCode !== 'FREE' && nextStatus === 'EXPIRED') {
      nextPlanCode = 'FREE';
    }
    if (nextPlanCode === 'FREE') {
      if (nextStatus !== 'EXPIRED') {
        nextTrialEndsAt = null;
        nextPeriodStart = null;
        nextPeriodEnd = null;
      }
      nextGraceEndsAt = null;
      if (nextStatus === 'TRIALING' || nextStatus === 'PAST_DUE') {
        nextStatus = 'ACTIVE';
      }
    } else if (input.extendDays && input.extendDays > 0 && nextStatus !== 'SUSPENDED') {
      const addMs = input.extendDays * 24 * 60 * 60 * 1000;
      if (nextStatus === 'TRIALING') {
        const base =
          nextTrialEndsAt && nextTrialEndsAt.getTime() > now.getTime() ? nextTrialEndsAt : now;
        nextTrialEndsAt = new Date(base.getTime() + addMs);
        nextPeriodStart = null;
        nextPeriodEnd = null;
        nextGraceEndsAt = null;
        nextIsActive = true;
        nextSuspendedReason = null;
      } else {
        const { periodStart, periodEnd } = computeNextSubscriptionPeriod({
          currentPlanCode: existing.planCode,
          currentStatus: existing.subscriptionStatus,
          currentPeriodEnd: nextPeriodEnd,
          trialEndsAt: existing.trialEndsAt,
          targetPlanCode: nextPlanCode,
          durationDays: input.extendDays,
          now,
        });
        nextPeriodStart = periodStart;
        nextPeriodEnd = periodEnd;
        nextTrialEndsAt = null;
        nextStatus = 'ACTIVE';
        nextGraceEndsAt = null;
        nextIsActive = true;
        nextSuspendedReason = null;
      }
    } else if (nextStatus === 'TRIALING') {
      nextPeriodStart = null;
      nextPeriodEnd = null;
      nextGraceEndsAt = null;
    }

    // Prevent granting an indefinite or already-expired paid subscription via ACTIVE, TRIALING, or PAST_DUE (H-11)
    const wasAlreadyIndefinitePaidActive =
      existing.planCode === nextPlanCode &&
      (existing.subscriptionStatus === 'ACTIVE' || !existing.isActive) &&
      existing.currentPeriodEnd === null &&
      existing.trialEndsAt === null;
    if (nextPlanCode !== 'FREE') {
      if (
        nextStatus === 'ACTIVE' &&
        !wasAlreadyIndefinitePaidActive &&
        (!nextPeriodEnd || nextPeriodEnd.getTime() <= now.getTime())
      ) {
        throw new ApiError(
          'Please specify extension days (e.g. +30d) so the billing period ends in the future',
          400
        );
      }
      if (
        nextStatus === 'TRIALING' &&
        (!nextTrialEndsAt || nextTrialEndsAt.getTime() <= now.getTime())
      ) {
        throw new ApiError(
          'Please specify trial extension days (e.g. +14d) so the trial ends in the future',
          400
        );
      }
      if (nextStatus === 'PAST_DUE') {
        if (!nextPeriodEnd && !nextGraceEndsAt) {
          throw new ApiError(
            'PAST_DUE status requires an existing billing period end or grace period end date',
            400
          );
        }
        const safeGraceDays = Math.max(0, Math.floor(platformConfig.gracePeriodDays));
        const effectiveGraceDeadline =
          nextGraceEndsAt ??
          (nextPeriodEnd && safeGraceDays > 0
            ? new Date(nextPeriodEnd.getTime() + safeGraceDays * 86_400_000)
            : nextPeriodEnd);
        if (!effectiveGraceDeadline || effectiveGraceDeadline.getTime() <= now.getTime()) {
          throw new ApiError(
            'Grace period end date must be in the future for PAST_DUE status',
            400
          );
        }
      }
    }

    const updatedStore = await tx.store.update({
      where: { id: existing.id },
      data: {
        planCode: nextPlanCode,
        subscriptionStatus: nextStatus,
        isActive: nextIsActive,
        suspendedReason: nextSuspendedReason,
        trialEndsAt: nextTrialEndsAt,
        currentPeriodStart: nextPeriodStart,
        currentPeriodEnd: nextPeriodEnd,
        graceEndsAt: nextGraceEndsAt,
        extraProductSlots: nextExtraProductSlots,
        extraProductSlotsEndsAt: nextExtraProductSlotsEndsAt,
        extraUserSlots: nextExtraUserSlots,
        extraUserSlotsEndsAt: nextExtraUserSlotsEndsAt,
        extraBranchSlots: nextExtraBranchSlots,
        extraBranchSlotsEndsAt: nextExtraBranchSlotsEndsAt,
      },
    });

    const wasMultiBranch =
      existing.planCode !== 'FREE' &&
      (isUnlimitedQuota(existing.plan.maxStores) ||
        existing.plan.maxStores > 1 ||
        existing.extraBranchSlots > 0);
    const targetIsMultiBranch = Boolean(
      targetPlanInfo &&
        (isUnlimitedQuota(targetPlanInfo.maxStores) ||
          targetPlanInfo.maxStores > 1 ||
          nextExtraBranchSlots > 0)
    );

    if (
      nextIsActive &&
      nextPlanCode !== 'FREE' &&
      (nextStatus === 'ACTIVE' || nextStatus === 'TRIALING') &&
      targetPlanInfo &&
      targetIsMultiBranch
    ) {
      await syncMultiBranchSiblingStores(tx, {
        sourceStoreId: existing.id,
        targetPlanCode: nextPlanCode,
        targetPlanMaxStores: targetPlanInfo.maxStores,
        targetPlanSortOrder: targetPlanInfo.sortOrder,
        nextStatus,
        periodStart: nextPeriodStart,
        periodEnd: nextPeriodEnd,
        trialEndsAt: nextTrialEndsAt,
        hasActiveExtraBranches: nextExtraBranchSlots > 0,
        now,
      });
    } else if (
      wasMultiBranch &&
      nextStatus !== 'SUSPENDED' &&
      (nextPlanCode === 'FREE' || !targetIsMultiBranch || nextStatus === 'EXPIRED')
    ) {
      await downgradeInheritedMultiBranchSiblings(tx, {
        sourceStoreId: existing.id,
        fallbackStatus: nextStatus === 'EXPIRED' ? 'EXPIRED' : 'ACTIVE',
        now,
      });
    }

    let verifiedOwners = 0;
    if (input.verifyOwnerEmail && existing.members.length > 0) {
      const ownerIds = existing.members.map((m) => m.userId);
      const res = await tx.user.updateMany({
        where: { id: { in: ownerIds }, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      verifiedOwners = res.count;
    }

    let grantInvoiceNumber: string | null = null;
    const grantPeriodEnd = nextStatus === 'TRIALING' ? nextTrialEndsAt : nextPeriodEnd;
    if (
      input.createGrantInvoice &&
      nextPlanCode !== 'FREE' &&
      nextStatus !== 'SUSPENDED' &&
      grantPeriodEnd
    ) {
      const grantInvoice = await createAdminGrantInvoiceWithRetry(
        tx,
        {
          storeId: existing.id,
          planCode: nextPlanCode,
          billingCycle: 'CUSTOM',
          amountMmk: 0,
          sourceType: 'ADMIN_GRANT',
          sourceRefId: actorUserId,
          periodStart: nextPeriodStart ?? now,
          periodEnd: grantPeriodEnd,
        },
        now
      );
      grantInvoiceNumber = grantInvoice.invoiceNumber;
    }

    const planOrStatusChanged =
      nextPlanCode !== existing.planCode ||
      nextStatus !== existing.subscriptionStatus ||
      (input.extendDays !== undefined && input.extendDays > 0);

    const action =
      existing.isActive && !nextIsActive
        ? 'STORE_SUSPENDED'
        : !existing.isActive && nextIsActive
          ? 'STORE_UNSUSPENDED'
          : verifiedOwners > 0 && !planOrStatusChanged
            ? 'USER_EMAIL_VERIFIED'
            : 'STORE_PLAN_UPDATED';

    await logPlatformAudit(
      {
        actorUserId,
        action,
        summary: `Updated store "${existing.name}" (${existing.planCode}/${existing.subscriptionStatus} -> ${nextPlanCode}/${nextStatus})`,
        targetStoreId: existing.id,
        metadata: {
          storeName: existing.name,
          oldPlanCode: existing.planCode,
          newPlanCode: nextPlanCode,
          oldStatus: existing.subscriptionStatus,
          newStatus: nextStatus,
          extendDays: input.extendDays ?? null,
          currentPeriodEnd: nextPeriodEnd?.toISOString() ?? null,
          suspendedReason: nextSuspendedReason,
          verifiedOwners,
          grantInvoiceNumber,
          note: input.note?.trim() || null,
        },
      },
      tx
    );

    return { updatedStore, verifiedOwners, grantInvoiceNumber };
  });

  return {
    id: result.updatedStore.id,
    planCode: result.updatedStore.planCode,
    subscriptionStatus: result.updatedStore.subscriptionStatus,
    isActive: result.updatedStore.isActive,
    suspendedReason: result.updatedStore.suspendedReason,
    trialEndsAt: result.updatedStore.trialEndsAt?.toISOString() ?? null,
    currentPeriodEnd: result.updatedStore.currentPeriodEnd?.toISOString() ?? null,
    graceEndsAt: result.updatedStore.graceEndsAt?.toISOString() ?? null,
    verifiedOwners: result.verifiedOwners,
    grantInvoiceNumber: result.grantInvoiceNumber,
  };
}

export async function listPlatformAuditLogs(params: {
  action?: string | null;
  storeId?: string | null;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 30));

  const where: Prisma.PlatformAuditLogWhereInput = {};
  if (params.action && params.action !== 'ALL') {
    where.action = params.action;
  }
  if (params.storeId) {
    where.targetStoreId = params.storeId;
  }

  const total = await prisma.platformAuditLog.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);

  const logs =
    total > 0
      ? await prisma.platformAuditLog.findMany({
          where,
          skip: (safePage - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            actor: { select: { id: true, name: true, email: true } },
            targetStore: { select: { id: true, name: true, slug: true } },
          },
        })
      : [];

  return {
    logs: logs.map((l) => ({
      id: l.id,
      action: l.action,
      summary: l.summary,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
      actor: l.actor,
      targetStore: l.targetStore,
    })),
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
    },
  };
}
