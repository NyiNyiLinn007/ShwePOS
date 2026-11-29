import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { toNumber } from '@/lib/number';
import {
  computeNextSubscriptionPeriod,
  getAllPlanConfigs,
  getPlanConfig,
  getPlatformConfig,
  getStoreUsageSummary,
} from '@/lib/plans';
import { getMyanmarDateCompact } from '@/lib/utils';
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

function generateSubscriptionInvoiceNumber(now = new Date()): string {
  const dateCompact = getMyanmarDateCompact(now);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  return `SUB-${dateCompact}-${rand}`;
}

export async function getStoreBillingSummary(user: AuthUser) {
  const [usage, publicPlans, platform, requests, invoices] = await Promise.all([
    getStoreUsageSummary({
      storeId: user.storeId,
      ownerUserId: user.store.isOwner ? user.id : undefined,
      planQuotas: user.store.planQuotas,
    }),
    getAllPlanConfigs({ publicOnly: true }),
    getPlatformConfig(),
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
    },
    usage,
    plans: publicPlans,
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
      targetPlanCode: r.targetPlanCode,
      billingCycle: r.billingCycle,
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
      planCode: inv.planCode,
      billingCycle: inv.billingCycle,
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
  const targetPlanCode = input.targetPlanCode.trim().toUpperCase();
  if (targetPlanCode === 'FREE') {
    throw new ApiError('No payment is required for the Free plan', 400);
  }

  const targetPlan = await getPlanConfig(targetPlanCode);
  if (!targetPlan || !targetPlan.isActive) {
    throw new ApiError(`Plan '${targetPlanCode}' is not available`, 400);
  }

  const expectedAmount =
    input.billingCycle === 'YEARLY' ? targetPlan.yearlyPriceMmk : targetPlan.monthlyPriceMmk;
  if (expectedAmount <= 0) {
    throw new ApiError('Selected plan does not have a valid price configured', 400);
  }

  const normalizedRef = input.transactionRef.trim().toUpperCase();

  // Anti-fraud check: unique (paymentProvider, transactionRef) across the entire platform
  const duplicateRef = await prisma.subscriptionRequest.findUnique({
    where: {
      paymentProvider_transactionRef: {
        paymentProvider: input.paymentProvider,
        transactionRef: normalizedRef,
      },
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

  const pendingCount = await prisma.subscriptionRequest.count({
    where: { storeId: user.storeId, status: 'PENDING' },
  });
  if (pendingCount >= 2) {
    throw new ApiError(
      'You already have pending payment requests under review. Please wait for approval.',
      409,
      'TOO_MANY_PENDING_REQUESTS'
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const req = await tx.subscriptionRequest.create({
      data: {
        storeId: user.storeId,
        submittedByUserId: user.id,
        targetPlanCode,
        billingCycle: input.billingCycle,
        amountMmk: expectedAmount,
        paymentProvider: input.paymentProvider,
        transactionRef: normalizedRef,
        payerPhone: input.payerPhone?.trim() || null,
        slipImage: input.slipImage?.trim() || null,
        notes: input.notes?.trim() || null,
        status: 'PENDING',
      },
    });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'SUBSCRIPTION_SLIP_SUBMITTED',
        entityType: 'SUBSCRIPTION',
        entityId: req.id,
        summary: `Submitted ${input.paymentProvider} slip (${normalizedRef}) for ${targetPlanCode} (${input.billingCycle}) — ${expectedAmount} MMK`,
        metadata: {
          targetPlanCode,
          billingCycle: input.billingCycle,
          amountMmk: expectedAmount,
          paymentProvider: input.paymentProvider,
          transactionRef: normalizedRef,
        },
      },
      tx
    );

    return req;
  });

  return {
    id: created.id,
    targetPlanCode: created.targetPlanCode,
    billingCycle: created.billingCycle,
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
      select: { code: true, nameEn: true, isActive: true },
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
        planCode: true,
        subscriptionStatus: true,
        currentPeriodEnd: true,
      },
    });

    const { periodStart, periodEnd } = computeNextSubscriptionPeriod({
      currentPlanCode: store.planCode,
      currentStatus: store.subscriptionStatus,
      currentPeriodEnd: store.currentPeriodEnd,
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
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceEndsAt: null,
        isActive: true,
        suspendedReason: null,
      },
    });

    const invoice = await tx.subscriptionInvoice.create({
      data: {
        invoiceNumber: generateSubscriptionInvoiceNumber(now),
        storeId: store.id,
        planCode: voucher.planCode,
        billingCycle: 'VOUCHER',
        amountMmk: 0,
        sourceType: 'VOUCHER',
        sourceRefId: voucher.id,
        periodStart,
        periodEnd,
      },
    });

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

  const [total, pendingCount, items] = await Promise.all([
    prisma.subscriptionRequest.count({ where }),
    prisma.subscriptionRequest.count({ where: { status: 'PENDING' } }),
    prisma.subscriptionRequest.findMany({
      where,
      skip: (page - 1) * limit,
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
          },
        },
        submittedBy: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  return {
    pendingCount,
    requests: items.map((r) => ({
      id: r.id,
      storeId: r.storeId,
      storeName: r.store.name,
      storeSlug: r.store.slug,
      currentPlanCode: r.store.planCode,
      targetPlanCode: r.targetPlanCode,
      billingCycle: r.billingCycle,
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
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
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

    // APPROVE
    const durationDays = req.billingCycle === 'YEARLY' ? 365 : 30;
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${req.storeId} FOR UPDATE`;

    const { periodStart, periodEnd } = computeNextSubscriptionPeriod({
      currentPlanCode: req.store.planCode,
      currentStatus: req.store.subscriptionStatus,
      currentPeriodEnd: req.store.currentPeriodEnd,
      targetPlanCode: req.targetPlanCode,
      durationDays,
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
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceEndsAt: null,
        isActive: true,
        suspendedReason: null,
      },
    });

    const invoice = await tx.subscriptionInvoice.create({
      data: {
        invoiceNumber: generateSubscriptionInvoiceNumber(now),
        storeId: req.storeId,
        planCode: req.targetPlanCode,
        billingCycle: req.billingCycle,
        amountMmk: req.amountMmk,
        sourceType: 'SLIP_APPROVAL',
        sourceRefId: req.id,
        periodStart,
        periodEnd,
      },
    });

    await logPlatformAudit(
      {
        actorUserId,
        action: 'SLIP_APPROVED',
        targetStoreId: req.storeId,
        summary: `Approved ${req.paymentProvider} slip (${req.transactionRef}) — activated ${req.targetPlanCode} (${req.billingCycle}) for "${req.store.name}"`,
        metadata: {
          requestId: req.id,
          invoiceNumber: invoice.invoiceNumber,
          targetPlanCode: req.targetPlanCode,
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

  const [total, rows] = await Promise.all([
    prisma.voucherCode.count({ where }),
    prisma.voucherCode.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        redeemedByStore: { select: { id: true, name: true, slug: true } },
        createdBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return {
    vouchers: rows.map((v) => ({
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
      createdByName: v.createdBy?.name ?? '—',
      createdAt: v.createdAt.toISOString(),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function generateAdminVouchers(
  input: GenerateVouchersInput,
  actorUserId: string
) {
  const planCode = input.planCode.trim().toUpperCase();
  if (planCode === 'FREE') {
    throw new ApiError('Vouchers must target a paid plan (PRO or BUSINESS)', 400);
  }
  const plan = await prisma.planConfig.findUnique({
    where: { code: planCode },
    select: { code: true },
  });
  if (!plan) {
    throw new ApiError(`Plan '${planCode}' not found`, 400);
  }

  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  const batchLabel = input.batchLabel?.trim() || null;
  const prefix = input.prefix?.trim() || 'SHWE';

  const codes = new Set<string>();
  while (codes.size < input.quantity) {
    codes.add(generateVoucherCodeString(prefix, planCode));
  }
  const codeList = Array.from(codes);

  const created = await prisma.$transaction(async (tx) => {
    const inserted = [];
    for (const code of codeList) {
      const row = await tx.voucherCode.create({
        data: {
          code,
          planCode,
          durationDays: input.durationDays,
          maxUses: input.maxUses,
          expiresAt,
          batchLabel,
          isActive: true,
          createdByUserId: actorUserId,
        },
      });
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
          codes: codeList,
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
