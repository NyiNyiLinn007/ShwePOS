import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { redeemVoucherSchema } from '@/lib/validations';
import { redeemVoucherForStore } from '@/services/billingService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('settings', 'edit');
    if (!user.store.isOwner) {
      throw new ApiError('Only the store owner can redeem subscription vouchers', 403);
    }

    const parsed = redeemVoucherSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await redeemVoucherForStore(parsed.data.code, user);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'Failed to redeem voucher');
  }
}
