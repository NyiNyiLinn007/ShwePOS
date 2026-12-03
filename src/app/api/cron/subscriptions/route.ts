import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/apiAuth';
import { isValidCronBearerToken } from '@/services/authTokenService';
import { runSubscriptionLifecycleCron } from '@/services/storeManagementService';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!isValidCronBearerToken(authHeader, process.env.CRON_SECRET)) {
      return NextResponse.json({ error: 'Unauthorized cron request' }, { status: 401 });
    }

    const result = await runSubscriptionLifecycleCron();
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Subscription lifecycle cron failed');
  }
}
