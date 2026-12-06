/**
 * NextAuth configuration WITHOUT Prisma/bcrypt — Edge-compatible.
 * Used by proxy.ts only (runs on Vercel Edge, max 1MB).
 */
import type { NextAuthConfig } from 'next-auth';

declare module 'next-auth' {
  interface User {
    role: string;
    sessionVersion?: number;
    isPlatformAdmin?: boolean;
    activeStoreId?: string | null;
  }
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      sessionVersion: number;
      isPlatformAdmin: boolean;
      activeStoreId: string | null;
    };
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    id: string;
    role: string;
    sessionVersion: number;
    isPlatformAdmin: boolean;
    activeStoreId: string | null;
  }
}

export const PUBLIC_PAGE_PATHS = [
  '/',
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/pricing',
  '/terms',
  '/privacy',
] as const;

export const PUBLIC_API_PATHS = [
  '/api/health',
  '/api/plans/public',
  '/api/cron/subscriptions',
] as const;

export function isPublicPath(pathname: string): boolean {
  if ((PUBLIC_PAGE_PATHS as readonly string[]).includes(pathname)) {
    return true;
  }
  if ((PUBLIC_API_PATHS as readonly string[]).includes(pathname)) {
    return true;
  }
  return false;
}

export const authConfig: NextAuthConfig = {
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60, // 24 hours
  },
  providers: [], // Providers added in auth.ts (not needed for middleware)
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user as { role: string }).role;
        token.sessionVersion = (user as { sessionVersion?: number }).sessionVersion ?? 0;
        token.isPlatformAdmin = Boolean(
          (user as { isPlatformAdmin?: boolean }).isPlatformAdmin
        );
        token.activeStoreId =
          (user as { activeStoreId?: string | null }).activeStoreId ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.sessionVersion = token.sessionVersion;
        session.user.isPlatformAdmin = Boolean(token.isPlatformAdmin);
        session.user.activeStoreId = token.activeStoreId ?? null;
      }
      return session;
    },
    async authorized({ auth: session, request }) {
      const isLoggedIn = !!session?.user;
      const pathname = request.nextUrl.pathname;

      if (pathname === '/login' || pathname === '/register') {
        const reason = request.nextUrl.searchParams.get('reason');
        const isAuthBounce =
          reason === 'session_expired' || reason === 'store_suspended';
        if (isLoggedIn && !isAuthBounce) {
          return Response.redirect(new URL('/', request.nextUrl));
        }
        return true;
      }

      if (isPublicPath(pathname)) {
        return true;
      }

      // Return JSON 401 for unauthenticated /api/* requests instead of 302 -> /login HTML
      // so fetch() callers (especially Offline POS queue sync) never mistake /login HTML for 200 OK.
      if (!isLoggedIn && pathname.startsWith('/api/')) {
        return Response.json({ error: 'Authentication required' }, { status: 401 });
      }

      return isLoggedIn;
    },
  },
};
