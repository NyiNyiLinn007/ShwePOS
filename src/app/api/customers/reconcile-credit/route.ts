import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { reconcileStoreCustomerCredits } from '@/services/customerService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('customers', 'edit');
    const result = await reconcileStoreCustomerCredits(user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to reconcile customer credit balances');
  }
}
