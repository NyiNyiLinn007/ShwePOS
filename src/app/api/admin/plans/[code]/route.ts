import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin, validateCsrf } from '@/lib/apiAuth';
import { updatePlanConfigSchema } from '@/lib/validations';
import { updatePlanConfigAsAdmin } from '@/services/platformAdminService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    await validateCsrf(request);
    const admin = await requirePlatformAdmin();
    const { code } = await params;

    const parsed = updatePlanConfigSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await updatePlanConfigAsAdmin(code, parsed.data, admin.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update plan configuration');
  }
}
