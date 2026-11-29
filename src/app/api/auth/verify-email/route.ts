import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, validateCsrf } from '@/lib/apiAuth';
import { getClientIp } from '@/lib/rateLimit';
import { verifyEmailOtpSchema } from '@/lib/validations';
import { verifyAccountEmail } from '@/services/selfServiceAuthService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const parsed = verifyEmailOtpSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const result = await verifyAccountEmail({
      email: parsed.data.email,
      code: parsed.data.code,
      clientIp,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to verify email');
  }
}
