import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { updateStocktakeItemsSchema } from '@/lib/validations';
import {
  cancelStocktakeSession,
  getStocktakeSession,
  updateStocktakeItems,
} from '@/services/stocktakeService';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('stocktake', 'view');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const { id } = await params;
    const session = await getStocktakeSession(id, user.storeId, canViewCost);
    return NextResponse.json(session, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch stocktake session');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('stocktake', 'edit');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const { id } = await params;
    const parsed = updateStocktakeItemsSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const updated = await updateStocktakeItems(id, user.storeId, parsed.data, canViewCost);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to save stocktake counts');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('stocktake', 'delete');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const { id } = await params;
    const cancelled = await cancelStocktakeSession(id, user.storeId, canViewCost);
    return NextResponse.json(cancelled);
  } catch (error) {
    return handleApiError(error, 'Failed to cancel stocktake session');
  }
}
