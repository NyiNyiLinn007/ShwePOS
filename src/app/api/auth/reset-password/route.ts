import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, validateCsrf } from '@/lib/apiAuth';
import { getClientIp } from '@/lib/rateLimit';
import { resetPasswordSchema } from '@/lib/validations';
import { completePasswordReset } from '@/services/selfServiceAuthService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const parsed = resetPasswordSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const result = await completePasswordReset({
      email: parsed.data.email,
      code: parsed.data.code,
      newPassword: parsed.data.newPassword,
      clientIp,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to reset password');
  }
}
