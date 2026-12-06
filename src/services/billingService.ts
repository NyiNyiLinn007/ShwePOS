import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { toNumber } from '@/lib/number';
import {
  calculateBillingRequestAmount,
  computeNextAddonSlots,
  computeNextSubscriptionPeriod,
  getAllPlanConfigs,
  getPlatformConfig,
  getStoreUsageSummary,
  syncMultiBranchSiblingStores,
} from '@/lib/plans';
import { computeEffectivePlanCode } from '@/lib/permissions';
import { getMyanmarDateCompact, parseMyanmarDateBoundary } from '@/lib/utils';
import { logAudit } from '@/services/auditService';
import { logPlatformAudit } from '@/services/platformAdminService';
import type {
  GenerateVouchersInput,
  ReviewSubscriptionRequestInput,
  SubmitSubscriptionRequestInput,
} from '@/lib/validations';

const VOUCHER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateVoucherCodeString(prefix: string, planCode: string): string {
  const cleanPrefix =
    prefix
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'SHWE';
  const planTag = planCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  const seg = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += VOUCHER_ALPHABET[crypto.randomInt(0, VOUCHER_ALPHABET.length)];
    }
    return out;
  };
  return `${cleanPrefix}-${planTag}-${seg(4)}-${seg(4)}`;
}

export function generateSubscriptionInvoiceNumber(now = new Date()): string {
  const dateCompact = getMyanmarDateCompact(now);
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `SUB-${dateCompact}-${rand}`;
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'P2002'
  );
}

export async function createSubscriptionInvoiceWithRetry(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.SubscriptionInvoiceUncheckedCreateInput, 'invoiceNumber'>,
  now = new Date()
) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await tx.subscriptionInvoice.create({
        data: {
          ...data,
          invoiceNumber: generateSubscriptionInvoiceNumber(now),
        },
      });
    } catch (err) {
      if (isUniqueConstraintError(err) && attempt < 4) {
        continue;
      }
      throw err;
    }
  }
  throw new ApiError('Failed to allocate a unique subscription invoice number', 500);
}

function assertNotActivePlanDowngrade(params: {
  currentPlanCode: string;
  currentStatus: string;
  currentPeriodEnd: Date | null;
  currentSortOrder: number;
  targetPlanCode: string;
  targetSortOrder: number;
  now: Date;
}) {
  const {
    currentPlanCode,
    currentStatus,
    currentPeriodEnd,
    currentSortOrder,
    targetPlanCode,
    targetSortOrder,
    now,
  } = params;

  const isIndefiniteActivePaid =
    currentPlanCode !== 'FREE' &&
    currentStatus === 'ACTIVE' &&
    currentPeriodEnd === null;

  if (isIndefiniteActivePaid && targetSortOrder <= currentSortOrder) {
    throw new ApiError(
      `Store already holds an active indefinite ${currentPlanCode} plan and cannot be overwritten with a finite or lower-tier period.`,
      409,
      'PLAN_ALREADY_INDEFINITE'
    );
  }

  const hasRemainingPaidHigherTier =
    currentPlanCode !== 'FREE' &&
    currentPlanCode !== targetPlanCode &&
    targetSortOrder < currentSortOrder &&
    (currentStatus === 'ACTIVE' || currentStatus === 'PAST_DUE') &&
    currentPeriodEnd !== null &&
    currentPeriodEnd.getTime() > now.getTime();

  if (hasRemainingPaidHigherTier) {
    throw new ApiError(
      `Cannot switch from active ${currentPlanCode} plan to lower tier ${targetPlanCode} while your current paid period is still active. Please wait until expiry or contact support.`,
      409,
      'PLAN_DOWNGRADE_BLOCKED'
    );
  }
}

export async function getStoreBillingSummary(user: AuthUser) {
  const resolvedOwnerUserId = user.store.isOwner
    ? user.id
    : (
        await prisma.storeMember.findFirst({
          where: { storeId: user.storeId, isOwner: true, isActive: true },
          select: { userId: true },
        })
      )?.userId;

  const [usage, publicPlans, platform, requests, invoices] = await Promise.all([
    getStoreUsageSummary({
      storeId: user.storeId,
      ownerUserId: resolvedOwnerUserId,
      planQuotas: user.store.planQuotas,
    }),
    getAllPlanConfigs({ publicOnly: true, bypassCache: true }),
    getPlatformConfig({ bypassCache: true }),
    prisma.subscriptionRequest.findMany({
      where: { storeId: user.storeId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        submittedBy: { select: { name: true, email: true } },
      },
    }),
    prisma.subscriptionInvoice.findMany({
      where: { storeId: user.storeId },
      orderBy: { issuedAt: 'desc' },
      take: 30,
    }),
  ]);

  return {
    store: {
      id: user.store.id,
      name: user.store.name,
      slug: user.store.slug,
      planCode: user.store.planCode,
      effectivePlanCode: user.store.effectivePlanCode,
      subscriptionStatus: user.store.subscriptionStatus,
      trialEndsAt: user.store.trialEndsAt,
      currentPeriodEnd: user.store.currentPeriodEnd,
      graceEndsAt: user.store.graceEndsAt,
      isOwner: user.store.isOwner,
      addonSlots: user.store.addonSlots,
    },
    usage,
    plans: publicPlans,
    addonPricing: {
      extraProductPackSize: platform.extraProductPackSize,
      extraProductMonthlyMmk: platform.extraProductMonthlyMmk,
      extraProductYearlyMmk: platform.extraProductYearlyMmk,
      extraUserMonthlyMmk: platform.extraUserMonthlyMmk,
      extraUserYearlyMmk: platform.extraUserYearlyMmk,
      extraBranchMonthlyMmk: platform.extraBranchMonthlyMmk,
      extraBranchYearlyMmk: platform.extraBranchYearlyMmk,
    },
    paymentConfig: {
      kbzPayName: platform.kbzPayName,
      kbzPayPhone: platform.kbzPayPhone,
      kbzPayQrImage: platform.kbzPayQrImage,
      wavePayName: platform.wavePayName,
      wavePayPhone: platform.wavePayPhone,
      wavePayQrImage: platform.wavePayQrImage,
      bankTransferNotes: platform.bankTransferNotes,
      supportPhone: platform.supportPhone,
      supportViber: platform.supportViber,
      supportEmail: platform.supportEmail,
    },
    requests: requests.map((r) => ({
      id: r.id,
      requestType: r.requestType,
      targetPlanCode: r.targetPlanCode,
      billingCycle: r.billingCycle,
      extraProductQty: r.extraProductQty,
      extraProductUnits: r.extraProductUnits,
      extraUserQty: r.extraUserQty,
      extraBranchQty: r.extraBranchQty,
      amountMmk: toNumber(r.amountMmk),
      paymentProvider: r.paymentProvider,
      transactionRef: r.transactionRef,
      payerPhone: r.payerPhone,
      slipImage: r.slipImage,
      notes: r.notes,
      status: r.status,
      reviewNote: r.reviewNote,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      submittedByName: r.submittedBy.name,
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      requestType: inv.requestType,
      planCode: inv.planCode,
      billingCycle: inv.billingCycle,
      extraProductQty: inv.extraProductQty,
      extraProductUnits: inv.extraProductUnits,
      extraUserQty: inv.extraUserQty,
      extraBranchQty: inv.extraBranchQty,
      amountMmk: toNumber(inv.amountMmk),
      sourceType: inv.sourceType,
      periodStart: inv.periodStart.toISOString(),
      periodEnd: inv.periodEnd.toISOString(),
      issuedAt: inv.issuedAt.toISOString(),
    })),
  };
}

export async function submitSubscriptionPaymentRequest(
  input: SubmitSubscriptionRequestInput,
  user: AuthUser
) {
  const requestType = input.requestType ?? 'PLAN_UPGRADE';
  const extraProductQty = Math.max(0, Math.floor(input.extraProductQty ?? 0));
  const extraUserQty = Math.max(0, Math.floor(input.extraUserQty ?? 0));
  const extraBranchQty = Math.max(0, Math.floor(input.extraBranchQty ?? 0));
  const platform = await getPlatformConfig({ bypassCache: true });
  const extraProductUnits = extraProductQty * Math.max(1, platform.extraProductPackSize);

  let resolvedTargetPlanCode = input.targetPlanCode.trim().toUpperCase();
  let targetPlan: {
    code: string;
    isActive: boolean;
    sortOrder: number;
    monthlyPriceMmk: Prisma.Decimal;
    yearlyPriceMmk: Prisma.Decimal;
  } | null = null;

  if (requestType === 'PLAN_UPGRADE') {
    if (resolvedTargetPlanCode === 'FREE') {
      throw new ApiError('No payment is required for the Free plan', 400);
    }

    // Always read authoritative pricing & status directly from DB under row lock on billing mutations (M-1, M-11)
    targetPlan = await prisma.planConfig.findUnique({
      where: { code: resolvedTargetPlanCode },
      select: {
        code: true,
        isActive: true,
        sortOrder: true,
        monthlyPriceMmk: true,
        yearlyPriceMmk: true,
      },
    });

    if (!targetPlan || !targetPlan.isActive) {
      throw new ApiError(`Plan '${resolvedTargetPlanCode}' is not available`, 400);
    }
  } else if (extraProductQty + extraUserQty + extraBranchQty < 1) {
    throw new ApiError('Select at least 1 extra product pack, extra staff user, or extra store branch', 400);
  }

  const priceBreakdown = calculateBillingRequestAmount({
    requestType,
    billingCycle: input.billingCycle,
    planMonthlyMmk: targetPlan ? toNumber(targetPlan.monthlyPriceMmk) : 0,
    planYearlyMmk: targetPlan ? toNumber(targetPlan.yearlyPriceMmk) : 0,
    addonPricing: platform,
    extraProductQty,
    extraUserQty,
    extraBranchQty,
  });
  const expectedAmount = priceBreakdown.totalMmk;
  if (expectedAmount <= 0) {
    throw new ApiError('Selected plan or add-on does not have a valid price configured', 400);
  }

  const normalizedRef = input.transactionRef.trim().toUpperCase();

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${user.storeId} FOR UPDATE`;
      const currentStore = await tx.store.findUniqueOrThrow({
        where: { id: user.storeId },
        select: {
          isActive: true,
          planCode: true,
          subscriptionStatus: true,
          trialEndsAt: true,
          currentPeriodEnd: true,
          graceEndsAt: true,
          plan: { select: { sortOrder: true } },
        },
      });

      if (!currentStore.isActive || currentStore.subscriptionStatus === 'SUSPENDED') {
        throw new ApiError(
          'Your store is currently suspended. Please contact ShwePOS support.',
          403,
          'STORE_SUSPENDED'
        );
      }

      const now = new Date();
      if (requestType === 'ADDON') {
        const { effectivePlanCode } = computeEffectivePlanCode(
          currentStore,
          now,
          platform.gracePeriodDays
        );
        if (effectivePlanCode === 'FREE') {
          throw new ApiError(
            'Extra staff users and extra branches are available for active Paid Plan (PRO) stores. Please upgrade to PRO first.',
            403,
            'ADDON_REQUIRES_PAID_PLAN'
          );
        }
        resolvedTargetPlanCode = effectivePlanCode;
      } else if (targetPlan) {
        assertNotActivePlanDowngrade({
          currentPlanCode: currentStore.planCode,
          currentStatus: currentStore.subscriptionStatus,
          currentPeriodEnd: currentStore.currentPeriodEnd,
          currentSortOrder: currentStore.plan.sortOrder,
          targetPlanCode: targetPlan.code,
          targetSortOrder: targetPlan.sortOrder,
          now,
        });
      }

      const duplicateRef = await tx.subscriptionRequest.findFirst({
        where: {
          paymentProvider: input.paymentProvider,
          transactionRef: normalizedRef,
          status: { in: ['PENDING', 'APPROVED'] },
        },
        select: { id: true },
      });
      if (duplicateRef) {
        throw new ApiError(
          'This transaction reference has already been submitted. Please verify your payment reference.',
          409,
          'DUPLICATE_TRANSACTION_REF'
        );
      }

      const pendingCount = await tx.subscriptionRequest.count({
        where: { storeId: user.storeId, status: 'PENDING' },
      });
      if (pendingCount >= 2) {
        throw new ApiError(
          'You already have pending payment requests under review. Please wait for approval.',
          409,
          'TOO_MANY_PENDING_REQUESTS'
        );
      }

      const req = await tx.subscriptionRequest.create({
        data: {
          storeId: user.storeId,
          submittedByUserId: user.id,
          requestType,
          targetPlanCode: resolvedTargetPlanCode,
          billingCycle: input.billingCycle,
          extraProductQty,
          extraProductUnits,
          extraUserQty,
          extraBranchQty,
          amountMmk: expectedAmount,
          paymentProvider: input.paymentProvider,
          transactionRef: normalizedRef,
          payerPhone: input.payerPhone?.trim() || null,
          slipImage: input.slipImage?.trim() || null,
          notes: input.notes?.trim() || null,
          status: 'PENDING',
        },
      });

      const addonSummaryParts: string[] = [];
      if (extraProductUnits > 0) addonSummaryParts.push(`+${extraProductUnits} products`);
      if (extraUserQty > 0) addonSummaryParts.push(`+${extraUserQty} users`);
      if (extraBranchQty > 0) addonSummaryParts.push(`+${extraBranchQty} branches`);
      const itemLabel =
        requestType === 'ADDON'
          ? `Add-On (${addonSummaryParts.join(', ')})`
          : addonSummaryParts.length > 0
            ? `${resolvedTargetPlanCode} (${addonSummaryParts.join(', ')})`
            : resolvedTargetPlanCode;

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'SUBSCRIPTION_SLIP_SUBMITTED',
          entityType: 'SUBSCRIPTION',
          entityId: req.id,
          summary: `Submitted ${input.paymentProvider} slip (${normalizedRef}) for ${itemLabel} (${input.billingCycle}) — ${expectedAmount} MMK`,
          metadata: {
            requestType,
            targetPlanCode: resolvedTargetPlanCode,
            billingCycle: input.billingCycle,
            extraProductQty,
            extraProductUnits,
            extraUserQty,
            extraBranchQty,
            amountMmk: expectedAmount,
            paymentProvider: input.paymentProvider,
            transactionRef: normalizedRef,
          },
        },
        tx
      );

      return req;
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiError(
        'This transaction reference has already been submitted. Please verify your payment reference.',
        409,
        'DUPLICATE_TRANSACTION_REF'
      );
    }
    throw err;
  }

  return {
    id: created.id,
    requestType: created.requestType,
    targetPlanCode: created.targetPlanCode,
    billingCycle: created.billingCycle,
    extraProductQty: created.extraProductQty,
    extraProductUnits: created.extraProductUnits,
    extraUserQty: created.extraUserQty,
    extraBranchQty: created.extraBranchQty,
    amountMmk: toNumber(created.amountMmk),
    paymentProvider: created.paymentProvider,
    transactionRef: created.transactionRef,
    status: created.status,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function redeemVoucherForStore(codeInput: string, user: AuthUser) {
  const normalizedCode = codeInput.trim().toUpperCase();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    // Lock voucher row to prevent concurrent double-redemption
    await tx.$executeRaw`SELECT 1 FROM "VoucherCode" WHERE "code" = ${normalizedCode} FOR UPDATE`;

    const voucher = await tx.voucherCode.findUnique({
      where: { code: normalizedCode },
    });

    if (!voucher) {
      throw new ApiError('Invalid voucher code. Please check and try again.', 404, 'VOUCHER_INVALID');
    }
    if (!voucher.isActive) {
      throw new ApiError('This voucher code has been deactivated.', 400, 'VOUCHER_INACTIVE');
    }
    if (voucher.expiresAt && voucher.expiresAt.getTime() < now.getTime()) {
      throw new ApiError('This voucher code has expired.', 400, 'VOUCHER_EXPIRED');
    }
    if (voucher.usedCount >= voucher.maxUses) {
      throw new ApiError('This voucher code has already been fully redeemed.', 409, 'VOUCHER_EXHAUSTED');
    }

    // Prevent the same store from redeeming the same multi-use promo voucher twice
    const alreadyRedeemedByStore = await tx.subscriptionInvoice.findFirst({
      where: {
        storeId: user.storeId,
        sourceType: 'VOUCHER',
        sourceRefId: voucher.id,
      },
      select: { id: true },
    });
    if (alreadyRedeemedByStore) {
      throw new ApiError('Your store has already redeemed this voucher code.', 409, 'VOUCHER_ALREADY_USED');
    }

    const targetPlan = await tx.planConfig.findUnique({
      where: { code: voucher.planCode },
      select: { code: true, nameEn: true, isActive: true, sortOrder: true, maxStores: true },
    });
    if (!targetPlan || !targetPlan.isActive) {
      throw new ApiError('The plan linked to this voucher is no longer active.', 400);
    }

    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${user.storeId} FOR UPDATE`;
    const store = await tx.store.findUniqueOrThrow({
      where: { id: user.storeId },
      select: {
        id: true,
        name: true,
        isActive: true,
        planCode: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        currentPeriodEnd: true,
        plan: { select: { sortOrder: true } },
      },
    });

    if (!store.isActive || store.subscriptionStatus === 'SUSPENDED') {
      throw new ApiError(
        'Your store is currently suspended and cannot redeem vouchers. Please contact ShwePOS support.',
        403,
        'STORE_SUSPENDED'
      );
    }

    assertNotActivePlanDowngrade({
      currentPlanCode: store.planCode,
      currentStatus: store.subscriptionStatus,
      currentPeriodEnd: store.currentPeriodEnd,
      currentSortOrder: store.plan.sortOrder,
      targetPlanCode: targetPlan.code,
      targetSortOrder: targetPlan.sortOrder,
      now,
    });

    const { periodStart, periodEnd } = computeNextSubscriptionPeriod({
      currentPlanCode: store.planCode,
      currentStatus: store.subscriptionStatus,
      currentPeriodEnd: store.currentPeriodEnd,
      trialEndsAt: store.trialEndsAt,
      targetPlanCode: voucher.planCode,
      durationDays: voucher.durationDays,
      now,
    });

    await tx.voucherCode.update({
      where: { id: voucher.id },
      data: {
        usedCount: { increment: 1 },
        redeemedByStoreId: store.id,
        redeemedAt: now,
      },
    });

    await tx.store.update({
      where: { id: store.id },
      data: {
        planCode: voucher.planCode,
        subscriptionStatus: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceEndsAt: null,
      },
    });

    await syncMultiBranchSiblingStores(tx, {
      sourceStoreId: store.id,
      targetPlanCode: voucher.planCode,
      targetPlanMaxStores: targetPlan.maxStores,
      targetPlanSortOrder: targetPlan.sortOrder,
      nextStatus: 'ACTIVE',
      periodStart,
      periodEnd,
      trialEndsAt: null,
      now,
    });

    const invoice = await createSubscriptionInvoiceWithRetry(
      tx,
      {
        storeId: store.id,
        planCode: voucher.planCode,
        billingCycle: 'VOUCHER',
        amountMmk: 0,
        sourceType: 'VOUCHER',
        sourceRefId: voucher.id,
        periodStart,
        periodEnd,
      },
      now
    );

    await logAudit(
      {
        storeId: store.id,
        userId: user.id,
        action: 'VOUCHER_REDEEMED',
        entityType: 'SUBSCRIPTION',
        entityId: invoice.id,
        summary: `Redeemed voucher ${voucher.code} (${voucher.planCode}, +${voucher.durationDays} days)`,
        metadata: {
          voucherCode: voucher.code,
          planCode: voucher.planCode,
          durationDays: voucher.durationDays,
          invoiceNumber: invoice.invoiceNumber,
          periodEnd: periodEnd.toISOString(),
        },
      },
      tx
    );

    return {
      planCode: voucher.planCode,
      durationDays: voucher.durationDays,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      invoiceNumber: invoice.invoiceNumber,
    };
  });
}

// ============================================================================
// Super Admin Billing Tools: Slip Approval Queue & Voucher Batch Generator
// ============================================================================

export async function listAdminSubscriptionRequests(params: {
  status?: string | null;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 25));
  const status = params.status?.trim().toUpperCase() || 'PENDING';

  const where: Prisma.SubscriptionRequestWhereInput =
    status !== 'ALL' ? { status } : {};

  const [total, pendingCount] = await Promise.all([
    prisma.subscriptionRequest.count({ where }),
    prisma.subscriptionRequest.count({ where: { status: 'PENDING' } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const items = await prisma.subscriptionRequest.findMany({
    where,
    skip: (safePage - 1) * limit,
    take: limit,
    orderBy: [{ status: 'desc' }, { createdAt: 'desc' }],
    include: {
      store: {
        select: {
          id: true,
          name: true,
          slug: true,
          planCode: true,
          subscriptionStatus: true,
          currentPeriodEnd: true,
          isActive: true,
          suspendedReason: true,
        },
      },
      submittedBy: { select: { id: true, name: true, email: true } },
      reviewedBy: { select: { id: true, name: true, email: true } },
    },
  });

  return {
    pendingCount,
    requests: items.map((r) => ({
      id: r.id,
      storeId: r.storeId,
      storeName: r.store.name,
      storeSlug: r.store.slug,
      currentPlanCode: r.store.planCode,
      storeSubscriptionStatus: r.store.subscriptionStatus,
      storeIsActive: r.store.isActive,
      storeSuspendedReason: r.store.suspendedReason,
      requestType: r.requestType,
      targetPlanCode: r.targetPlanCode,
      billingCycle: r.billingCycle,
      extraProductQty: r.extraProductQty,
      extraProductUnits: r.extraProductUnits,
      extraUserQty: r.extraUserQty,
      extraBranchQty: r.extraBranchQty,
      amountMmk: toNumber(r.amountMmk),
      paymentProvider: r.paymentProvider,
      transactionRef: r.transactionRef,
      payerPhone: r.payerPhone,
      slipImage: r.slipImage,
      notes: r.notes,
      status: r.status,
      reviewNote: r.reviewNote,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      submittedBy: r.submittedBy,
      reviewedBy: r.reviewedBy,
    })),
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
    },
  };
}

export async function reviewSubscriptionRequestAsAdmin(
  requestId: string,
  input: ReviewSubscriptionRequestInput,
  actorUserId: string
) {
  const now = new Date();
  const reviewNote = input.reviewNote?.trim() || null;

  if (input.action === 'REJECT' && !reviewNote) {
    throw new ApiError('Please provide a reason when rejecting a payment slip', 400);
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "SubscriptionRequest" WHERE "id" = ${requestId} FOR UPDATE`;

    const req = await tx.subscriptionRequest.findUnique({
      where: { id: requestId },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            planCode: true,
            subscriptionStatus: true,
            currentPeriodEnd: true,
          },
        },
      },
    });
    if (!req) {
      throw new ApiError('Subscription payment request not found', 404);
    }
    if (req.status !== 'PENDING') {
      throw new ApiError(`This request has already been ${req.status.toLowerCase()}`, 409);
    }

    if (input.action === 'REJECT') {
      await tx.subscriptionRequest.update({
        where: { id: req.id },
        data: {
          status: 'REJECTED',
          reviewedByUserId: actorUserId,
          reviewedAt: now,
          reviewNote,
        },
      });

      await logPlatformAudit(
        {
          actorUserId,
          action: 'SLIP_REJECTED',
          targetStoreId: req.storeId,
          summary: `Rejected ${req.paymentProvider} slip (${req.transactionRef}) for "${req.store.name}": ${reviewNote}`,
          metadata: {
            requestId: req.id,
            transactionRef: req.transactionRef,
            amountMmk: toNumber(req.amountMmk),
            reviewNote,
          },
        },
        tx
      );

      return { id: req.id, status: 'REJECTED', invoiceNumber: null };
    }

    // APPROVE — lock Store row first, then re-read authoritative Store & Plan state inside the lock (H-12)
    const durationDays = req.billingCycle === 'YEARLY' ? 365 : 30;
    const platform = await getPlatformConfig({ bypassCache: true });
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${req.storeId} FOR UPDATE`;

    const [lockedStore, targetPlan] = await Promise.all([
      tx.store.findUniqueOrThrow({
        where: { id: req.storeId },
        select: {
          id: true,
          name: true,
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
          isActive: true,
          plan: { select: { sortOrder: true, maxStores: true } },
        },
      }),
      tx.planConfig.findUnique({
        where: { code: req.targetPlanCode },
        select: { code: true, isActive: true, sortOrder: true, maxStores: true },
      }),
    ]);

    if (!lockedStore.isActive || lockedStore.subscriptionStatus === 'SUSPENDED') {
      throw new ApiError(
        `Cannot approve payment slip while store "${lockedStore.name}" is suspended. Unsuspend the store in Stores Directory first or reject the slip.`,
        409,
        'STORE_SUSPENDED'
      );
    }

    const purchasedProductUnits =
      req.extraProductUnits > 0
        ? req.extraProductUnits
        : req.extraProductQty * Math.max(1, platform.extraProductPackSize);

    if (req.requestType === 'ADDON') {
      const { effectivePlanCode } = computeEffectivePlanCode(
        lockedStore,
        now,
        platform.gracePeriodDays
      );
      if (effectivePlanCode === 'FREE') {
        throw new ApiError(
          `Store "${lockedStore.name}" no longer has an active paid plan for add-ons. Upgrade the store plan first or reject this slip.`,
          409,
          'ADDON_REQUIRES_PAID_PLAN'
        );
      }

      const nextProducts = computeNextAddonSlots({
        existingSlots: lockedStore.extraProductSlots,
        existingEndsAt: lockedStore.extraProductSlotsEndsAt,
        purchasedQty: purchasedProductUnits,
        durationDays,
        mode: 'STACK',
        now,
      });
      const nextUsers = computeNextAddonSlots({
        existingSlots: lockedStore.extraUserSlots,
        existingEndsAt: lockedStore.extraUserSlotsEndsAt,
        purchasedQty: req.extraUserQty,
        durationDays,
        mode: 'STACK',
        now,
      });
      const nextBranches = computeNextAddonSlots({
        existingSlots: lockedStore.extraBranchSlots,
        existingEndsAt: lockedStore.extraBranchSlotsEndsAt,
        purchasedQty: req.extraBranchQty,
        durationDays,
        mode: 'STACK',
        now,
      });

      const periodStart = now;
      const periodEnd =
        (purchasedProductUnits > 0 && nextProducts.endsAt) ||
        (req.extraUserQty > 0 && nextUsers.endsAt) ||
        (req.extraBranchQty > 0 && nextBranches.endsAt) ||
        new Date(now.getTime() + durationDays * 86_400_000);

      await tx.subscriptionRequest.update({
        where: { id: req.id },
        data: {
          status: 'APPROVED',
          reviewedByUserId: actorUserId,
          reviewedAt: now,
          reviewNote,
        },
      });

      await tx.store.update({
        where: { id: req.storeId },
        data: {
          extraProductSlots: nextProducts.slots,
          extraProductSlotsEndsAt: nextProducts.endsAt,
          extraUserSlots: nextUsers.slots,
          extraUserSlotsEndsAt: nextUsers.endsAt,
          extraBranchSlots: nextBranches.slots,
          extraBranchSlotsEndsAt: nextBranches.endsAt,
        },
      });

      const invoice = await createSubscriptionInvoiceWithRetry(
        tx,
        {
          storeId: req.storeId,
          requestType: 'ADDON',
          planCode: effectivePlanCode,
          billingCycle: req.billingCycle,
          extraProductQty: req.extraProductQty,
          extraProductUnits: purchasedProductUnits,
          extraUserQty: req.extraUserQty,
          extraBranchQty: req.extraBranchQty,
          amountMmk: req.amountMmk,
          sourceType: 'SLIP_APPROVAL',
          sourceRefId: req.id,
          periodStart,
          periodEnd,
        },
        now
      );

      await logPlatformAudit(
        {
          actorUserId,
          action: 'SLIP_APPROVED',
          targetStoreId: req.storeId,
          summary: `Approved ${req.paymentProvider} add-on slip (${req.transactionRef}) — +${purchasedProductUnits} products, +${req.extraUserQty} users, +${req.extraBranchQty} branches (${req.billingCycle}) for "${req.store.name}"`,
          metadata: {
            requestId: req.id,
            requestType: 'ADDON',
            invoiceNumber: invoice.invoiceNumber,
            extraProductQty: req.extraProductQty,
            extraProductUnits: purchasedProductUnits,
            extraUserQty: req.extraUserQty,
            extraBranchQty: req.extraBranchQty,
            nextExtraProductSlots: nextProducts.slots,
            nextExtraUserSlots: nextUsers.slots,
            nextExtraBranchSlots: nextBranches.slots,
            billingCycle: req.billingCycle,
            amountMmk: toNumber(req.amountMmk),
            periodEnd: periodEnd.toISOString(),
          },
        },
        tx
      );

      return {
        id: req.id,
        status: 'APPROVED',
        invoiceNumber: invoice.invoiceNumber,
        periodEnd: periodEnd.toISOString(),
      };
    }

    if (!targetPlan || !targetPlan.isActive) {
      throw new ApiError(
        `Target plan '${req.targetPlanCode}' is no longer active. Reject this slip or reactivate the plan first.`,
        400
      );
    }

    assertNotActivePlanDowngrade({
      currentPlanCode: lockedStore.planCode,
      currentStatus: lockedStore.subscriptionStatus,
      currentPeriodEnd: lockedStore.currentPeriodEnd,
      currentSortOrder: lockedStore.plan.sortOrder,
      targetPlanCode: targetPlan.code,
      targetSortOrder: targetPlan.sortOrder,
      now,
    });

    const { periodStart, periodEnd } = computeNextSubscriptionPeriod({
      currentPlanCode: lockedStore.planCode,
      currentStatus: lockedStore.subscriptionStatus,
      currentPeriodEnd: lockedStore.currentPeriodEnd,
      trialEndsAt: lockedStore.trialEndsAt,
      targetPlanCode: req.targetPlanCode,
      durationDays,
      now,
    });

    const nextProducts = computeNextAddonSlots({
      existingSlots: lockedStore.extraProductSlots,
      existingEndsAt: lockedStore.extraProductSlotsEndsAt,
      purchasedQty: purchasedProductUnits,
      durationDays,
      mode: 'SYNC_WITH_PLAN',
      planPeriodEnd: periodEnd,
      now,
    });
    const nextUsers = computeNextAddonSlots({
      existingSlots: lockedStore.extraUserSlots,
      existingEndsAt: lockedStore.extraUserSlotsEndsAt,
      purchasedQty: req.extraUserQty,
      durationDays,
      mode: 'SYNC_WITH_PLAN',
      planPeriodEnd: periodEnd,
      now,
    });
    const nextBranches = computeNextAddonSlots({
      existingSlots: lockedStore.extraBranchSlots,
      existingEndsAt: lockedStore.extraBranchSlotsEndsAt,
      purchasedQty: req.extraBranchQty,
      durationDays,
      mode: 'SYNC_WITH_PLAN',
      planPeriodEnd: periodEnd,
      now,
    });

    await tx.subscriptionRequest.update({
      where: { id: req.id },
      data: {
        status: 'APPROVED',
        reviewedByUserId: actorUserId,
        reviewedAt: now,
        reviewNote,
      },
    });

    await tx.store.update({
      where: { id: req.storeId },
      data: {
        planCode: req.targetPlanCode,
        subscriptionStatus: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceEndsAt: null,
        extraProductSlots: nextProducts.slots,
        extraProductSlotsEndsAt: nextProducts.endsAt,
        extraUserSlots: nextUsers.slots,
        extraUserSlotsEndsAt: nextUsers.endsAt,
        extraBranchSlots: nextBranches.slots,
        extraBranchSlotsEndsAt: nextBranches.endsAt,
        isActive: true,
        suspendedReason: null,
      },
    });

    await syncMultiBranchSiblingStores(tx, {
      sourceStoreId: req.storeId,
      targetPlanCode: req.targetPlanCode,
      targetPlanMaxStores: targetPlan.maxStores,
      targetPlanSortOrder: targetPlan.sortOrder,
      nextStatus: 'ACTIVE',
      periodStart,
      periodEnd,
      trialEndsAt: null,
      hasActiveExtraBranches: nextBranches.slots > 0,
      now,
    });

    const invoice = await createSubscriptionInvoiceWithRetry(
      tx,
      {
        storeId: req.storeId,
        requestType: 'PLAN_UPGRADE',
        planCode: req.targetPlanCode,
        billingCycle: req.billingCycle,
        extraProductQty: req.extraProductQty,
        extraProductUnits: purchasedProductUnits,
        extraUserQty: req.extraUserQty,
        extraBranchQty: req.extraBranchQty,
        amountMmk: req.amountMmk,
        sourceType: 'SLIP_APPROVAL',
        sourceRefId: req.id,
        periodStart,
        periodEnd,
      },
      now
    );

    await logPlatformAudit(
      {
        actorUserId,
        action: 'SLIP_APPROVED',
        targetStoreId: req.storeId,
        summary: `Approved ${req.paymentProvider} slip (${req.transactionRef}) — activated ${req.targetPlanCode} (${req.billingCycle})${purchasedProductUnits > 0 || req.extraUserQty > 0 || req.extraBranchQty > 0 ? ` +${purchasedProductUnits}p/+${req.extraUserQty}u/+${req.extraBranchQty}b` : ''} for "${req.store.name}"`,
        metadata: {
          requestId: req.id,
          requestType: 'PLAN_UPGRADE',
          invoiceNumber: invoice.invoiceNumber,
          targetPlanCode: req.targetPlanCode,
          extraProductQty: req.extraProductQty,
          extraProductUnits: purchasedProductUnits,
          extraUserQty: req.extraUserQty,
          extraBranchQty: req.extraBranchQty,
          billingCycle: req.billingCycle,
          amountMmk: toNumber(req.amountMmk),
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
        },
      },
      tx
    );

    return {
      id: req.id,
      status: 'APPROVED',
      invoiceNumber: invoice.invoiceNumber,
      periodEnd: periodEnd.toISOString(),
    };
  });
}

export async function listAdminVouchers(params: {
  batchLabel?: string | null;
  activeOnly?: boolean;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 50));

  const where: Prisma.VoucherCodeWhereInput = {};
  if (params.batchLabel?.trim()) {
    where.batchLabel = { contains: params.batchLabel.trim(), mode: 'insensitive' };
  }
  if (params.activeOnly) {
    where.isActive = true;
  }

  const total = await prisma.voucherCode.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const rows = await prisma.voucherCode.findMany({
    where,
    skip: (safePage - 1) * limit,
    take: limit,
    orderBy: { createdAt: 'desc' },
    include: {
      redeemedByStore: { select: { id: true, name: true, slug: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  const voucherIds = rows.map((v) => v.id);
  const voucherInvoices = voucherIds.length
    ? await prisma.subscriptionInvoice.findMany({
        where: { sourceType: 'VOUCHER', sourceRefId: { in: voucherIds } },
        select: {
          sourceRefId: true,
          store: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { issuedAt: 'desc' },
      })
    : [];
  const redeemedStoresByVoucher = new Map<
    string,
    Array<{ id: string; name: string; slug: string }>
  >();
  for (const inv of voucherInvoices) {
    if (!inv.sourceRefId) continue;
    const list = redeemedStoresByVoucher.get(inv.sourceRefId) ?? [];
    if (!list.some((s) => s.id === inv.store.id)) {
      list.push(inv.store);
    }
    redeemedStoresByVoucher.set(inv.sourceRefId, list);
  }

  return {
    vouchers: rows.map((v) => {
      const redeemedStores =
        redeemedStoresByVoucher.get(v.id) ??
        (v.redeemedByStore ? [v.redeemedByStore] : []);
      return {
        id: v.id,
        code: v.code,
        planCode: v.planCode,
        durationDays: v.durationDays,
        maxUses: v.maxUses,
        usedCount: v.usedCount,
        expiresAt: v.expiresAt?.toISOString() ?? null,
        isActive: v.isActive,
        batchLabel: v.batchLabel,
        redeemedAt: v.redeemedAt?.toISOString() ?? null,
        redeemedByStore: v.redeemedByStore,
        redeemedStores,
        createdByName: v.createdBy?.name ?? '—',
        createdAt: v.createdAt.toISOString(),
      };
    }),
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
    },
  };
}

export async function generateAdminVouchers(
  input: GenerateVouchersInput,
  actorUserId: string
) {
  const planCode = input.planCode.trim().toUpperCase();
  if (planCode === 'FREE') {
    throw new ApiError('Vouchers must target a paid plan (PRO)', 400);
  }
  const plan = await prisma.planConfig.findUnique({
    where: { code: planCode },
    select: { code: true, isActive: true },
  });
  if (!plan || !plan.isActive) {
    throw new ApiError(`Plan '${planCode}' is not found or inactive`, 400);
  }

  let expiresAt: Date | null = null;
  if (input.expiresAt && input.expiresAt.trim().length > 0) {
    const parsedExpiry = parseMyanmarDateBoundary(input.expiresAt, true);
    if (!parsedExpiry) {
      throw new ApiError('Invalid voucher expiration date', 400);
    }
    if (parsedExpiry.getTime() < Date.now()) {
      throw new ApiError('Voucher expiration date cannot be in the past', 400);
    }
    expiresAt = parsedExpiry;
  }
  const batchLabel = input.batchLabel?.trim() || null;
  const prefix = input.prefix?.trim() || 'SHWE';

  const codes = new Set<string>();
  while (codes.size < input.quantity) {
    codes.add(generateVoucherCodeString(prefix, planCode));
  }
  const codeList = Array.from(codes);

  const created = await prisma.$transaction(async (tx) => {
    const inserted = [];
    for (const initialCode of codeList) {
      let candidate = initialCode;
      let row = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          row = await tx.voucherCode.create({
            data: {
              code: candidate,
              planCode,
              durationDays: input.durationDays,
              maxUses: input.maxUses,
              expiresAt,
              batchLabel,
              isActive: true,
              createdByUserId: actorUserId,
            },
          });
          break;
        } catch (err) {
          if (isUniqueConstraintError(err) && attempt < 4) {
            candidate = generateVoucherCodeString(prefix, planCode);
            continue;
          }
          throw err;
        }
      }
      if (!row) {
        throw new ApiError('Failed to generate unique voucher code', 500);
      }
      inserted.push(row);
    }

    await logPlatformAudit(
      {
        actorUserId,
        action: 'VOUCHER_CREATED',
        summary: `Generated ${inserted.length} voucher(s) for ${planCode} (${input.durationDays}d)${batchLabel ? ` [Batch: ${batchLabel}]` : ''}`,
        metadata: {
          planCode,
          durationDays: input.durationDays,
          quantity: inserted.length,
          maxUses: input.maxUses,
          batchLabel,
          codes: inserted.map((v) => v.code),
        },
      },
      tx
    );

    return inserted;
  });

  return {
    count: created.length,
    codes: created.map((v) => ({
      id: v.id,
      code: v.code,
      planCode: v.planCode,
      durationDays: v.durationDays,
      maxUses: v.maxUses,
      expiresAt: v.expiresAt?.toISOString() ?? null,
      batchLabel: v.batchLabel,
    })),
  };
}

export async function setAdminVoucherActive(
  voucherId: string,
  isActive: boolean,
  actorUserId: string
) {
  const existing = await prisma.voucherCode.findUnique({ where: { id: voucherId } });
  if (!existing) {
    throw new ApiError('Voucher not found', 404);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.voucherCode.update({
      where: { id: existing.id },
      data: { isActive },
    });

    await logPlatformAudit(
      {
        actorUserId,
        action: isActive ? 'VOUCHER_ACTIVATED' : 'VOUCHER_DEACTIVATED',
        summary: `${isActive ? 'Activated' : 'Deactivated'} voucher ${existing.code}`,
        metadata: { voucherId: existing.id, code: existing.code, isActive },
      },
      tx
    );

    return row;
  });

  return { id: updated.id, code: updated.code, isActive: updated.isActive };
}
