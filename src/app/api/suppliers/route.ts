import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { hasCapability } from '@/lib/permissions';
import { createSupplierSchema } from '@/lib/validations';
import { createSupplier, listSuppliers } from '@/services/supplierService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('suppliers', 'view');
    const canViewCost = hasCapability(
      user.store.permissions,
      'viewCostAndProfit',
      user.store.isOwner
    );
    const search = request.nextUrl.searchParams.get('search');
    const includeInactive = request.nextUrl.searchParams.get('includeInactive') === 'true';
    const suppliers = await listSuppliers(user.storeId, search, includeInactive, canViewCost);
    return NextResponse.json(suppliers);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch suppliers');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('suppliers', 'edit');
    const parsed = createSupplierSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supplier = await createSupplier(user.storeId, parsed.data);
    return NextResponse.json(supplier, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create supplier');
  }
}
