import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ApiError, handleApiError, requireAuth, validateCsrf } from '@/lib/apiAuth';
import { completeOnboardingSchema } from '@/lib/validations';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    if (!user.store.isOwner) {
      throw new ApiError('Only the store owner can complete store onboarding', 403);
    }

    const body = await request.json().catch(() => ({}));
    const parsed = completeOnboardingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    await prisma.$transaction(async (tx) => {
      if (data.businessName) {
        await tx.store.update({
          where: { id: user.storeId },
          data: {
            name: data.businessName,
            phone: data.phone !== undefined ? data.phone || null : undefined,
            address: data.address !== undefined ? data.address || null : undefined,
            onboardingCompleted: true,
          },
        });
      } else {
        await tx.store.update({
          where: { id: user.storeId },
          data: { onboardingCompleted: true },
        });
      }

      await tx.settings.upsert({
        where: { storeId: user.storeId },
        create: {
          storeId: user.storeId,
          businessName: data.businessName || user.store.name,
          businessNameMm: data.businessNameMm || data.businessName || user.store.name,
          phone: data.phone || null,
          address: data.address || null,
          currencySymbol: data.currencySymbol || 'K',
        },
        update: {
          ...(data.businessName ? { businessName: data.businessName } : {}),
          ...(data.businessNameMm !== undefined
            ? { businessNameMm: data.businessNameMm || null }
            : {}),
          ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
          ...(data.address !== undefined ? { address: data.address || null } : {}),
          ...(data.currencySymbol ? { currencySymbol: data.currencySymbol } : {}),
        },
      });
    });

    return NextResponse.json({ onboardingCompleted: true });
  } catch (error) {
    return handleApiError(error, 'Failed to complete onboarding');
  }
}
