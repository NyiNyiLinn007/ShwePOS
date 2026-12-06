import { NextRequest, NextResponse } from 'next/server';
import {
  handleApiError,
  requireAuth,
  validateCsrf,
} from '@/lib/apiAuth';
import { createStoreFeedbackSchema } from '@/lib/validations';
import {
  createStoreFeedback,
  listStoreFeedbacks,
} from '@/services/feedbackService';

export async function GET() {
  try {
    const user = await requireAuth();
    const items = await listStoreFeedbacks(user);
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error, 'Failed to load feedback history');
  }
}

export async function POST(request: NextRequest) {
  const csrfError = validateCsrf(request);
  if (csrfError) return csrfError;

  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = createStoreFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid feedback payload' },
        { status: 400 }
      );
    }

    const created = await createStoreFeedback(parsed.data, user);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to submit feedback');
  }
}
