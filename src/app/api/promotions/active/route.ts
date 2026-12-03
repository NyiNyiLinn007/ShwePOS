import { NextResponse } from 'next/server';
import { ApiError, handleApiError, requireAuth } from '@/lib/apiAuth';
import { hasModulePermission } from '@/lib/permissions';
import { listActivePromotions } from '@/services/promotionService';

export async function GET() {
  try {
    const user = await requireAuth();
    const canViewActivePromotions =
      hasModulePermission(user.store.permissions, 'pos', 'view', user.store.isOwner) ||
      hasModulePermission(user.store.permissions, 'promotions', 'view', user.store.isOwner);
    if (!canViewActivePromotions) {
      throw new ApiError('Forbidden: Insufficient permissions', 403);
    }
    if (!user.store.planFeatures.promotions) {
      return NextResponse.json([], { headers: { 'Cache-Control': 'no-store' } });
    }
    const promos = await listActivePromotions(user.storeId);
    return NextResponse.json(promos, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch active promotions');
  }
}
