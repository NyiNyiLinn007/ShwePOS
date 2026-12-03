import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { openShiftSchema } from '@/lib/validations';
import { listShifts, openShift } from '@/services/shiftService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('shifts', 'view');
    const { searchParams } = new URL(request.url);
    const currentOnly = searchParams.get('current') === 'true';
    const data = await listShifts(user, currentOnly);
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch shifts');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('shifts', 'edit');
    const parsed = openShiftSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const shift = await openShift(parsed.data, user);
    return NextResponse.json(shift, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to open shift');
  }
}
