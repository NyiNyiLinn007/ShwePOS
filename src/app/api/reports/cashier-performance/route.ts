import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { generateCashierPerformanceReport } from '@/services/cashierAnalyticsService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('reports', 'view');
    assertPlanFeature(user.store.planFeatures, 'advancedReports');
    const sp = request.nextUrl.searchParams;
    const report = await generateCashierPerformanceReport({
      storeId: user.storeId,
      startDate: sp.get('startDate'),
      endDate: sp.get('endDate'),
    });
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to generate cashier performance report');
  }
}
