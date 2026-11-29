import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { generateInventoryAnalytics } from '@/services/inventoryAnalyticsService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('reports', 'view');
    assertPlanFeature(user.store.planFeatures, 'advancedReports');
    const sp = request.nextUrl.searchParams;
    const report = await generateInventoryAnalytics({
      storeId: user.storeId,
      deadDays: Number.parseInt(sp.get('deadDays') || '30', 10) || 30,
      velocityDays: Number.parseInt(sp.get('velocityDays') || '30', 10) || 30,
      leadDays: Number.parseInt(sp.get('leadDays') || '14', 10) || 14,
    });
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to generate inventory analytics');
  }
}
