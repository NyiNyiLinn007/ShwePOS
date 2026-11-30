import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { createStocktakeSchema } from '@/lib/validations';
import { createStocktakeSession, listStocktakeSessions } from '@/services/stocktakeService';

export async function GET() {
  try {
    const user = await requirePermission('stocktake', 'view');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const sessions = await listStocktakeSessions(user.storeId, canViewCost);
    return NextResponse.json(sessions, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch stocktake sessions');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('stocktake', 'edit');
    const parsed = createStocktakeSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const created = await createStocktakeSession(parsed.data, user);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create stocktake session');
  }
}
