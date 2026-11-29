import { NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/apiAuth';
import { getStoreBillingSummary } from '@/services/billingService';

export async function GET() {
  try {
    const user = await requirePermission('settings', 'view');
    const summary = await getStoreBillingSummary(user);
    return NextResponse.json(summary, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch billing summary');
  }
}
