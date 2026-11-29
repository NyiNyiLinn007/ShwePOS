import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin } from '@/lib/apiAuth';
import { listAdminSubscriptionRequests } from '@/services/billingService';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformAdmin();
    const sp = request.nextUrl.searchParams;
    const result = await listAdminSubscriptionRequests({
      status: sp.get('status'),
      page: Number.parseInt(sp.get('page') || '1', 10) || 1,
      limit: Number.parseInt(sp.get('limit') || '25', 10) || 25,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to load payment slips');
  }
}
