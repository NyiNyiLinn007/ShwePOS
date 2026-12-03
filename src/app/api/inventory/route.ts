import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { inventoryMovementSchema } from '@/lib/validations';
import { createStockMovement, listStockMovements } from '@/services/inventoryService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('inventory', 'view');
    const { searchParams } = new URL(request.url);
    const result = await listStockMovements(user, {
      type: searchParams.get('type'),
      startDate: searchParams.get('startDate'),
      endDate: searchParams.get('endDate'),
      productId: searchParams.get('productId'),
      page: parseInt(searchParams.get('page') || '1', 10) || 1,
      limit: parseInt(searchParams.get('limit') || '50', 10) || 50,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch stock movements');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('inventory', 'edit');
    const parsed = inventoryMovementSchema.parse(await request.json());
    const movement = await createStockMovement(parsed, user);
    return NextResponse.json(movement, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create stock movement');
  }
}
