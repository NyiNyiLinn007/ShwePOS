import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requireAuth, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { hasModulePermission } from '@/lib/permissions';
import { assertPlanFeature } from '@/lib/plans';
import { updateQuotationSchema } from '@/lib/validations';
import { deleteQuotation, updateQuotation } from '@/services/quotationService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('quotations', 'edit');
    const { id } = await params;
    const parsed = updateQuotationSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const updated = await updateQuotation(id, parsed.data, user);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update quotation');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    assertPlanFeature(user.store.planFeatures, 'quotations');
    const canEdit = hasModulePermission(user.store.permissions, 'quotations', 'edit', user.store.isOwner);
    const canDelete = hasModulePermission(user.store.permissions, 'quotations', 'delete', user.store.isOwner);
    if (!canEdit && !canDelete) {
      throw new ApiError('Your role does not have permission to cancel quotations', 403, 'ROLE_PERMISSION_DENIED');
    }
    const { id } = await params;
    const cancelled = await deleteQuotation(id, user);
    return NextResponse.json(cancelled);
  } catch (error) {
    return handleApiError(error, 'Failed to cancel quotation');
  }
}
