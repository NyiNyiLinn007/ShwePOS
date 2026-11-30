/**
 * Server-side API authentication, Multi-Tenant resolution, and RBAC helpers.
 * Use these in every API route to enforce auth + store isolation + permission checks.
 */
import { auth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { ZodError } from 'zod';
import type { UserRole } from '@/lib/constants';
import {
  getRequiredPlanFeatureForModule,
  hasCapability,
  hasEffectiveModuleAccess,
  type CapabilityKey,
  type ModuleKey,
  type PermissionAction,
  type PlanFeatureKey,
} from '@/lib/permissions';
import { getPlanFeatureDefinition } from '@/lib/planHelpers';
import {
  resolveAuthUserFromDb,
  type ResolvedAuthUser,
} from '@/lib/tenantContext';

export type AuthUser = ResolvedAuthUser;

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
  if (isProduction && !isLocalHost(source.host) && !source.origin.startsWith('https://')) {
    return false;
  }

  const configuredParsed = configuredUrls
    .map((val) => parseUrlOriginAndHost(val ?? null))
    .filter((entry): entry is { origin: string; host: string } => Boolean(entry));

  if (configuredParsed.length > 0) {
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
  const trustProxy = process.env.VERCEL === '1' || process.env.TRUST_PROXY === '1';
  const requestHost = trustProxy
    ? headersList.get('x-forwarded-host') ?? headersList.get('host')
    : headersList.get('host');

  if (origin === null && referer === null) {
    if (!isProduction) return;
    throw new ApiError('Forbidden: missing origin', 403);
  }

  const ok = isValidCsrfHeaders({
    origin,
    referer,
    requestHost,
    configuredUrls: [process.env.AUTH_URL, process.env.NEXTAUTH_URL],
    isProduction,
  });

  if (!ok) {
    throw new ApiError('Forbidden: invalid origin', 403);
  }
}

export class ApiError extends Error {
  public status: number;
  public code?: string;
  public meta?: Record<string, unknown>;
  constructor(message: string, status: number, code?: string, meta?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.meta = meta;
    this.name = 'ApiError';
  }
}

/**
 * Get authenticated user + verified active store + StoreRole permissions from DB.
 * Throws ApiError(401) if unauthenticated/expired or ApiError(403) if store suspended/missing.
 */
export async function requireAuth(options?: { allowEmptyStore?: boolean }): Promise<AuthUser> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new ApiError('Authentication required', 401);
  }

  const tokenVersion = (session.user as { sessionVersion?: number }).sessionVersion ?? 0;
  const jwtActiveStoreId = (session.user as { activeStoreId?: string | null }).activeStoreId ?? null;

  const resolved = await resolveAuthUserFromDb({
    userId: session.user.id,
    tokenVersion,
    jwtActiveStoreId,
  });

  if (resolved.status === 'expired') {
    throw new ApiError(resolved.reason, 401);
  }
  if (resolved.status === 'suspended' || resolved.status === 'no_store') {
    throw new ApiError(resolved.reason, 403);
  }

  if (!options?.allowEmptyStore && !resolved.user.storeId) {
    throw new ApiError(
      'No active store selected or your store is currently suspended.',
      403,
      'NO_ACTIVE_STORE'
    );
  }

  return resolved.user;
}

/**
 * Verify coarse legacy role ('ADMIN', 'MANAGER', 'CASHIER').
 * Kept for backward compatibility while routes migrate to requirePermission().
 */
export async function requireRole(...allowedRoles: string[]): Promise<AuthUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new ApiError('Insufficient permissions', 403);
  }
  return user;
}

/**
 * Fine-grained Effective Access check: Store Plan Entitlement ∩ Custom Store Role (Module x Action).
 */
export async function requirePermission(
  module: ModuleKey,
  action: PermissionAction
): Promise<AuthUser> {
  const user = await requireAuth();
  const access = hasEffectiveModuleAccess({
    permissions: user.store.permissions,
    planFeatures: user.store.planFeatures,
    module,
    action,
    isOwner: user.store.isOwner,
  });

  if (!access.allowed) {
    if (access.reason === 'PLAN_LOCKED') {
      const feature = getRequiredPlanFeatureForModule(module);
      const def = feature ? getPlanFeatureDefinition(feature) : null;
      throw new ApiError(
        def
          ? `${def.labelEn} requires the ${def.recommendedPlan} plan. Please upgrade your subscription.`
          : 'This feature requires a higher subscription plan.',
        403,
        'PLAN_FEATURE_LOCKED',
        {
          module,
          feature,
          recommendedPlan: def?.recommendedPlan ?? 'PRO',
        }
      );
    }
    throw new ApiError(
      `Insufficient permissions (${module}:${action})`,
      403,
      'ROLE_PERMISSION_DENIED'
    );
  }
  return user;
}

/**
 * Requires a specific PlanConfig feature flag to be enabled on the active store.
 */
export async function requirePlanFeature(feature: PlanFeatureKey): Promise<AuthUser> {
  const user = await requireAuth();
  if (!user.store.planFeatures[feature]) {
    const def = getPlanFeatureDefinition(feature);
    throw new ApiError(
      `${def.labelEn} requires the ${def.recommendedPlan} plan. Please upgrade your subscription.`,
      403,
      'PLAN_FEATURE_LOCKED',
      {
        feature,
        featureLabelEn: def.labelEn,
        featureLabelMm: def.labelMm,
        recommendedPlan: def.recommendedPlan,
      }
    );
  }
  return user;
}

/**
 * Sensitive POS / reporting capability check (e.g. posPriceOverride, processRefundVoid).
 */
export async function requireCapability(capability: CapabilityKey): Promise<AuthUser> {
  const user = await requireAuth();
  if (!hasCapability(user.store.permissions, capability, user.store.isOwner)) {
    throw new ApiError(
      `Insufficient capability (${capability})`,
      403,
      'CAPABILITY_DENIED'
    );
  }
  return user;
}

/**
 * Require Platform Super Admin privileges (/api/admin/*).
 */
export async function requirePlatformAdmin(): Promise<AuthUser> {
  const user = await requireAuth({ allowEmptyStore: true });
  if (!user.isPlatformAdmin) {
    throw new ApiError('Platform administrator access required', 403);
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
    return NextResponse.json(
      {
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.meta ? { meta: error.meta } : {}),
      },
      { status: error.status }
    );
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
    if (prismaCode === 'P2003') {
      return NextResponse.json(
        {
          error: 'Cannot complete operation because related records still reference this item',
          code: 'FOREIGN_KEY_CONSTRAINT',
        },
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
