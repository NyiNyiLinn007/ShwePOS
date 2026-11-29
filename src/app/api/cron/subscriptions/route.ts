import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { handleApiError } from '@/lib/apiAuth';
import { evaluateLifecycleTransition, getPlatformConfig } from '@/lib/plans';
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

    for (const store of candidateStores) {
      const transition = evaluateLifecycleTransition(store, platform.gracePeriodDays, now);
      if (!transition.changed) continue;

      await prisma.store.update({
        where: { id: store.id },
        data: {
          planCode: transition.nextPlanCode,
          subscriptionStatus: transition.nextStatus,
          graceEndsAt: transition.nextGraceEndsAt,
        },
      });

      if (transition.reason === 'TRIAL_EXPIRED') trialsExpired += 1;
      else if (transition.reason === 'ENTERED_GRACE') enteredGrace += 1;
      else if (transition.reason === 'GRACE_EXPIRED') downgradedToFree += 1;
    }

    // Prune expired / consumed OTP tokens older than 24h
    const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const prunedTokens = await prisma.verificationToken.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: cutoff24h } },
          { consumedAt: { lt: cutoff24h } },
        ],
      },
    });

    return NextResponse.json({
      ok: true,
      ranAt: now.toISOString(),
      checkedStores: candidateStores.length,
      trialsExpired,
      enteredGrace,
      downgradedToFree,
      prunedVerificationTokens: prunedTokens.count,
    });
  } catch (error) {
    return handleApiError(error, 'Subscription lifecycle cron failed');
  }
}
