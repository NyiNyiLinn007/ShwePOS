import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin, validateCsrf } from '@/lib/apiAuth';
import { toggleVoucherSchema } from '@/lib/validations';
import { setAdminVoucherActive } from '@/services/billingService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const admin = await requirePlatformAdmin();
    const { id } = await params;

    const parsed = toggleVoucherSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await setAdminVoucherActive(id, parsed.data.isActive, admin.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update voucher');
  }
}
