import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, validateCsrf } from '@/lib/apiAuth';
import { getClientIp } from '@/lib/rateLimit';
import { resendOtpSchema } from '@/lib/validations';
import { resendVerificationOtp } from '@/services/selfServiceAuthService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const parsed = resendOtpSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const result = await resendVerificationOtp({
      email: parsed.data.email,
      purpose: parsed.data.purpose,
      clientIp,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to resend verification code');
  }
}
