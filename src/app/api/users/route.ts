import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { createUserSchema } from '@/lib/validations';
import { createStoreUser, listStoreUsers } from '@/services/userService';

export async function GET() {
  try {
    const operator = await requirePermission('users', 'view');
    const users = await listStoreUsers(operator);
    return NextResponse.json(users);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch users');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const operator = await requirePermission('users', 'edit');
    const parsed = createUserSchema.parse(await request.json());
    const created = await createStoreUser(parsed, operator);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create user');
  }
}
