import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/apiAuth';
import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';

export async function GET() {
  try {
    const [plans, platform] = await Promise.all([
      getAllPlanConfigs({ publicOnly: true }),
      getPlatformConfig(),
    ]);

    const publicPlans = plans.map(({ updatedBy: _redacted, ...rest }) => rest);

    return NextResponse.json(
      {
        plans: publicPlans,
        trial: {
          planCode: platform.defaultTrialPlanCode,
          days: platform.defaultTrialDays,
        },
        support: {
          phone: platform.supportPhone,
          viber: platform.supportViber,
          email: platform.supportEmail,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to fetch public plans');
  }
}
