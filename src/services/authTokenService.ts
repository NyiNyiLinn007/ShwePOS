import crypto from 'node:crypto';
import prisma from '@/lib/prisma';
import { ApiError } from '@/lib/apiAuth';
import {
  buildOtpEmailTemplate,
  maskEmailAddress,
  resolveEmailProvider,
  sendEmail,
} from '@/lib/mailer';
import { consumeRateLimit, normalizeRateLimitPart } from '@/lib/rateLimit';

export type VerificationPurpose = 'EMAIL_VERIFY' | 'PASSWORD_RESET';

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function resolveOtpPepper(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (secret && secret.trim().length > 0) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new ApiError('Authentication secret is not configured on the server.', 500);
  }
  return 'shwepos-otp-pepper';
}

export function hashOtpToken(
  email: string,
  purpose: VerificationPurpose,
  code: string,
  pepper = resolveOtpPepper()
): string {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedCode = code.trim();
  return crypto
    .createHash('sha256')
    .update(`${pepper}:${purpose}:${normalizedEmail}:${normalizedCode}`)
    .digest('hex');
}

export function timingSafeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Timing-safe Bearer secret check for scheduled cron endpoints (/api/cron/*).
 */
export function isValidCronBearerToken(
  authHeader: string | null,
  expectedSecret: string | undefined
): boolean {
  const secret = expectedSecret?.trim();
  if (!secret || !authHeader) return false;
  const prefix = 'Bearer ';
  if (!authHeader.startsWith(prefix)) return false;
  const token = authHeader.slice(prefix.length).trim();
  if (!token) return false;
  return timingSafeHashEqual(token, secret);
}

export async function issueVerificationOtp(params: {
  email: string;
  purpose: VerificationPurpose;
  recipientName?: string | null;
  clientIp: string;
  skipCooldown?: boolean;
  skipRateLimit?: boolean;
  suppressCooldownError?: boolean;
}): Promise<{
  maskedEmail: string;
  expiresInMinutes: number;
  cooldownSeconds: number;
  devCode?: string;
}> {
  const email = normalizeRateLimitPart(params.email);
  const {
    purpose,
    recipientName,
    clientIp,
    skipCooldown = false,
    skipRateLimit = false,
    suppressCooldownError = false,
  } = params;

  if (!skipRateLimit) {
    const [ipLimit, emailLimit] = await Promise.all([
      clientIp !== 'unknown'
        ? consumeRateLimit(`otp:ip:${purpose}:${clientIp}`, {
            limit: 15,
            windowMs: 60 * 60 * 1000,
          })
        : Promise.resolve({ allowed: true, retryAfterSeconds: 0 }),
      consumeRateLimit(`otp:email:${purpose}:${email}`, {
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
  }

  const now = new Date();
  if (!skipCooldown) {
    const latest = await prisma.verificationToken.findFirst({
      where: { email, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (latest) {
      const elapsedSec = Math.floor((now.getTime() - latest.createdAt.getTime()) / 1000);
      if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
        const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
        if (suppressCooldownError) {
          return {
            maskedEmail: maskEmailAddress(email),
            expiresInMinutes: OTP_EXPIRY_MINUTES,
            cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
          };
        }
        throw new ApiError(
          `Please wait ${waitSec} second(s) before requesting a new verification code.`,
          429,
          'OTP_COOLDOWN',
          { retryAfterSeconds: waitSec }
        );
      }
    }
  }

  const code = generateSixDigitOtp();
  const tokenHash = hashOtpToken(email, purpose, code);
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

  const createdToken = await prisma.$transaction(async (tx) => {
    await tx.verificationToken.updateMany({
      where: { email, purpose, consumedAt: null },
      data: { consumedAt: now },
    });
    return tx.verificationToken.create({
      data: {
        email,
        purpose,
        tokenHash,
        attempts: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        expiresAt,
      },
      select: { id: true },
    });
  });

  const template = buildOtpEmailTemplate({
    purpose,
    code,
    recipientName,
    expiryMinutes: OTP_EXPIRY_MINUTES,
  });

  try {
    await sendEmail({
      to: email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  } catch (err) {
    // Roll back the undelivered token so transient SMTP failures do not trigger a 60s silent cooldown (M-4)
    await prisma.verificationToken.deleteMany({ where: { id: createdToken.id } }).catch(() => {});
    console.error(`[AuthToken] Failed to send ${purpose} email to ${maskEmailAddress(email)}:`, err);
    throw new ApiError(
      'Unable to deliver verification email right now. Please try again shortly or contact support.',
      502,
      'EMAIL_DELIVERY_FAILED'
    );
  }

  const isDevExposureAllowed =
    process.env.NODE_ENV !== 'production' && resolveEmailProvider() === 'dev';

  return {
    maskedEmail: maskEmailAddress(email),
    expiresInMinutes: OTP_EXPIRY_MINUTES,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    ...(isDevExposureAllowed ? { devCode: code } : {}),
  };
}

export async function verifyAndConsumeOtp(params: {
  email: string;
  purpose: VerificationPurpose;
  code: string;
  clientIp: string;
}): Promise<void> {
  const email = normalizeRateLimitPart(params.email);
  const { purpose, code, clientIp } = params;

  const [ipEmailLimit, emailOnlyLimit] = await Promise.all([
    consumeRateLimit(`otp-verify:${purpose}:${clientIp}:${email}`, {
      limit: 15,
      windowMs: 15 * 60 * 1000,
    }),
    consumeRateLimit(`otp-verify:email:${purpose}:${email}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    }),
  ]);
  if (!ipEmailLimit.allowed || !emailOnlyLimit.allowed) {
    throw new ApiError(
      'Too many verification attempts. Please request a new code later.',
      429,
      'RATE_LIMITED'
    );
  }

  const now = new Date();
  const expectedHash = hashOtpToken(email, purpose, code);

  // Serialize concurrent OTP verification attempts with a row-level FOR UPDATE lock
  const result = await prisma.$transaction(async (tx) => {
    const candidate = await tx.verificationToken.findFirst({
      where: {
        email,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });

    if (!candidate) {
      return { ok: false as const, error: new ApiError('Invalid or expired verification code. Please request a new code.', 400, 'OTP_INVALID') };
    }

    await tx.$executeRaw`SELECT 1 FROM "VerificationToken" WHERE "id" = ${candidate.id} FOR UPDATE`;
    const activeToken = await tx.verificationToken.findUnique({
      where: { id: candidate.id },
    });

    if (!activeToken || activeToken.consumedAt !== null) {
      return { ok: false as const, error: new ApiError('Verification code has already been used.', 400, 'OTP_INVALID') };
    }

    if (activeToken.expiresAt.getTime() < now.getTime()) {
      await tx.verificationToken.update({
        where: { id: activeToken.id },
        data: { consumedAt: now },
      });
      return { ok: false as const, error: new ApiError('This verification code has expired. Please request a new code.', 400, 'OTP_EXPIRED') };
    }

    if (activeToken.attempts >= activeToken.maxAttempts) {
      await tx.verificationToken.update({
        where: { id: activeToken.id },
        data: { consumedAt: now },
      });
      return { ok: false as const, error: new ApiError('Maximum verification attempts exceeded. Please request a new code.', 400, 'OTP_ATTEMPTS_EXCEEDED') };
    }

    const matches = timingSafeHashEqual(activeToken.tokenHash, expectedHash);
    if (!matches) {
      const nextAttempts = activeToken.attempts + 1;
      await tx.verificationToken.update({
        where: { id: activeToken.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= activeToken.maxAttempts ? { consumedAt: now } : {}),
        },
      });
      const remaining = Math.max(0, activeToken.maxAttempts - nextAttempts);
      return {
        ok: false as const,
        error: new ApiError(
          remaining > 0
            ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
            : 'Maximum verification attempts exceeded. Please request a new code.',
          400,
          remaining > 0 ? 'OTP_INVALID' : 'OTP_ATTEMPTS_EXCEEDED'
        ),
      };
    }

    await tx.verificationToken.update({
      where: { id: activeToken.id },
      data: { consumedAt: now },
    });
    return { ok: true as const };
  });

  if (!result.ok) {
    throw result.error;
  }
}
