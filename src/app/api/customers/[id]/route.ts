import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { updateCustomerSchema } from '@/lib/validations';
import {
  deleteCustomer,
  getCustomerById,
  updateCustomer,
} from '@/services/customerService';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('customers', 'view');
    const { id } = await params;
    const customer = await getCustomerById(id, user);
    return NextResponse.json(customer, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch customer');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('customers', 'edit');
    const { id } = await params;
    const parsed = updateCustomerSchema.parse(await request.json());
    const customer = await updateCustomer(id, parsed, user);
    return NextResponse.json(customer);
  } catch (error) {
    return handleApiError(error, 'Failed to update customer');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('customers', 'delete');
    const { id } = await params;
    const result = await deleteCustomer(id, user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to delete customer');
  }
}
