import { NextRequest, NextResponse } from 'next/server';
import {
  handleApiError,
  requirePlatformAdmin,
  validateCsrf,
} from '@/lib/apiAuth';
import { replyStoreFeedbackSchema } from '@/lib/validations';
import { replyToStoreFeedback } from '@/services/feedbackService';

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = validateCsrf(request);
  if (csrfError) return csrfError;

  try {
    const admin = await requirePlatformAdmin();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = replyStoreFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid reply payload' },
        { status: 400 }
      );
    }

    const updated = await replyToStoreFeedback(id, parsed.data, admin.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, 'Failed to update feedback');
  }
}
