import { NextRequest, NextResponse } from 'next/server';
import {
  ApiError,
  requireAuth,
  requirePermission,
  handleApiError,
  validateCsrf,
} from '@/lib/apiAuth';
import {
  canProcessSaleRefund,
  hasEffectiveModuleAccess,
} from '@/lib/permissions';
import { updateSaleStatusSchema } from '@/lib/validations';
import { getSaleById, refundOrVoidSale } from '@/services/saleService';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('sales', 'view');
    const { id } = await params;
    const sale = await getSaleById(id, user);
    return NextResponse.json(sale);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch sale');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    const viewAccess = hasEffectiveModuleAccess({
      planFeatures: user.store.planFeatures,
      permissions: user.store.permissions,
      module: 'sales',
      action: 'view',
      isOwner: user.store.isOwner,
    });
    if (!viewAccess.allowed) {
      throw new ApiError('Your role does not have permission to view sales', 403, 'ROLE_PERMISSION_DENIED');
    }
    if (!canProcessSaleRefund(user.store.permissions, user.store.isOwner)) {
      throw new ApiError(
        'Your role does not have permission to process refunds or voids',
        403,
        'CAPABILITY_DENIED'
      );
    }
    const { id } = await params;
    const body = await request.json();

    const parsed = updateSaleStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updatedSale = await refundOrVoidSale(id, parsed.data, user);
    return NextResponse.json(updatedSale);
  } catch (error) {
    return handleApiError(error, 'Failed to update sale');
  }
}
