import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin, validateCsrf } from '@/lib/apiAuth';
import { generateVouchersSchema } from '@/lib/validations';
import { generateAdminVouchers, listAdminVouchers } from '@/services/billingService';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformAdmin();
    const sp = request.nextUrl.searchParams;
    const result = await listAdminVouchers({
      batchLabel: sp.get('batchLabel'),
      activeOnly: sp.get('activeOnly') === 'true',
      page: Number.parseInt(sp.get('page') || '1', 10) || 1,
      limit: Number.parseInt(sp.get('limit') || '50', 10) || 50,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'Failed to fetch vouchers');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const admin = await requirePlatformAdmin();

    const parsed = generateVouchersSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await generateAdminVouchers(parsed.data, admin.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to generate vouchers');
  }
}
