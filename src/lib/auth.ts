/**
 * Full NextAuth configuration WITH Prisma + bcrypt.
 * Used by API routes and server components (NOT Edge/middleware).
 */
import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { compare } from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { authConfig } from '@/lib/auth.config';
import { getPlatformConfig } from '@/lib/planCache';
import { loginCredentialsSchema } from '@/lib/validations';

class EmailNotVerifiedError extends CredentialsSignin {
  code = 'EMAIL_NOT_VERIFIED';
}

class StoreSuspendedError extends CredentialsSignin {
  code = 'STORE_SUSPENDED';
}
import {
  consumeRateLimit,
  getClientIp,
  normalizeRateLimitPart,
  resetRateLimit,
} from '@/lib/rateLimit';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_EMAIL_LIMIT = 10;
const LOGIN_IP_LIMIT = 40;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        force: { label: 'Force', type: 'text' },
      },
      async authorize(credentials, request) {
        const parsed = loginCredentialsSchema.safeParse({
          email: credentials?.email,
          password: credentials?.password,
        });
        if (!parsed.success) {
          return null;
        }

        const email = normalizeRateLimitPart(parsed.data.email);
        const password = parsed.data.password;
        const clientIp = request?.headers ? getClientIp(request.headers) : 'unknown';

        // Per-IP quota blocks credential stuffing/password spraying across emails,
        // while composite IP+email quota prevents attackers from locking out an
        // admin logging in from a different network/store IP.
        const ipKey = `login:ip:${clientIp}`;
        const ipEmailKey = `login:ip-email:${clientIp}:${email}`;
        const [ipLimit, ipEmailLimit] = await Promise.all([
          consumeRateLimit(ipKey, {
            limit: LOGIN_IP_LIMIT,
            windowMs: LOGIN_WINDOW_MS,
          }),
          consumeRateLimit(ipEmailKey, {
            limit: LOGIN_IP_EMAIL_LIMIT,
            windowMs: LOGIN_WINDOW_MS,
          }),
        ]);

        if (!ipLimit.allowed || !ipEmailLimit.allowed) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: {
            storeMemberships: {
              where: { isActive: true, store: { isActive: true } },
              orderBy: [{ isOwner: 'desc' }, { joinedAt: 'asc' }],
              take: 5,
              select: { storeId: true },
            },
          },
        });

        if (!user || !user.isActive) {
          return null;
        }

        const isPasswordValid = await compare(password, user.password);

        if (!isPasswordValid) {
          return null;
        }

        // Enforce email OTP verification after password check (prevents email enumeration)
        const platformConfig = await getPlatformConfig();
        if (platformConfig.requireEmailVerification && !user.emailVerifiedAt) {
          throw new EmailNotVerifiedError();
        }

        const resolvedStoreId =
          user.storeMemberships.find((m) => m.storeId === user.defaultStoreId)?.storeId ??
          user.storeMemberships[0]?.storeId ??
          null;

        if (!user.isPlatformAdmin && resolvedStoreId === null) {
          throw new StoreSuspendedError();
        }

        // Bump sessionVersion and update lastLoginAt on every successful login
        // This invalidates any existing JWT tokens with older sessionVersion
        const updated = await prisma.user.update({
          where: { id: user.id },
          data: {
            sessionVersion: { increment: 1 },
            lastLoginAt: new Date(),
            ...(resolvedStoreId && user.defaultStoreId !== resolvedStoreId
              ? { defaultStoreId: resolvedStoreId }
              : {}),
          },
        });

        await resetRateLimit(ipEmailKey);

        return {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          role: updated.role,
          sessionVersion: updated.sessionVersion,
          isPlatformAdmin: updated.isPlatformAdmin,
          activeStoreId: resolvedStoreId,
        };
      },
    }),
  ],
});
