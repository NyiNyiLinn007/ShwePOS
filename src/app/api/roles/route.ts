import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireAuth, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { createStoreRoleSchema } from '@/lib/validations';
import { createStoreRole, listStoreRoles } from '@/services/roleService';

export async function GET() {
  try {
    const user = await requireAuth();
    const roles = await listStoreRoles(user);
    return NextResponse.json(roles, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch store roles');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('roles', 'edit');
    assertPlanFeature(user.store.planFeatures, 'customRoles');

    const parsed = createStoreRoleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const created = await createStoreRole(parsed.data, user);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create store role');
  }
}
