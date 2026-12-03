import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { updateUserSchema } from '@/lib/validations';
import { deactivateStoreUser, updateStoreUser } from '@/services/userService';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const operator = await requirePermission('users', 'edit');
    const { id } = await params;
    const parsed = updateUserSchema.parse(await request.json());
    const updated = await updateStoreUser(id, parsed, operator);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update user');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const operator = await requirePermission('users', 'delete');
    const { id } = await params;
    const result = await deactivateStoreUser(id, operator);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to deactivate user');
  }
}
