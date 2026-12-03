import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { updateStoreRoleSchema } from '@/lib/validations';
import { deleteStoreRole, updateStoreRole } from '@/services/roleService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('roles', 'edit');
    assertPlanFeature(user.store.planFeatures, 'customRoles');
    const { id } = await params;

    const parsed = updateStoreRoleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await updateStoreRole(id, parsed.data, user);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update store role');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('roles', 'delete');
    assertPlanFeature(user.store.planFeatures, 'customRoles');
    const { id } = await params;

    const result = await deleteStoreRole(id, user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to delete store role');
  }
}
