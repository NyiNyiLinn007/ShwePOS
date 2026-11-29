import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, validateCsrf } from '@/lib/apiAuth';
import { getClientIp } from '@/lib/rateLimit';
import { forgotPasswordSchema } from '@/lib/validations';
import { requestPasswordResetOtp } from '@/services/selfServiceAuthService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const parsed = forgotPasswordSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const result = await requestPasswordResetOtp({
      email: parsed.data.email,
      clientIp,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to request password reset');
  }
}
