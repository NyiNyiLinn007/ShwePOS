import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireAuth, validateCsrf } from '@/lib/apiAuth';
import { createStoreSchema } from '@/lib/validations';
import { ACTIVE_STORE_COOKIE } from '@/lib/tenantContext';
import {
  createStoreBranch,
  getUserStoresOverview,
} from '@/services/storeManagementService';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth({ allowEmptyStore: true });
    const wantUsage = request.nextUrl.searchParams.get('includeUsage') === 'true';
    const data = await getUserStoresOverview(user, wantUsage);
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch stores');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth({ allowEmptyStore: true });

    const parsed = createStoreSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const store = await createStoreBranch(parsed.data, user);
    const response = NextResponse.json(store, { status: 201 });
    response.cookies.set(ACTIVE_STORE_COOKIE, store.id, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    return handleApiError(error, 'Failed to create store');
  }
}
