/**
 * Next.js proxy (formerly middleware) — uses lightweight auth config
 * (no Prisma/bcrypt) to stay under Vercel Edge Function 1MB size limit,
 * and attaches a per-request cryptographic nonce CSP header.
 */
import { NextResponse } from 'next/server';
import NextAuth from 'next-auth';
import { authConfig, isPublicPath } from '@/lib/auth.config';
import { buildContentSecurityPolicy, generateCspNonce } from '@/lib/csp';

const { auth } = NextAuth(authConfig);
const isDevelopment = process.env.NODE_ENV !== 'production';

export default auth((req) => {
  // NextAuth's auth(wrapper) runs this handler instead of its built-in !authorized
  // redirect when callbacks.authorized returns false, so enforce auth fail-closed here.
  if (!req.auth?.user && !isPublicPath(req.nextUrl.pathname)) {
    if (req.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const signInUrl = req.nextUrl.clone();
    signInUrl.pathname = '/login';
    signInUrl.searchParams.set('callbackUrl', req.nextUrl.href);
    return NextResponse.redirect(signInUrl);
  }

  const nonce = generateCspNonce();
  const csp = buildContentSecurityPolicy(nonce, isDevelopment);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('Content-Security-Policy', csp);
  return response;
});

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|logo.png|manifest.json|robots.txt|sitemap.xml|opengraph-image|api/auth(?:/|$)).*)',
  ],
};
