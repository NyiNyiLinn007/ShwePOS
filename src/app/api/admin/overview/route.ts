import { NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin } from '@/lib/apiAuth';
import { getPlatformOverview } from '@/services/platformAdminService';

export async function GET() {
  try {
    await requirePlatformAdmin();
    const overview = await getPlatformOverview();
    return NextResponse.json(overview, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to load platform overview');
  }
}
