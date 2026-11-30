import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import { buildDefaultStoreRolesSeed } from '@/lib/permissions';
import { getPlanConfig, getPlatformConfig } from '@/lib/planCache';
import { slugifyStoreName } from '@/lib/tenantContext';
import { consumeRateLimit, normalizeRateLimitPart } from '@/lib/rateLimit';
import { maskEmailAddress } from '@/lib/mailer';
import { issueVerificationOtp, verifyAndConsumeOtp } from '@/services/authTokenService';
import type { RegisterAccountInput } from '@/lib/validations';

export async function registerSelfServiceAccount(
  input: RegisterAccountInput,
  clientIp: string
) {
  const platform = await getPlatformConfig();
  if (platform.maintenanceMode) {
    throw new ApiError(
      'ShwePOS is currently undergoing scheduled maintenance. New signups are temporarily paused.',
      503,
      'MAINTENANCE_MODE'
    );
  }
  if (!platform.allowSelfRegistration) {
    throw new ApiError(
      'Public registration is currently paused by the platform administrator.',
      403,
      'REGISTRATION_DISABLED'
    );
  }

  const ipLimit = await consumeRateLimit(`register:ip:${clientIp}`, {
    limit: 6,
    windowMs: 60 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    throw new ApiError(
      'Too many registration attempts from this network. Please try again later.',
      429,
      'RATE_LIMITED'
    );
  }

  const email = normalizeRateLimitPart(input.email);
  const fullName = input.name.trim();
  const shopName = input.shopName.trim();
  const businessType = input.businessType || 'RETAIL';
  const phone = input.phone?.trim() || null;
  const hashedPassword = await bcrypt.hash(input.password, 10);

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerifiedAt: true },
  });

  if (existingUser) {
    if (existingUser.emailVerifiedAt) {
      throw new ApiError(
        'An account with this email already exists. Please sign in instead.',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }
    // Never overwrite password, isActive, or Store fields of an existing unverified account
    // from an unauthenticated registration call (prevents pre-account takeover & trial resets).
    throw new ApiError(
      'An unverified account with this email already exists. Please verify your email with your OTP code or use Forgot Password.',
      409,
      'EMAIL_PENDING_VERIFICATION'
    );
  }

  const trialPlanCodeCandidate = platform.defaultTrialPlanCode || 'PRO';
  const trialPlanRow = await getPlanConfig(trialPlanCodeCandidate);
  const trialDays = Math.max(0, platform.defaultTrialDays);
  const now = new Date();
  const hasTrial = Boolean(
    trialPlanRow &&
      trialPlanRow.isActive &&
      trialPlanRow.code !== 'FREE' &&
      trialDays > 0
  );
  // CRITICAL: If trialDays === 0 or trial plan is inactive, assign FREE (never lifetime paid plan)
  const assignedPlanCode = hasTrial && trialPlanRow ? trialPlanRow.code : 'FREE';
  const trialEndsAt = hasTrial ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null;
  const requireEmailVerification = platform.requireEmailVerification;

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: fullName,
        email,
        password: hashedPassword,
        role: 'ADMIN',
        phone,
        isActive: true,
        isPlatformAdmin: false,
        emailVerifiedAt: requireEmailVerification ? null : now,
      },
    });

    let store: { id: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidateSlug = slugifyStoreName(shopName);
      try {
        store = await tx.store.create({
          data: {
            name: shopName,
            slug: candidateSlug,
            businessType,
            phone,
            planCode: assignedPlanCode,
            subscriptionStatus: hasTrial ? 'TRIALING' : 'ACTIVE',
            trialEndsAt,
            onboardingCompleted: false,
            hasDemoData: false,
            isActive: true,
          },
          select: { id: true },
        });
        break;
      } catch (err) {
        const isUniqueClash =
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: string }).code === 'P2002';
        if (isUniqueClash && attempt < 4) continue;
        throw err;
      }
    }
    if (!store) {
      throw new ApiError('Failed to allocate a unique store slug', 500);
    }

    await tx.settings.create({
      data: {
        storeId: store.id,
        businessName: shopName,
        businessNameMm: shopName,
        phone,
        taxRate: 0,
        currencySymbol: 'K',
      },
    });

    const roleSeeds = buildDefaultStoreRolesSeed(store.id);
    let ownerRoleId = '';
    for (const seed of roleSeeds) {
      const createdRole = await tx.storeRole.create({
        data: {
          storeId: seed.storeId,
          name: seed.name,
          description: seed.description,
          systemKey: seed.systemKey,
          permissions: seed.permissions as unknown as object,
        },
      });
      if (seed.systemKey === 'OWNER') {
        ownerRoleId = createdRole.id;
      }
    }

    await tx.storeMember.create({
      data: {
        storeId: store.id,
        userId: user.id,
        storeRoleId: ownerRoleId,
        isOwner: true,
        isActive: true,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { defaultStoreId: store.id },
    });
  });

  let otpResult:
    | { maskedEmail: string; expiresInMinutes: number; cooldownSeconds: number; devCode?: string }
    | null = null;

  if (requireEmailVerification) {
    otpResult = await issueVerificationOtp({
      email,
      purpose: 'EMAIL_VERIFY',
      recipientName: fullName,
      clientIp,
      skipCooldown: true,
    });
  }

  return {
    requiresVerification: requireEmailVerification,
    email,
    maskedEmail: otpResult?.maskedEmail ?? maskEmailAddress(email),
    trialPlanCode: assignedPlanCode,
    trialDays: hasTrial ? trialDays : 0,
    ...(otpResult?.devCode ? { devCode: otpResult.devCode } : {}),
  };
}

export async function verifyAccountEmail(params: {
  email: string;
  code: string;
  clientIp: string;
}) {
  const email = normalizeRateLimitPart(params.email);
  await verifyAndConsumeOtp({
    email,
    purpose: 'EMAIL_VERIFY',
    code: params.code,
    clientIp: params.clientIp,
  });

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerifiedAt: true },
  });
  if (!user) {
    throw new ApiError('Account not found', 404);
  }

  if (!user.emailVerifiedAt) {
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
  }

  return { verified: true, email };
}

export async function resendVerificationOtp(params: {
  email: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET';
  clientIp: string;
}) {
  const email = normalizeRateLimitPart(params.email);

  // Enforce IP & email rate limits unconditionally BEFORE querying DB (prevents enumeration & lookup amplification)
  const [ipLimit, emailLimit] = await Promise.all([
    consumeRateLimit(`otp:ip:${params.purpose}:${params.clientIp}`, {
      limit: 15,
      windowMs: 60 * 60 * 1000,
    }),
    consumeRateLimit(`otp:email:${params.purpose}:${email}`, {
      limit: 6,
      windowMs: 60 * 60 * 1000,
    }),
  ]);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    throw new ApiError(
      'Too many verification requests. Please wait before requesting another code.',
      429,
      'RATE_LIMITED'
    );
  }

  const genericResponse = {
    sent: true,
    maskedEmail: maskEmailAddress(email),
    cooldownSeconds: 60,
  };

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, isActive: true, emailVerifiedAt: true },
  });

  // Always return identical generic success to prevent email enumeration
  if (!user || !user.isActive) {
    return genericResponse;
  }

  if (params.purpose === 'EMAIL_VERIFY' && user.emailVerifiedAt) {
    return genericResponse;
  }

  const res = await issueVerificationOtp({
    email,
    purpose: params.purpose,
    recipientName: user.name,
    clientIp: params.clientIp,
    skipRateLimit: true,
    suppressCooldownError: true,
  });

  return {
    sent: true,
    maskedEmail: res.maskedEmail,
    cooldownSeconds: res.cooldownSeconds,
    ...(res.devCode ? { devCode: res.devCode } : {}),
  };
}

export async function requestPasswordResetOtp(params: {
  email: string;
  clientIp: string;
}) {
  return resendVerificationOtp({
    email: params.email,
    purpose: 'PASSWORD_RESET',
    clientIp: params.clientIp,
  });
}

export async function completePasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
  clientIp: string;
}) {
  const email = normalizeRateLimitPart(params.email);
  await verifyAndConsumeOtp({
    email,
    purpose: 'PASSWORD_RESET',
    code: params.code,
    clientIp: params.clientIp,
  });

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true, emailVerifiedAt: true },
  });
  if (!user || !user.isActive) {
    throw new ApiError('Unable to reset password for this account', 400);
  }

  const hashedPassword = await bcrypt.hash(params.newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      sessionVersion: { increment: 1 },
      ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
    },
  });

  return { reset: true, email };
}
