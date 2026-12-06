import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/apiAuth';
import { getAllPlanConfigs, getPlatformConfig } from '@/lib/planCache';
import { resolveEffectiveTrialOffer } from '@/lib/planHelpers';

export async function GET() {
  try {
    const [allPlans, platform] = await Promise.all([
      getAllPlanConfigs(),
      getPlatformConfig(),
    ]);

    const offer = resolveEffectiveTrialOffer(platform, allPlans);
    const publicPlans = allPlans
      .filter((p) => p.isPublic)
      .map(({ updatedBy: _redacted, ...rest }) => rest);

    return NextResponse.json(
      {
        plans: publicPlans,
        trial: {
          planCode: offer.planCode,
          planNameEn: offer.planNameEn,
          planNameMm: offer.planNameMm,
          days: offer.days,
        },
        canSelfRegister: offer.canSelfRegister,
        maintenanceMode: offer.maintenanceMode,
        support: {
          phone: platform.supportPhone,
          viber: platform.supportViber,
          email: platform.supportEmail,
        },
        addonPricing: {
          extraProductPackSize: platform.extraProductPackSize,
          extraProductMonthlyMmk: platform.extraProductMonthlyMmk,
          extraProductYearlyMmk: platform.extraProductYearlyMmk,
          extraUserMonthlyMmk: platform.extraUserMonthlyMmk,
          extraUserYearlyMmk: platform.extraUserYearlyMmk,
          extraBranchMonthlyMmk: platform.extraBranchMonthlyMmk,
          extraBranchYearlyMmk: platform.extraBranchYearlyMmk,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to fetch public plans');
  }
}
