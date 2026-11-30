import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { handleApiError } from '@/lib/apiAuth';
import { evaluateLifecycleTransition, getPlatformConfig } from '@/lib/plans';
import { pruneExpiredRateLimits } from '@/lib/rateLimit';
import { isValidCronBearerToken } from '@/services/authTokenService';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!isValidCronBearerToken(authHeader, process.env.CRON_SECRET)) {
      return NextResponse.json({ error: 'Unauthorized cron request' }, { status: 401 });
    }

    const now = new Date();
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

        // Optimistic concurrency guard: only transition if subscription state & dates
        // haven't been updated concurrently by a payment approval, voucher, or Super Admin (H-12)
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

    // Prune expired / consumed OTP tokens older than 24h & expired rate-limit buckets (M-8)
    const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const [prunedTokens, prunedRateLimits] = await Promise.all([
      prisma.verificationToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: cutoff24h } },
            { consumedAt: { lt: cutoff24h } },
          ],
        },
      }),
      pruneExpiredRateLimits(now),
    ]);

    return NextResponse.json({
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
    });
  } catch (error) {
    return handleApiError(error, 'Subscription lifecycle cron failed');
  }
}
