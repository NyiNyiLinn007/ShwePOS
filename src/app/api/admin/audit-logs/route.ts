import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin } from '@/lib/apiAuth';
import { listPlatformAuditLogs } from '@/services/platformAdminService';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformAdmin();
    const sp = request.nextUrl.searchParams;
    const result = await listPlatformAuditLogs({
      action: sp.get('action'),
      storeId: sp.get('storeId'),
      page: Number.parseInt(sp.get('page') || '1', 10) || 1,
      limit: Number.parseInt(sp.get('limit') || '30', 10) || 30,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to load platform audit logs');
  }
}
