import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePlatformAdmin } from '@/lib/apiAuth';
import { listAdminFeedbacks } from '@/services/feedbackService';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformAdmin();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const category = searchParams.get('category');
    const page = Number.parseInt(searchParams.get('page') || '1', 10) || 1;
    const limit = Number.parseInt(searchParams.get('limit') || '25', 10) || 25;

    const result = await listAdminFeedbacks({ status, category, page, limit });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch feedback inbox');
  }
}
