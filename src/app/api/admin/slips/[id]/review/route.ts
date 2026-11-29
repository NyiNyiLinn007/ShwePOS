import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin, validateCsrf } from '@/lib/apiAuth';
import { reviewSubscriptionRequestSchema } from '@/lib/validations';
import { reviewSubscriptionRequestAsAdmin } from '@/services/billingService';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const admin = await requirePlatformAdmin();
    const { id } = await params;

    const parsed = reviewSubscriptionRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await reviewSubscriptionRequestAsAdmin(id, parsed.data, admin.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to review payment slip');
  }
}
