import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { repayCustomerDebtSchema } from '@/lib/validations';
import { repayCustomerDebt } from '@/services/customerService';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('customers', 'edit');
    const { id } = await params;

    const parsed = repayCustomerDebtSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await repayCustomerDebt(id, parsed.data, user);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to record debt repayment');
  }
}
