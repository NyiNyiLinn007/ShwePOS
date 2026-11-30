import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { submitSubscriptionRequestSchema } from '@/lib/validations';
import { submitSubscriptionPaymentRequest } from '@/services/billingService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('settings', 'edit');
    if (!user.store.isOwner) {
      throw new ApiError('Only the store owner can submit subscription payment slips', 403);
    }

    const parsed = submitSubscriptionRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const created = await submitSubscriptionPaymentRequest(parsed.data, user);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to submit payment slip');
  }
}
