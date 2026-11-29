import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requireAuth, validateCsrf } from '@/lib/apiAuth';
import { switchStoreSchema } from '@/lib/validations';
import { ACTIVE_STORE_COOKIE } from '@/lib/tenantContext';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    const parsed = switchStoreSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { storeId } = parsed.data;
    const membership = await prisma.storeMember.findFirst({
      where: {
        storeId,
        userId: user.id,
        isActive: true,
        store: { isActive: true },
      },
      include: {
        store: { select: { id: true, name: true, slug: true, planCode: true } },
      },
    });

    if (!membership) {
      throw new ApiError('You do not have active access to the requested store', 403);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { defaultStoreId: storeId },
    });

    const response = NextResponse.json({
      ok: true,
      activeStore: membership.store,
    });

    response.cookies.set(ACTIVE_STORE_COOKIE, storeId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error) {
    return handleApiError(error, 'Failed to switch store');
  }
}
