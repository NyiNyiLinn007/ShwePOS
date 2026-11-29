import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError } from '@/lib/apiAuth';
import { clampReportDateRange } from '@/lib/plans';
import { generateSalesAndProfitReport } from '@/services/reportService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('reports', 'view');
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const clamped = clampReportDateRange({
      startDate,
      endDate,
      reportHistoryDays: user.store.planQuotas.reportHistoryDays,
    });

    const report = await generateSalesAndProfitReport(
      user.storeId,
      clamped.effectiveStartDate,
      clamped.effectiveEndDate
    );
    return NextResponse.json({
      ...report,
      planLimit: {
        reportHistoryDays: clamped.reportHistoryDays,
        earliestAllowedDate: clamped.earliestAllowedDate,
        wasClamped: clamped.wasClamped,
        effectiveStartDate: clamped.effectiveStartDate,
        effectiveEndDate: clamped.effectiveEndDate,
      },
    });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch report data');
  }
}
