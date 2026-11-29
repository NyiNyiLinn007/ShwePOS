import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, validateCsrf } from '@/lib/apiAuth';
import { getClientIp } from '@/lib/rateLimit';
import { registerAccountSchema } from '@/lib/validations';
import { registerSelfServiceAccount } from '@/services/selfServiceAuthService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const parsed = registerAccountSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const result = await registerSelfServiceAccount(parsed.data, clientIp);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to register account');
  }
}
