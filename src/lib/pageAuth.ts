/**
 * Server-side page auth helpers for dashboard route protection.
 * Includes single-session enforcement via sessionVersion check and active Store context.
 */
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import type { UserRole } from '@/lib/constants';
import {
  hasModulePermission,
  type ModuleKey,
  type PermissionAction,
} from '@/lib/permissions';
import {
  resolveAuthUserFromDb,
  type ActiveStoreContext,
  type StoreSummary,
} from '@/lib/tenantContext';

export interface VerifiedPageSession {
  expires: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    sessionVersion: number;
    isPlatformAdmin: boolean;
    activeStoreId: string;
    storeId: string;
    store: ActiveStoreContext;
    stores: StoreSummary[];
  };
}

/**
 * Per-request memoized session + DB user + active Store verification so
 * (dashboard)/layout.tsx and child page.tsx share a single DB round-trip.
 */
export const getVerifiedPageSession = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) {
    return { status: 'unauthenticated' as const };
  }

  const tokenVersion = (session.user as { sessionVersion?: number }).sessionVersion ?? 0;
  const jwtActiveStoreId =
    (session.user as { activeStoreId?: string | null }).activeStoreId ?? null;

  const resolved = await resolveAuthUserFromDb({
    userId: session.user.id,
    tokenVersion,
    jwtActiveStoreId,
  });

  if (resolved.status === 'expired') {
    return { status: 'expired' as const };
  }
  if (resolved.status === 'suspended' || resolved.status === 'no_store') {
    return { status: 'suspended' as const };
  }

  const verified: VerifiedPageSession = {
    expires: session.expires,
    user: {
      id: resolved.user.id,
      name: resolved.user.name,
      email: resolved.user.email,
      role: resolved.user.role,
      sessionVersion: resolved.user.sessionVersion,
      isPlatformAdmin: resolved.user.isPlatformAdmin,
      activeStoreId: resolved.user.storeId,
      storeId: resolved.user.storeId,
      store: resolved.user.store,
      stores: resolved.user.stores,
    },
  };

  return {
    status: 'ok' as const,
    session: verified,
  };
});

/**
 * Get session or redirect to login. Use in server components.
 */
export async function requirePageAuth(): Promise<VerifiedPageSession> {
  const result = await getVerifiedPageSession();
  if (result.status === 'unauthenticated') {
    redirect('/login');
  }
  if (result.status === 'expired') {
    redirect('/login?reason=session_expired');
  }
  if (result.status === 'suspended') {
    redirect('/login?reason=store_suspended');
  }
  return result.session;
}

/**
 * Backward-compatible coarse role gate for server components.
 */
export async function requirePageRole(...allowedRoles: UserRole[]): Promise<VerifiedPageSession> {
  const session = await requirePageAuth();
  if (!session.user.storeId) {
    redirect(session.user.isPlatformAdmin ? '/admin' : '/login?reason=store_suspended');
  }
  const userRole = session.user.role;
  if (!allowedRoles.includes(userRole)) {
    redirect('/');
  }
  return session;
}

/**
 * Fine-grained StoreRole permission gate for server pages.
 */
export async function requirePagePermission(
  module: ModuleKey,
  action: PermissionAction = 'view'
): Promise<VerifiedPageSession> {
  const session = await requirePageAuth();
  if (!session.user.storeId) {
    redirect(session.user.isPlatformAdmin ? '/admin' : '/login?reason=store_suspended');
  }
  if (
    !hasModulePermission(
      session.user.store.permissions,
      module,
      action,
      session.user.store.isOwner
    )
  ) {
    redirect('/');
  }
  return session;
}

/**
 * Require Platform Super Admin privileges for /admin pages.
 */
export async function requirePagePlatformAdmin(): Promise<VerifiedPageSession> {
  const session = await requirePageAuth();
  if (!session.user.isPlatformAdmin) {
    redirect('/');
  }
  return session;
}
