import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { assertPlanFeature } from '@/lib/plans';
import { generateInventoryAnalytics } from '@/services/inventoryAnalyticsService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('reports', 'view');
    assertPlanFeature(user.store.planFeatures, 'advancedReports');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const sp = request.nextUrl.searchParams;
    const rawDeadDays = Number.parseInt(sp.get('deadDays') || '30', 10) || 30;
    const rawVelocityDays = Number.parseInt(sp.get('velocityDays') || '30', 10) || 30;
    const maxHistory = user.store.planQuotas.reportHistoryDays;
    const deadDays = maxHistory > 0 ? Math.min(rawDeadDays, maxHistory) : rawDeadDays;
    const velocityDays = maxHistory > 0 ? Math.min(rawVelocityDays, maxHistory) : rawVelocityDays;

    const report = await generateInventoryAnalytics({
      storeId: user.storeId,
      deadDays,
      velocityDays,
      leadDays: Number.parseInt(sp.get('leadDays') || '14', 10) || 14,
    });

    const safeReport = canViewCost
      ? report
      : {
          ...report,
          summary: {
            ...report.summary,
            totalCostValue: 0,
            potentialGrossProfit: 0,
            marginPercent: 0,
            deadStockValue: 0,
            estimatedReorderBudget: 0,
          },
          byCategory: report.byCategory.map((c) => ({ ...c, costValue: 0 })),
          deadStock: report.deadStock.map((d) => ({ ...d, costPrice: 0, tiedUpCapital: 0 })),
          reorderSuggestions: report.reorderSuggestions.map((r) => ({
            ...r,
            costPrice: 0,
            estimatedCost: 0,
          })),
        };

    return NextResponse.json(safeReport, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to generate inventory analytics');
  }
}
