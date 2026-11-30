import { NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin } from '@/lib/apiAuth';
import { getAllPlanConfigs } from '@/lib/planCache';

export async function GET() {
  try {
    await requirePlatformAdmin();
    const plans = await getAllPlanConfigs({ includeInactive: true, bypassCache: true });
    return NextResponse.json(plans, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to load plans');
  }
}
