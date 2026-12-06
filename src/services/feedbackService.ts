import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { ApiError, type AuthUser } from '@/lib/apiAuth';
import { consumeRateLimit, normalizeRateLimitPart } from '@/lib/rateLimit';
import { logAudit } from '@/services/auditService';
import { logPlatformAudit } from '@/services/platformAdminService';
import type {
  CreateStoreFeedbackInput,
  ReplyStoreFeedbackInput,
} from '@/lib/validations';

export interface StoreFeedbackDTO {
  id: string;
  storeId: string;
  category: string;
  rating: number | null;
  subject: string;
  message: string;
  contactPhone: string | null;
  screenshot: string | null;
  status: string;
  adminReply: string | null;
  repliedByName: string | null;
  repliedAt: string | null;
  createdAt: string;
  submittedByName: string;
}

export interface AdminFeedbackDTO extends StoreFeedbackDTO {
  storeName: string;
  storeSlug: string;
  storePlanCode: string;
  submittedByEmail: string;
}

function assertStoreOwnerOrPlatformAdmin(user: AuthUser) {
  if (!user.store.isOwner && !user.isPlatformAdmin) {
    throw new ApiError(
      'Only store owners can submit or view software feedback',
      403,
      'OWNER_ONLY'
    );
  }
}

export async function listStoreFeedbacks(user: AuthUser): Promise<StoreFeedbackDTO[]> {
  assertStoreOwnerOrPlatformAdmin(user);

  const rows = await prisma.storeFeedback.findMany({
    where: { storeId: user.storeId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      user: { select: { name: true } },
      repliedBy: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    storeId: row.storeId,
    category: row.category,
    rating: row.rating,
    subject: row.subject,
    message: row.message,
    contactPhone: row.contactPhone,
    screenshot: row.screenshot,
    status: row.status,
    adminReply: row.adminReply,
    repliedByName: row.repliedBy?.name ?? null,
    repliedAt: row.repliedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    submittedByName: row.user.name,
  }));
}

export async function createStoreFeedback(
  input: CreateStoreFeedbackInput,
  user: AuthUser
): Promise<StoreFeedbackDTO> {
  assertStoreOwnerOrPlatformAdmin(user);

  const rateKey = `feedback:store:${normalizeRateLimitPart(user.storeId)}`;
  const rate = await consumeRateLimit(rateKey, {
    limit: 10,
    windowMs: 60 * 60 * 1000, // 10 submissions per hour per store
  });
  if (!rate.allowed) {
    throw new ApiError(
      `Too many feedback submissions. Please try again in ${Math.max(1, Math.ceil(rate.retryAfterSeconds / 60))} minute(s).`,
      429,
      'RATE_LIMITED'
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.storeFeedback.create({
      data: {
        storeId: user.storeId,
        userId: user.id,
        category: input.category,
        rating: input.rating ?? null,
        subject: input.subject.trim(),
        message: input.message.trim(),
        contactPhone: input.contactPhone?.trim() || null,
        screenshot: input.screenshot?.trim() || null,
        status: 'NEW',
      },
      include: {
        user: { select: { name: true } },
      },
    });

    await logAudit(
      {
        storeId: user.storeId,
        userId: user.id,
        action: 'FEEDBACK_SUBMITTED',
        entityType: 'FEEDBACK',
        entityId: row.id,
        summary: `Submitted ${row.category} feedback: "${row.subject}"`,
        metadata: {
          category: row.category,
          rating: row.rating,
          hasScreenshot: Boolean(row.screenshot),
        },
      },
      tx
    );

    return row;
  });

  return {
    id: created.id,
    storeId: created.storeId,
    category: created.category,
    rating: created.rating,
    subject: created.subject,
    message: created.message,
    contactPhone: created.contactPhone,
    screenshot: created.screenshot,
    status: created.status,
    adminReply: created.adminReply,
    repliedByName: null,
    repliedAt: null,
    createdAt: created.createdAt.toISOString(),
    submittedByName: created.user.name,
  };
}

export async function listAdminFeedbacks(params: {
  status?: string | null;
  category?: string | null;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 25));
  const status = params.status?.trim().toUpperCase() || 'ALL';
  const category = params.category?.trim().toUpperCase() || 'ALL';

  const where: Prisma.StoreFeedbackWhereInput = {};
  if (status !== 'ALL') where.status = status;
  if (category !== 'ALL') where.category = category;

  const [total, newCount] = await Promise.all([
    prisma.storeFeedback.count({ where }),
    prisma.storeFeedback.count({ where: { status: 'NEW' } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);

  const rows = await prisma.storeFeedback.findMany({
    where,
    skip: (safePage - 1) * limit,
    take: limit,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      store: { select: { id: true, name: true, slug: true, planCode: true } },
      user: { select: { name: true, email: true } },
      repliedBy: { select: { name: true } },
    },
  });

  const items: AdminFeedbackDTO[] = rows.map((row) => ({
    id: row.id,
    storeId: row.storeId,
    storeName: row.store.name,
    storeSlug: row.store.slug,
    storePlanCode: row.store.planCode,
    category: row.category,
    rating: row.rating,
    subject: row.subject,
    message: row.message,
    contactPhone: row.contactPhone,
    screenshot: row.screenshot,
    status: row.status,
    adminReply: row.adminReply,
    repliedByName: row.repliedBy?.name ?? null,
    repliedAt: row.repliedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    submittedByName: row.user.name,
    submittedByEmail: row.user.email,
  }));

  return {
    newCount,
    items,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
    },
  };
}

export async function replyToStoreFeedback(
  feedbackId: string,
  input: ReplyStoreFeedbackInput,
  actorUserId: string
): Promise<AdminFeedbackDTO> {
  const now = new Date();
  const replyText = input.adminReply?.trim() || null;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.storeFeedback.findUnique({
      where: { id: feedbackId },
      include: {
        store: { select: { id: true, name: true, slug: true, planCode: true } },
        user: { select: { name: true, email: true } },
      },
    });
    if (!existing) {
      throw new ApiError('Feedback entry not found', 404);
    }

    const row = await tx.storeFeedback.update({
      where: { id: feedbackId },
      data: {
        status: input.status,
        adminReply: replyText,
        repliedByUserId: replyText ? actorUserId : existing.repliedByUserId,
        repliedAt: replyText ? now : existing.repliedAt,
      },
      include: {
        store: { select: { id: true, name: true, slug: true, planCode: true } },
        user: { select: { name: true, email: true } },
        repliedBy: { select: { name: true } },
      },
    });

    await logPlatformAudit(
      {
        actorUserId,
        action: 'FEEDBACK_UPDATED',
        targetStoreId: row.storeId,
        summary: `Updated feedback "${row.subject}" from "${row.store.name}" -> ${row.status}`,
        metadata: {
          feedbackId: row.id,
          status: row.status,
          hasReply: Boolean(replyText),
        },
      },
      tx
    );

    return row;
  });

  return {
    id: updated.id,
    storeId: updated.storeId,
    storeName: updated.store.name,
    storeSlug: updated.store.slug,
    storePlanCode: updated.store.planCode,
    category: updated.category,
    rating: updated.rating,
    subject: updated.subject,
    message: updated.message,
    contactPhone: updated.contactPhone,
    screenshot: updated.screenshot,
    status: updated.status,
    adminReply: updated.adminReply,
    repliedByName: updated.repliedBy?.name ?? null,
    repliedAt: updated.repliedAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
    submittedByName: updated.user.name,
    submittedByEmail: updated.user.email,
  };
}
