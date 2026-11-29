import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireAuth, validateCsrf } from '@/lib/apiAuth';
import { clearSampleDemoData, loadSampleDemoData } from '@/services/onboardingService';

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    const result = await loadSampleDemoData(user);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to load sample demo data');
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requireAuth();
    const result = await clearSampleDemoData(user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to clear sample demo data');
  }
}
