import { NextResponse } from 'next/server';
import { handleApiError, requireAuth } from '@/lib/apiAuth';
import { listActivePromotions } from '@/services/promotionService';

export async function GET() {
  try {
    const user = await requireAuth();
    if (!user.store.planFeatures.promotions) {
      return NextResponse.json([], { headers: { 'Cache-Control': 'no-store' } });
    }
    const promos = await listActivePromotions(user.storeId);
    return NextResponse.json(promos, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch active promotions');
  }
}
