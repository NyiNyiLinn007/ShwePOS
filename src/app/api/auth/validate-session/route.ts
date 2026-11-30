import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { resolveAuthUserFromDb } from '@/lib/tenantContext';

/**
 * GET /api/auth/validate-session
 * Lightweight endpoint for client-side session version & active store validation.
 * Returns 200 if session is valid, 401 if stale/expired, or 403 if store is suspended.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { valid: false },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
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
      return NextResponse.json(
        { valid: false, reason: resolved.reason },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (resolved.status === 'suspended' || resolved.status === 'no_store') {
      return NextResponse.json(
        { valid: false, code: 'STORE_SUSPENDED', reason: resolved.reason },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json({ valid: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
