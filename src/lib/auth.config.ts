/**
 * NextAuth configuration WITHOUT Prisma/bcrypt — Edge-compatible.
 * Used by proxy.ts only (runs on Vercel Edge, max 1MB).
 */
import type { NextAuthConfig } from 'next-auth';

declare module 'next-auth' {
  interface User {
    role: string;
    sessionVersion?: number;
  }
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      sessionVersion: number;
    };
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    id: string;
    role: string;
    sessionVersion: number;
  }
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
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.sessionVersion = token.sessionVersion;
      }
      return session;
    },
    async authorized({ auth: session, request }) {
      const isLoggedIn = !!session?.user;
      const isOnLogin = request.nextUrl.pathname === '/login';

      if (isOnLogin) {
        const isExpiredBounce =
          request.nextUrl.searchParams.get('reason') === 'session_expired';
        if (isLoggedIn && !isExpiredBounce) {
          return Response.redirect(new URL('/', request.nextUrl));
        }
        return true;
      }

      // Return JSON 401 for unauthenticated /api/* requests instead of 302 -> /login HTML
      // so fetch() callers (especially Offline POS queue sync) never mistake /login HTML for 200 OK.
      if (!isLoggedIn && request.nextUrl.pathname.startsWith('/api/')) {
        return Response.json({ error: 'Authentication required' }, { status: 401 });
      }

      return isLoggedIn;
    },
  },
};

