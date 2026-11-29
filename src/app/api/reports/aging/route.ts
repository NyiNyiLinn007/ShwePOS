import { NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { generateArApAgingReport } from '@/services/agingService';

export async function GET() {
  try {
    const user = await requirePermission('reports', 'view');
    assertPlanFeature(user.store.planFeatures, 'advancedReports');
    const report = await generateArApAgingReport(user.storeId);
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to generate AR/AP aging report');
  }
}
