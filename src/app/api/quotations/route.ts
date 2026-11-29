import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission, validateCsrf } from '@/lib/apiAuth';
import { createQuotationSchema } from '@/lib/validations';
import { createQuotation, listQuotations } from '@/services/quotationService';

export async function GET() {
  try {
    const user = await requirePermission('quotations', 'view');
    const quotes = await listQuotations(user.storeId);
    return NextResponse.json(quotes, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch quotations');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('quotations', 'edit');
    const parsed = createQuotationSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const created = await createQuotation(parsed.data, user);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create quotation');
  }
}
