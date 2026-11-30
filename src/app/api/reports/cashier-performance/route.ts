import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/apiAuth';
import { assertPlanFeature, clampReportDateRange } from '@/lib/plans';
import { generateCashierPerformanceReport } from '@/services/cashierAnalyticsService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('reports', 'view');
    assertPlanFeature(user.store.planFeatures, 'advancedReports');
    const sp = request.nextUrl.searchParams;
    const clamped = clampReportDateRange({
      startDate: sp.get('startDate'),
      endDate: sp.get('endDate'),
      reportHistoryDays: user.store.planQuotas.reportHistoryDays,
    });
    const report = await generateCashierPerformanceReport({
      storeId: user.storeId,
      startDate: clamped.effectiveStartDate,
      endDate: clamped.effectiveEndDate,
    });
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to generate cashier performance report');
  }
}
