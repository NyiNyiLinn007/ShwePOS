import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { shiftCashMovementSchema } from '@/lib/validations';
import { recordShiftCashMovement } from '@/services/shiftService';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('shifts', 'edit');
    const { id } = await params;

    const parsed = shiftCashMovementSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await recordShiftCashMovement(id, parsed.data, user);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to record cash drawer movement');
  }
}
