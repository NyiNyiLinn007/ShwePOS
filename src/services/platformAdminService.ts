import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import { toNumber } from '@/lib/number';
import { computeEffectivePlanCode, normalizePlanFeatures } from '@/lib/permissions';
import {
  getAllPlanConfigs,
  getMyanmarCurrentMonthRange,
  getPlatformConfig,
  invalidatePlanCache,
  invalidatePlatformConfigCache,
} from '@/lib/plans';
import { getMyanmarDateCompact } from '@/lib/utils';
import type {
  AdminUpdateStoreInput,
  UpdatePlanConfigInput,
  UpdatePlatformConfigInput,
} from '@/lib/validations';

type DbClient = Prisma.TransactionClient | typeof prisma;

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

  const [stores, plans, totalUsers, pendingSlips, monthlyInvoices] = await Promise.all([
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
          take: 1,
          select: {
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    getAllPlanConfigs({ includeInactive: true }),
    prisma.user.count(),
    prisma.subscriptionRequest.count({ where: { status: 'PENDING' } }),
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
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(s, now);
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

    const expiryCandidate =
      effectiveStatus === 'TRIALING'
        ? s.trialEndsAt
        : effectiveStatus === 'PAST_DUE'
          ? s.graceEndsAt ?? s.currentPeriodEnd
          : s.currentPeriodEnd;

    if (
      s.isActive &&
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
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(s, now);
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
        monthlyPriceMmk: input.monthlyPriceMmk,
        yearlyPriceMmk: input.yearlyPriceMmk,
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
        summary: `Updated plan ${normalizedCode} (${input.monthlyPriceMmk} MMK/mo, ${input.yearlyPriceMmk} MMK/yr)`,
        metadata: {
          planCode: normalizedCode,
          monthlyPriceMmk: input.monthlyPriceMmk,
          yearlyPriceMmk: input.yearlyPriceMmk,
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
    select: { code: true },
  });
  if (!planExists) {
    throw new ApiError(`Default trial plan '${trialPlanCode}' does not exist`, 400);
  }

  const data = {
    defaultTrialPlanCode: trialPlanCode,
    defaultTrialDays: input.defaultTrialDays,
    gracePeriodDays: input.gracePeriodDays,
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
  return getPlatformConfig();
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

  const where: Prisma.StoreWhereInput = {};
  if (planCode && planCode !== 'ALL') {
    where.planCode = planCode;
  }
  if (status && status !== 'ALL') {
    if (status === 'SUSPENDED') {
      where.OR = [{ isActive: false }, { subscriptionStatus: 'SUSPENDED' }];
    } else {
      where.subscriptionStatus = status;
      where.isActive = true;
    }
  }
  if (search) {
    where.AND = [
      {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          {
            members: {
              some: {
                isOwner: true,
                user: {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                },
              },
            },
          },
        ],
      },
    ];
  }

  const { start: monthStart, end: monthEnd } = getMyanmarCurrentMonthRange();

  const [total, stores] = await Promise.all([
    prisma.store.count({ where }),
    prisma.store.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        members: {
          where: { isOwner: true },
          take: 1,
          include: {
            user: {
              select: { id: true, name: true, email: true, emailVerifiedAt: true, phone: true },
            },
          },
        },
      },
    }),
  ]);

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
  const now = new Date();

  const items = stores.map((s) => {
    const owner = s.members[0]?.user ?? null;
    const { effectivePlanCode, effectiveStatus } = computeEffectivePlanCode(s, now);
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
      graceEndsAt: s.graceEndsAt?.toISOString() ?? null,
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
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function updateAdminStore(
  storeId: string,
  input: AdminUpdateStoreInput,
  actorUserId: string
) {
  const existing = await prisma.store.findUnique({
    where: { id: storeId },
    include: {
      members: {
        where: { isOwner: true },
        select: { userId: true },
      },
    },
  });
  if (!existing) {
    throw new ApiError('Store not found', 404);
  }

  let nextPlanCode = existing.planCode;
  if (input.planCode) {
    const targetCode = input.planCode.trim().toUpperCase();
    const planExists = await prisma.planConfig.findUnique({
      where: { code: targetCode },
      select: { code: true },
    });
    if (!planExists) {
      throw new ApiError(`Plan '${targetCode}' does not exist`, 400);
    }
    nextPlanCode = targetCode;
  }

  const now = new Date();
  let nextIsActive = input.isActive !== undefined ? input.isActive : existing.isActive;
  let nextStatus = input.subscriptionStatus ?? existing.subscriptionStatus;
  let nextSuspendedReason =
    input.suspendedReason !== undefined
      ? input.suspendedReason?.trim() || null
      : existing.suspendedReason;

  if (input.isActive === false || nextStatus === 'SUSPENDED') {
    nextIsActive = false;
    nextStatus = 'SUSPENDED';
  } else if (input.isActive === true && existing.subscriptionStatus === 'SUSPENDED') {
    nextIsActive = true;
    nextStatus = input.subscriptionStatus ?? 'ACTIVE';
    nextSuspendedReason = null;
  }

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

  if (input.extendDays && input.extendDays > 0) {
    const addMs = input.extendDays * 24 * 60 * 60 * 1000;
    if (nextStatus === 'TRIALING') {
      const base =
        nextTrialEndsAt && nextTrialEndsAt.getTime() > now.getTime() ? nextTrialEndsAt : now;
      nextTrialEndsAt = new Date(base.getTime() + addMs);
    } else {
      const base =
        nextPeriodEnd && nextPeriodEnd.getTime() > now.getTime() ? nextPeriodEnd : now;
      nextPeriodStart = base;
      nextPeriodEnd = new Date(base.getTime() + addMs);
      nextStatus = 'ACTIVE';
      nextGraceEndsAt = null;
      nextIsActive = true;
      nextSuspendedReason = null;
    }
  }

  const result = await prisma.$transaction(async (tx) => {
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
      },
    });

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
    if (input.createGrantInvoice && nextPlanCode !== 'FREE' && nextPeriodEnd) {
      const dateCompact = getMyanmarDateCompact(now);
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      grantInvoiceNumber = `SUB-${dateCompact}-${rand}`;
      await tx.subscriptionInvoice.create({
        data: {
          invoiceNumber: grantInvoiceNumber,
          storeId: existing.id,
          planCode: nextPlanCode,
          billingCycle: 'CUSTOM',
          amountMmk: 0,
          sourceType: 'ADMIN_GRANT',
          sourceRefId: actorUserId,
          periodStart: nextPeriodStart ?? now,
          periodEnd: nextPeriodEnd,
        },
      });
    }

    const action =
      existing.isActive && !nextIsActive
        ? 'STORE_SUSPENDED'
        : !existing.isActive && nextIsActive
          ? 'STORE_UNSUSPENDED'
          : verifiedOwners > 0 && !input.planCode && !input.extendDays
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

  const [total, logs] = await Promise.all([
    prisma.platformAuditLog.count({ where }),
    prisma.platformAuditLog.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, name: true, email: true } },
        targetStore: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);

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
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
