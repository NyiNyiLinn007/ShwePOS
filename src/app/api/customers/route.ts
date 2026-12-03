import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { createCustomerSchema } from '@/lib/validations';
import { createCustomer, listCustomers } from '@/services/customerService';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const searchParams = request.nextUrl.searchParams;
    const customers = await listCustomers(user, {
      search: searchParams.get('search') || '',
      page: Number.parseInt(searchParams.get('page') || '1', 10) || 1,
      limit: Number.parseInt(searchParams.get('limit') || '10', 10) || 10,
    });
    return NextResponse.json(customers, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch customers');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    const parsed = createCustomerSchema.parse(await request.json());
    const customer = await createCustomer(parsed, user);
    return NextResponse.json(customer, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create customer');
  }
}
