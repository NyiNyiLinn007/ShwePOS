import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin, validateCsrf } from '@/lib/apiAuth';
import { adminUpdateStoreSchema } from '@/lib/validations';
import { updateAdminStore } from '@/services/platformAdminService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const admin = await requirePlatformAdmin();
    const { id } = await params;

    const parsed = adminUpdateStoreSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await updateAdminStore(id, parsed.data, admin.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update store');
  }
}
