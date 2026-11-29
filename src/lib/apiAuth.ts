/**
 * Server-side API authentication and RBAC helpers.
 * Use these in every API route to enforce auth + role checks.
 */
import { auth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { ZodError } from 'zod';
import type { UserRole } from '@/lib/constants';

function parseUrlOriginAndHost(value: string | null): { origin: string; host: string } | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return {
      origin: parsed.origin.toLowerCase(),
      host: parsed.host.toLowerCase(),
    };
  } catch {
    return null;
  }
}

function normalizeHost(value: string | null): string | null {
  const host = value?.split(',')[0]?.trim().toLowerCase();
  return host || null;
}

function isLocalHost(host: string | null): boolean {
  return !!host && (
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]')
  );
}

/** Pure CSRF origin/referer validator (exported for unit tests). */
export function isValidCsrfHeaders(params: {
  origin: string | null;
  referer: string | null;
  requestHost: string | null;
  configuredUrls: Array<string | undefined>;
  isProduction: boolean;
}): boolean {
  const { origin, referer, requestHost, configuredUrls, isProduction } = params;

  if (origin === null && referer === null) {
    return !isProduction;
  }

  // If an Origin header is explicitly present (including `Origin: null`), validate it strictly
  // and NEVER fall back to Referer.
  const source =
    origin !== null ? parseUrlOriginAndHost(origin) : parseUrlOriginAndHost(referer);
  if (!source) {
    return false;
  }

  const normalizedReqHost = normalizeHost(requestHost);
  const configuredParsed = configuredUrls
    .map((val) => parseUrlOriginAndHost(val ?? null))
    .filter((entry): entry is { origin: string; host: string } => Boolean(entry));

  if (configuredParsed.length > 0) {
    // In production, match exact scheme + host (.origin); in dev, allow host match
    const allowed = isProduction
      ? configuredParsed.some((c) => c.origin === source.origin)
      : configuredParsed.some((c) => c.host === source.host);
    if (allowed) return true;
  } else if (normalizedReqHost && source.host === normalizedReqHost) {
    return true;
  }

  if (!isProduction && isLocalHost(source.host) && isLocalHost(normalizedReqHost)) {
    return true;
  }

  return false;
}

/**
 * Validate Origin/Referer for CSRF protection on state-changing requests.
 * Call this in POST/PUT/PATCH/DELETE handlers before processing.
 */
export async function validateCsrf(request?: NextRequest): Promise<void> {
  const headersList = request?.headers ?? await headers();
  const origin = headersList.get('origin');
  const referer = headersList.get('referer');
  const isProduction = process.env.NODE_ENV === 'production';

  if (origin === null && referer === null) {
    if (!isProduction) return;
    throw new ApiError('Forbidden: missing origin', 403);
  }

  const ok = isValidCsrfHeaders({
    origin,
    referer,
    requestHost: headersList.get('host'),
    configuredUrls: [process.env.AUTH_URL, process.env.NEXTAUTH_URL],
    isProduction,
  });

  if (!ok) {
    throw new ApiError('Forbidden: invalid origin', 403);
  }
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export class ApiError extends Error {
  public status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

/**
 * Get authenticated user from session. Throws ApiError(401) if not authenticated.
 * The database is authoritative for active state, current role, and session
 * version. This prevents stale JWT claims from granting access after an admin
 * changes a user account.
 */
export async function requireAuth(): Promise<AuthUser> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new ApiError('Authentication required', 401);
  }

  const userId = session.user.id;
  const tokenVersion = (session.user as { sessionVersion?: number }).sessionVersion ?? 0;
  const { prisma } = await import('@/lib/prisma');
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      sessionVersion: true,
    },
  });

  if (!user || !user.isActive) {
    throw new ApiError('Authentication required', 401);
  }

  if (tokenVersion !== user.sessionVersion) {
    throw new ApiError('Session expired — logged in from another device', 401);
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as UserRole,
  };
}

/**
 * Get authenticated user and verify role. Throws ApiError(403) if unauthorized.
 */
export async function requireRole(...allowedRoles: string[]): Promise<AuthUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new ApiError('Insufficient permissions', 403);
  }
  return user;
}

/** Role hierarchy: ADMIN > MANAGER > CASHIER */
const ROLE_LEVEL: Record<UserRole, number> = {
  ADMIN: 3,
  MANAGER: 2,
  CASHIER: 1,
};

/**
 * Check if a user role has at least the given minimum role level.
 */
export function hasMinRole(userRole: UserRole, minRole: UserRole): boolean {
  return (ROLE_LEVEL[userRole] || 0) >= (ROLE_LEVEL[minRole] || 0);
}

/**
 * Handle ApiError, ZodError, and generic errors in catch blocks.
 * Returns proper JSON error response with appropriate status codes.
 */
export function handleApiError(error: unknown, fallbackMessage = 'Internal server error'): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: 'Validation failed', details: error.issues },
      { status: 400 }
    );
  }
  if (error && typeof error === 'object' && 'code' in error) {
    const prismaCode = (error as { code?: string; meta?: { target?: string[] | string } }).code;
    if (prismaCode === 'P2002') {
      const target = (error as { meta?: { target?: string[] | string } }).meta?.target;
      const field = Array.isArray(target) ? target.join(', ') : target || 'field';
      return NextResponse.json(
        { error: `Duplicate value for unique ${field}` },
        { status: 409 }
      );
    }
    if (prismaCode === 'P2025') {
      return NextResponse.json({ error: 'Record not found' }, { status: 404 });
    }
  }
  console.error(fallbackMessage + ':', error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
