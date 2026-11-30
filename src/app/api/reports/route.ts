import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { clampReportDateRange } from '@/lib/plans';
import { generateSalesAndProfitReport } from '@/services/reportService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('reports', 'view');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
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

    const safeReport = canViewCost
      ? report
      : {
          ...report,
          summary: {
            ...report.summary,
            totalCost: 0,
            totalProfit: 0,
            netProfit: 0,
          },
          dailySales: report.dailySales.map((d) => ({
            ...d,
            profit: 0,
            netProfit: 0,
          })),
          topProducts: report.topProducts.map((p) => ({
            ...p,
            cost: 0,
            profit: 0,
            profitMargin: 0,
          })),
        };

    return NextResponse.json({
      ...safeReport,
      canViewCostAndProfit: canViewCost,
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
