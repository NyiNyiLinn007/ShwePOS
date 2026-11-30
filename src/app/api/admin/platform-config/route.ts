import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin, validateCsrf } from '@/lib/apiAuth';
import { getPlatformConfig } from '@/lib/planCache';
import { updatePlatformConfigSchema } from '@/lib/validations';
import { updatePlatformConfigAsAdmin } from '@/services/platformAdminService';

export async function GET() {
  try {
    await requirePlatformAdmin();
    const config = await getPlatformConfig({ bypassCache: true });
    return NextResponse.json(config, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to load platform configuration');
  }
}

export async function PUT(request: NextRequest) {
  try {
    await validateCsrf(request);
    const admin = await requirePlatformAdmin();

    const parsed = updatePlatformConfigSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await updatePlatformConfigAsAdmin(parsed.data, admin.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update platform configuration');
  }
}
