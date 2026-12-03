import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { closeShiftSchema } from '@/lib/validations';
import { closeShift } from '@/services/shiftService';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('shifts', 'edit');
    const { id } = await params;

    const parsed = closeShiftSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await closeShift(id, parsed.data, user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to close shift');
  }
}
