import type { PlanFeatureFlags, PlanFeatureKey } from '@/lib/permissions';
import { getMyanmarDateKey, getMyanmarDateParts, parseMyanmarDateBoundary } from '@/lib/utils';

export type QuotaKey =
  | 'maxProducts'
  | 'maxUsers'
  | 'maxMonthlySales'
  | 'maxStores'
  | 'reportHistoryDays';

export interface PlanQuotas {
  maxProducts: number;
  maxUsers: number;
  maxMonthlySales: number;
  maxStores: number;
  reportHistoryDays: number;
}

export interface PlanConfigDTO {
  code: string;
  nameEn: string;
  nameMm: string;
  descriptionEn: string | null;
  descriptionMm: string | null;
  badgeTextEn: string | null;
  badgeTextMm: string | null;
  monthlyPriceMmk: number;
  yearlyPriceMmk: number;
  sortOrder: number;
  isPublic: boolean;
  isActive: boolean;
  maxProducts: number;
  maxUsers: number;
  maxMonthlySales: number;
  maxStores: number;
  reportHistoryDays: number;
  features: PlanFeatureFlags;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AddonPricingDTO {
  extraProductPackSize: number;
  extraProductMonthlyMmk: number;
  extraProductYearlyMmk: number;
  extraUserMonthlyMmk: number;
  extraUserYearlyMmk: number;
  extraBranchMonthlyMmk: number;
  extraBranchYearlyMmk: number;
}

export interface StoreAddonSlots {
  extraProductSlots: number;
  extraProductSlotsEndsAt: string | null;
  extraUserSlots: number;
  extraUserSlotsEndsAt: string | null;
  extraBranchSlots: number;
  extraBranchSlotsEndsAt: string | null;
  activeExtraProductSlots: number;
  activeExtraUserSlots: number;
  activeExtraBranchSlots: number;
}

export interface PlatformConfigDTO extends AddonPricingDTO {
  id: string;
  defaultTrialPlanCode: string;
  defaultTrialDays: number;
  gracePeriodDays: number;
  kbzPayName: string | null;
  kbzPayPhone: string | null;
  kbzPayQrImage: string | null;
  wavePayName: string | null;
  wavePayPhone: string | null;
  wavePayQrImage: string | null;
  bankTransferNotes: string | null;
  supportPhone: string | null;
  supportViber: string | null;
  supportEmail: string | null;
  allowSelfRegistration: boolean;
  requireEmailVerification: boolean;
  maintenanceMode: boolean;
  announcementBannerEn: string | null;
  announcementBannerMm: string | null;
  updatedAt: string;
}

export interface PlanFeatureDefinition {
  key: PlanFeatureKey;
  labelEn: string;
  labelMm: string;
  descriptionEn: string;
  descriptionMm: string;
  recommendedPlan: 'PRO';
}

export const PLAN_FEATURE_DEFINITIONS: readonly PlanFeatureDefinition[] = [
  {
    key: 'creditLedger',
    labelEn: 'Customer Credit Ledger (AR)',
    labelMm: 'ဖောက်သည် အကြွေးစာရင်း (AR)',
    descriptionEn: 'Sell on credit, enforce credit limits, print statements & send reminders.',
    descriptionMm: 'အကြွေးရောင်းချခြင်း၊ အကြွေးကန့်သတ်ချက်နှင့် စာရင်းရှင်းတမ်း ထုတ်ပေးနိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'suppliersAndPurchases',
    labelEn: 'Suppliers & Purchase Orders',
    labelMm: 'ပေးသွင်းသူနှင့် အဝယ်စာရင်း (PO)',
    descriptionEn: 'Manage suppliers, goods receiving POs, automatic stock-in & accounts payable.',
    descriptionMm: 'ပေးသွင်းသူများ၊ အဝယ်ဘောင်ချာ (PO) နှင့် ပေးရန်အကြွေးစာရင်း စီမံနိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'stocktake',
    labelEn: 'Physical Stocktake',
    labelMm: 'ကုန်လက်ကျန် စစ်ဆေးခြင်း',
    descriptionEn: 'Barcode scan-to-count inventory audits, live variance valuation & batch adjustment.',
    descriptionMm: 'ဘားကုဒ်စကန်ဖြင့် ကုန်လက်ကျန်ရေတွက်ခြင်းနှင့် ကွာဟချက်စာရင်း ထုတ်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'promotions',
    labelEn: 'Promotions & Auto-Discounts',
    labelMm: 'ပရိုမိုးရှင်းနှင့် အလိုအလျောက်လျှော့ဈေး',
    descriptionEn: 'Run Buy X Get Y, Min Spend, Percentage/Fixed discounts & promo codes at POS.',
    descriptionMm: 'Buy X Get Y၊ အနည်းဆုံးဝယ်ယူငွေ လျှော့ဈေးနှင့် Promo Code များ သတ်မှတ်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'quotations',
    labelEn: 'Wholesale Quotations (Proforma)',
    labelMm: 'လက်ကား ဈေးနှုန်းကမ်းလှမ်းလွှာ',
    descriptionEn: 'Create A4 proforma quotations and load them into the POS cart in one click.',
    descriptionMm: 'A4 ဈေးနှုန်းကမ်းလှမ်းလွှာ ထုတ်ပြီး POS Cart သို့ တစ်ချက်တည်း ပြောင်းနိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'loyaltyPoints',
    labelEn: 'Customer Loyalty Points',
    labelMm: 'ဖောက်သည် အမှတ်စုစနစ်',
    descriptionEn: 'Automatically award and redeem customer loyalty points at checkout.',
    descriptionMm: 'အရောင်းတိုင်းတွင် ဖောက်သည်အမှတ်စုပေးခြင်းနှင့် လျှော့ဈေးပြန်လဲပေးခြင်း လုပ်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'multiUnitPackaging',
    labelEn: 'Multi-Unit Packaging',
    labelMm: 'ယူနစ်မျိုးစုံ ရောင်းချမှု',
    descriptionEn: 'Sell the same product by piece, pack, dozen, or carton with automatic stock conversion.',
    descriptionMm: 'တစ်ခုချင်း၊ တစ်ဒါဇင်၊ တစ်ဖာ စသဖြင့် ယူနစ်မျိုးစုံ ဘားကုဒ်နှင့် ဈေးနှုန်းသတ်မှတ်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'advancedReports',
    labelEn: 'Advanced Analytics Reports',
    labelMm: 'အဆင့်မြင့် ခွဲခြမ်းစိတ်ဖြာ အစီရင်ခံစာ',
    descriptionEn: 'Unlock Inventory Valuation, Dead Stock, Auto-Reorder, AR/AP Aging & Cashier Risk reports.',
    descriptionMm: 'ကုန်လက်ကျန်တန်ဖိုး၊ အရောင်းနှေးပစ္စည်း၊ AR/AP Aging နှင့် ဝန်ထမ်းစွမ်းဆောင်ရည် ကြည့်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'customRoles',
    labelEn: 'Custom Staff Roles & Matrix',
    labelMm: 'စိတ်ကြိုက် ရာထူးနှင့် ခွင့်ပြုချက်များ',
    descriptionEn: 'Create custom store roles with per-module View, Edit & Delete access controls.',
    descriptionMm: 'ဖောင်တစ်ခုချင်းစီအလိုက် View/Edit/Delete ခွင့်ပြုချက်ပါ စိတ်ကြိုက်ရာထူး ဖန်တီးနိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'customerDisplay',
    labelEn: 'Dual-Screen Customer Display',
    labelMm: 'ဖောက်သည်ကြည့် မျက်နှာပြင် (/pos/display)',
    descriptionEn: 'Live second-screen checkout display with scanned items & enlarged QR payment view.',
    descriptionMm: 'ဖောက်သည်ဘက်မှ ဝယ်ယူပစ္စည်းစာရင်းနှင့် QR ငွေပေးချေမှုကို တိုက်ရိုက်ကြည့်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'offlineQueue',
    labelEn: 'Offline POS Queue & Auto-Sync',
    labelMm: 'အင်တာနက်မရှိချိန် အရောင်းသိမ်းစနစ်',
    descriptionEn: 'Continue selling during internet outages with automatic background sync on reconnect.',
    descriptionMm: 'အင်တာနက်ပြတ်တောက်ချိန်တွင် ဆက်ရောင်းနိုင်ပြီး ပြန်ချိတ်မိပါက အလိုအလျောက် Sync လုပ်ပေးသည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'dataMigration',
    labelEn: 'Excel Backup & Data Migration',
    labelMm: 'Excel Backup နှင့် ဒေတာပြောင်းရွှေ့မှု',
    descriptionEn: 'Export and import complete 24-sheet Excel workbooks for backup or store onboarding.',
    descriptionMm: 'စာရင်းဇယား ၂၄ ခုလုံးကို Excel ဖြင့် Backup ထုတ်ယူခြင်းနှင့် ပြန်လည်သွင်းယူခြင်း လုပ်နိုင်သည်။',
    recommendedPlan: 'PRO',
  },
  {
    key: 'auditLogs',
    labelEn: 'Security Audit Trail',
    labelMm: 'လုံခြုံရေး စစ်ဆေးရေးမှတ်တမ်း',
    descriptionEn: 'Track price overrides, voids, refunds, stock adjustments & staff permission changes.',
    descriptionMm: 'ဈေးပြင်ခြင်း၊ ဘောင်ချာဖျက်ခြင်းနှင့် စနစ်ပြောင်းလဲမှုမှတ်တမ်းအားလုံးကို စစ်ဆေးနိုင်သည်။',
    recommendedPlan: 'PRO',
  },
] as const;

export const QUOTA_DEFINITIONS: ReadonlyArray<{
  key: QuotaKey;
  labelEn: string;
  labelMm: string;
  unitEn: string;
  unitMm: string;
}> = [
  {
    key: 'maxProducts',
    labelEn: 'Active Products',
    labelMm: 'ကုန်ပစ္စည်း အရေအတွက်',
    unitEn: 'products',
    unitMm: 'မျိုး',
  },
  {
    key: 'maxUsers',
    labelEn: 'Staff Members',
    labelMm: 'ဝန်ထမ်း အရေအတွက်',
    unitEn: 'users',
    unitMm: 'ဦး',
  },
  {
    key: 'maxMonthlySales',
    labelEn: 'Monthly Sales Bills',
    labelMm: 'လစဉ် အရောင်းဘောင်ချာ',
    unitEn: 'bills/mo',
    unitMm: 'စောင်/လ',
  },
  {
    key: 'maxStores',
    labelEn: 'Store Branches',
    labelMm: 'ဆိုင်ခွဲ အရေအတွက်',
    unitEn: 'stores',
    unitMm: 'ဆိုင်',
  },
  {
    key: 'reportHistoryDays',
    labelEn: 'Report History Window',
    labelMm: 'အစီရင်ခံစာ ကြည့်နိုင်သောရက်',
    unitEn: 'days',
    unitMm: 'ရက်',
  },
];

export function getPlanFeatureDefinition(key: PlanFeatureKey): PlanFeatureDefinition {
  return (
    PLAN_FEATURE_DEFINITIONS.find((f) => f.key === key) ?? {
      key,
      labelEn: key,
      labelMm: key,
      descriptionEn: 'Upgrade your plan to unlock this feature.',
      descriptionMm: 'ဤလုပ်ဆောင်ချက်ကို အသုံးပြုရန် Plan အဆင့်မြှင့်တင်ပါ။',
      recommendedPlan: 'PRO',
    }
  );
}

export function isUnlimitedQuota(limit: number): boolean {
  return limit < 0;
}

export interface QuotaUsageEvaluation {
  current: number;
  limit: number;
  unlimited: boolean;
  remaining: number | null;
  percentUsed: number;
  isAtOrOverLimit: boolean;
}

export function evaluateQuotaUsage(current: number, limit: number): QuotaUsageEvaluation {
  const safeCurrent = Math.max(0, Math.floor(current));
  if (isUnlimitedQuota(limit)) {
    return {
      current: safeCurrent,
      limit,
      unlimited: true,
      remaining: null,
      percentUsed: 0,
      isAtOrOverLimit: false,
    };
  }
  const safeLimit = Math.max(0, Math.floor(limit));
  const remaining = Math.max(0, safeLimit - safeCurrent);
  const percentUsed =
    safeLimit === 0 ? 100 : Math.min(100, Math.round((safeCurrent / safeLimit) * 100));
  return {
    current: safeCurrent,
    limit: safeLimit,
    unlimited: false,
    remaining,
    percentUsed,
    isAtOrOverLimit: safeCurrent >= safeLimit,
  };
}

/**
 * Returns Myanmar (UTC+6:30) current calendar month boundaries [start, end] as UTC Dates.
 */
export function getMyanmarCurrentMonthRange(now = new Date()): { start: Date; end: Date } {
  const parts = getMyanmarDateParts(now);
  const yyyy = parts.year;
  const mm = String(parts.month + 1).padStart(2, '0');
  const lastDay = new Date(Date.UTC(yyyy, parts.month + 1, 0)).getUTCDate();
  const ddLast = String(lastDay).padStart(2, '0');

  const start = parseMyanmarDateBoundary(`${yyyy}-${mm}-01`, false) ?? now;
  const end = parseMyanmarDateBoundary(`${yyyy}-${mm}-${ddLast}`, true) ?? now;
  return { start, end };
}

function formatMyanmarCalendarDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(Date.UTC(year, monthIndex, day));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export interface ReportDateClampResult {
  effectiveStartDate: string;
  effectiveEndDate: string;
  earliestAllowedDate: string | null;
  reportHistoryDays: number;
  wasClamped: boolean;
}

/**
 * Enforces PlanConfig.reportHistoryDays in Myanmar timezone (Asia/Yangon, UTC+6:30).
 * When reportHistoryDays < 0 (unlimited), dates pass through unchanged.
 */
export function clampReportDateRange(params: {
  startDate?: string | null;
  endDate?: string | null;
  reportHistoryDays: number;
  now?: Date;
}): ReportDateClampResult {
  const { reportHistoryDays, now = new Date() } = params;
  const parts = getMyanmarDateParts(now);
  const todayStr = formatMyanmarCalendarDate(parts.year, parts.month, parts.day);
  const defaultMonthStart = `${parts.year}-${String(parts.month + 1).padStart(2, '0')}-01`;

  const rawStart = params.startDate?.trim() || defaultMonthStart;
  const rawEnd = params.endDate?.trim() || todayStr;

  // Normalize any non-ISO date format (e.g. "Jan 1, 2020", "2020/01/01") into canonical YYYY-MM-DD
  // in Myanmar time before clamping so lexicographical comparisons can never be bypassed (H-13).
  const parsedStart = parseMyanmarDateBoundary(rawStart, false);
  const parsedEnd = parseMyanmarDateBoundary(rawEnd, true);

  let effectiveStartDate = parsedStart ? getMyanmarDateKey(parsedStart) : rawStart;
  let effectiveEndDate = parsedEnd ? getMyanmarDateKey(parsedEnd) : rawEnd;

  if (isUnlimitedQuota(reportHistoryDays) || reportHistoryDays <= 0) {
    return {
      effectiveStartDate,
      effectiveEndDate,
      earliestAllowedDate: null,
      reportHistoryDays,
      wasClamped: false,
    };
  }

  const earliestAllowedDate = formatMyanmarCalendarDate(
    parts.year,
    parts.month,
    parts.day - (reportHistoryDays - 1)
  );

  // Leave unparseable or reversed ranges uncollapsed so callers reject them with HTTP 400
  if (!parsedStart || !parsedEnd || effectiveStartDate > effectiveEndDate) {
    return {
      effectiveStartDate,
      effectiveEndDate,
      earliestAllowedDate,
      reportHistoryDays,
      wasClamped: false,
    };
  }

  let wasClamped = false;
  if (effectiveStartDate < earliestAllowedDate) {
    effectiveStartDate = earliestAllowedDate;
    wasClamped = true;
  }
  if (effectiveEndDate < earliestAllowedDate) {
    effectiveEndDate = earliestAllowedDate;
    wasClamped = true;
  }

  return {
    effectiveStartDate,
    effectiveEndDate,
    earliestAllowedDate,
    reportHistoryDays,
    wasClamped,
  };
}

/**
 * Computes remaining whole calendar days until a future ISO/Date timestamp (rounded up).
 */
export function getRemainingDays(targetDate: string | Date | null | undefined, now = new Date()): number | null {
  if (!targetDate) return null;
  const ts = targetDate instanceof Date ? targetDate.getTime() : new Date(targetDate).getTime();
  if (Number.isNaN(ts)) return null;
  const diffMs = ts - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export interface StoreLifecycleInput {
  planCode: string;
  subscriptionStatus: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  graceEndsAt: Date | null;
  isActive: boolean;
}

export interface StoreLifecycleTransition {
  changed: boolean;
  reason?: 'TRIAL_EXPIRED' | 'ENTERED_GRACE' | 'GRACE_EXPIRED';
  nextPlanCode: string;
  nextStatus: string;
  nextGraceEndsAt: Date | null;
}

/**
 * Pure daily subscription lifecycle transition evaluator (used by /api/cron/subscriptions).
 * Preserves existing data — only updates Store subscription status & planCode.
 */
export function evaluateLifecycleTransition(
  store: StoreLifecycleInput,
  gracePeriodDays: number,
  now = new Date()
): StoreLifecycleTransition {
  const safeGraceDays = Math.max(0, Math.floor(gracePeriodDays));
  const unchanged: StoreLifecycleTransition = {
    changed: false,
    nextPlanCode: store.planCode,
    nextStatus: store.subscriptionStatus,
    nextGraceEndsAt: store.graceEndsAt,
  };

  if (!store.isActive || store.subscriptionStatus === 'SUSPENDED' || store.planCode === 'FREE') {
    return unchanged;
  }

  if (store.subscriptionStatus === 'TRIALING') {
    if (store.trialEndsAt && store.trialEndsAt.getTime() < now.getTime()) {
      return {
        changed: true,
        reason: 'TRIAL_EXPIRED',
        nextPlanCode: 'FREE',
        nextStatus: 'EXPIRED',
        nextGraceEndsAt: null,
      };
    }
    return unchanged;
  }

  if (store.subscriptionStatus === 'ACTIVE') {
    if (store.currentPeriodEnd && store.currentPeriodEnd.getTime() < now.getTime()) {
      if (safeGraceDays > 0) {
        const computedGraceEnd = new Date(
          store.currentPeriodEnd.getTime() + safeGraceDays * 24 * 60 * 60 * 1000
        );
        if (computedGraceEnd.getTime() >= now.getTime()) {
          return {
            changed: true,
            reason: 'ENTERED_GRACE',
            nextPlanCode: store.planCode,
            nextStatus: 'PAST_DUE',
            nextGraceEndsAt: computedGraceEnd,
          };
        }
      }
      return {
        changed: true,
        reason: 'GRACE_EXPIRED',
        nextPlanCode: 'FREE',
        nextStatus: 'EXPIRED',
        nextGraceEndsAt: null,
      };
    }
    return unchanged;
  }

  if (store.subscriptionStatus === 'PAST_DUE') {
    const deadline =
      store.graceEndsAt ??
      (store.currentPeriodEnd && safeGraceDays > 0
        ? new Date(store.currentPeriodEnd.getTime() + safeGraceDays * 24 * 60 * 60 * 1000)
        : store.currentPeriodEnd);
    if (deadline && deadline.getTime() < now.getTime()) {
      return {
        changed: true,
        reason: 'GRACE_EXPIRED',
        nextPlanCode: 'FREE',
        nextStatus: 'EXPIRED',
        nextGraceEndsAt: null,
      };
    }
    return unchanged;
  }

  return unchanged;
}

export interface EffectiveTrialOffer {
  planCode: string;
  planNameEn: string;
  planNameMm: string;
  days: number;
  canSelfRegister: boolean;
  maintenanceMode: boolean;
}

/**
 * Resolves the live trial offer & signup availability shown across public marketing,
 * pricing, legal, and authentication pages so UI copy matches registerSelfServiceAccount (M-13).
 */
export function resolveEffectiveTrialOffer(
  platformConfig: {
    defaultTrialPlanCode: string;
    defaultTrialDays: number;
    allowSelfRegistration: boolean;
    maintenanceMode: boolean;
  },
  plans: Array<{ code: string; nameEn?: string; nameMm?: string; isActive?: boolean }>
): EffectiveTrialOffer {
  const candidateCode = (platformConfig.defaultTrialPlanCode || 'PRO').trim().toUpperCase();
  const days = Math.max(0, Math.floor(platformConfig.defaultTrialDays ?? 0));
  const matchedPlan = plans.find(
    (p) => p.code.toUpperCase() === candidateCode && p.isActive !== false && p.code !== 'FREE'
  );
  const hasTrial = Boolean(matchedPlan && days > 0);

  return {
    planCode: hasTrial && matchedPlan ? matchedPlan.code : 'FREE',
    planNameEn: hasTrial && matchedPlan ? matchedPlan.nameEn || matchedPlan.code : 'Free',
    planNameMm: hasTrial && matchedPlan ? matchedPlan.nameMm || matchedPlan.code : 'Free',
    days: hasTrial ? days : 0,
    canSelfRegister: Boolean(
      platformConfig.allowSelfRegistration && !platformConfig.maintenanceMode
    ),
    maintenanceMode: Boolean(platformConfig.maintenanceMode),
  };
}

/**
 * Computes new subscription period [periodStart, periodEnd] when approving a slip or redeeming a voucher.
 * If the store is actively on the SAME plan with remaining paid or trial days, extends seamlessly from
 * the remaining period end so customers never lose paid or trial time.
 */
export function computeNextSubscriptionPeriod(params: {
  currentPlanCode: string;
  currentStatus: string;
  currentPeriodEnd: Date | null;
  trialEndsAt?: Date | null;
  targetPlanCode: string;
  durationDays: number;
  now?: Date;
}): { periodStart: Date; periodEnd: Date } {
  const {
    currentPlanCode,
    currentStatus,
    currentPeriodEnd,
    trialEndsAt = null,
    targetPlanCode,
    durationDays,
    now = new Date(),
  } = params;

  const isSamePlan = currentPlanCode === targetPlanCode;
  const shouldStackPaid =
    isSamePlan &&
    (currentStatus === 'ACTIVE' || currentStatus === 'PAST_DUE') &&
    currentPeriodEnd !== null &&
    currentPeriodEnd.getTime() > now.getTime();
  const shouldStackTrial =
    isSamePlan &&
    currentStatus === 'TRIALING' &&
    trialEndsAt !== null &&
    trialEndsAt.getTime() > now.getTime();

  const periodStart = shouldStackPaid
    ? currentPeriodEnd!
    : shouldStackTrial
      ? trialEndsAt!
      : now;
  const periodEnd = new Date(periodStart.getTime() + durationDays * 24 * 60 * 60 * 1000);
  return { periodStart, periodEnd };
}

/**
 * Evaluates active recurring extra-user & extra-branch add-on slots.
 * Enforces paid-plan requirement: stores on FREE (or expired back to FREE) get 0 active add-ons.
 */
export function computeActiveAddonSlots(params: {
  effectivePlanCode: string;
  extraProductSlots?: number;
  extraProductSlotsEndsAt?: Date | string | null;
  extraUserSlots: number;
  extraUserSlotsEndsAt: Date | string | null;
  extraBranchSlots: number;
  extraBranchSlotsEndsAt: Date | string | null;
  gracePeriodDays?: number;
  now?: Date;
}): {
  activeExtraProductSlots: number;
  activeExtraUserSlots: number;
  activeExtraBranchSlots: number;
} {
  const {
    effectivePlanCode,
    extraProductSlots = 0,
    extraProductSlotsEndsAt = null,
    extraUserSlots,
    extraUserSlotsEndsAt,
    extraBranchSlots,
    extraBranchSlotsEndsAt,
    gracePeriodDays = 0,
    now = new Date(),
  } = params;

  if (effectivePlanCode.trim().toUpperCase() === 'FREE') {
    return {
      activeExtraProductSlots: 0,
      activeExtraUserSlots: 0,
      activeExtraBranchSlots: 0,
    };
  }

  const safeGraceMs = Math.max(0, Math.floor(gracePeriodDays)) * 86_400_000;
  const isSlotActive = (count: number, endsAt: Date | string | null): boolean => {
    if (!Number.isFinite(count) || count <= 0) return false;
    if (!endsAt) return true; // Indefinite admin-granted slot
    const endDate = typeof endsAt === 'string' ? new Date(endsAt) : endsAt;
    if (Number.isNaN(endDate.getTime())) return false;
    return endDate.getTime() + safeGraceMs >= now.getTime();
  };

  return {
    activeExtraProductSlots: isSlotActive(extraProductSlots, extraProductSlotsEndsAt)
      ? Math.max(0, Math.floor(extraProductSlots))
      : 0,
    activeExtraUserSlots: isSlotActive(extraUserSlots, extraUserSlotsEndsAt)
      ? Math.max(0, Math.floor(extraUserSlots))
      : 0,
    activeExtraBranchSlots: isSlotActive(extraBranchSlots, extraBranchSlotsEndsAt)
      ? Math.max(0, Math.floor(extraBranchSlots))
      : 0,
  };
}

/**
 * Combines base plan quotas with active paid extra-product, extra-user & extra-branch add-on slots.
 */
export function computeEffectiveStoreQuotas(params: {
  baseQuotas: PlanQuotas;
  effectivePlanCode: string;
  extraProductSlots?: number;
  extraProductSlotsEndsAt?: Date | string | null;
  extraUserSlots: number;
  extraUserSlotsEndsAt: Date | string | null;
  extraBranchSlots: number;
  extraBranchSlotsEndsAt: Date | string | null;
  gracePeriodDays?: number;
  now?: Date;
}): {
  quotas: PlanQuotas;
  activeExtraProductSlots: number;
  activeExtraUserSlots: number;
  activeExtraBranchSlots: number;
} {
  const {
    activeExtraProductSlots,
    activeExtraUserSlots,
    activeExtraBranchSlots,
  } = computeActiveAddonSlots({
    effectivePlanCode: params.effectivePlanCode,
    extraProductSlots: params.extraProductSlots ?? 0,
    extraProductSlotsEndsAt: params.extraProductSlotsEndsAt ?? null,
    extraUserSlots: params.extraUserSlots,
    extraUserSlotsEndsAt: params.extraUserSlotsEndsAt,
    extraBranchSlots: params.extraBranchSlots,
    extraBranchSlotsEndsAt: params.extraBranchSlotsEndsAt,
    gracePeriodDays: params.gracePeriodDays,
    now: params.now,
  });

  const quotas: PlanQuotas = {
    ...params.baseQuotas,
    maxProducts: isUnlimitedQuota(params.baseQuotas.maxProducts)
      ? -1
      : params.baseQuotas.maxProducts + activeExtraProductSlots,
    maxUsers: isUnlimitedQuota(params.baseQuotas.maxUsers)
      ? -1
      : params.baseQuotas.maxUsers + activeExtraUserSlots,
    maxStores: isUnlimitedQuota(params.baseQuotas.maxStores)
      ? -1
      : params.baseQuotas.maxStores + activeExtraBranchSlots,
  };

  return {
    quotas,
    activeExtraProductSlots,
    activeExtraUserSlots,
    activeExtraBranchSlots,
  };
}

/**
 * Authoritative deterministic billing calculator for both PLAN_UPGRADE (with optional add-ons)
 * and standalone ADDON payment requests.
 */
export function calculateBillingRequestAmount(params: {
  requestType: 'PLAN_UPGRADE' | 'ADDON';
  billingCycle: 'MONTHLY' | 'YEARLY';
  planMonthlyMmk: number;
  planYearlyMmk: number;
  addonPricing: AddonPricingDTO;
  extraProductQty?: number;
  extraUserQty: number;
  extraBranchQty: number;
}): {
  basePlanMmk: number;
  extraProductsMmk: number;
  extraUsersMmk: number;
  extraBranchesMmk: number;
  totalMmk: number;
} {
  const isYearly = params.billingCycle === 'YEARLY';
  const safeProductPacks = Math.max(0, Math.floor(params.extraProductQty || 0));
  const safeUsers = Math.max(0, Math.floor(params.extraUserQty || 0));
  const safeBranches = Math.max(0, Math.floor(params.extraBranchQty || 0));

  const basePlanMmk =
    params.requestType === 'PLAN_UPGRADE'
      ? Math.max(0, isYearly ? params.planYearlyMmk : params.planMonthlyMmk)
      : 0;
  const productUnit = Math.max(
    0,
    isYearly ? params.addonPricing.extraProductYearlyMmk : params.addonPricing.extraProductMonthlyMmk
  );
  const userUnit = Math.max(
    0,
    isYearly ? params.addonPricing.extraUserYearlyMmk : params.addonPricing.extraUserMonthlyMmk
  );
  const branchUnit = Math.max(
    0,
    isYearly ? params.addonPricing.extraBranchYearlyMmk : params.addonPricing.extraBranchMonthlyMmk
  );

  const extraProductsMmk = safeProductPacks * productUnit;
  const extraUsersMmk = safeUsers * userUnit;
  const extraBranchesMmk = safeBranches * branchUnit;
  return {
    basePlanMmk,
    extraProductsMmk,
    extraUsersMmk,
    extraBranchesMmk,
    totalMmk: basePlanMmk + extraProductsMmk + extraUsersMmk + extraBranchesMmk,
  };
}

/**
 * Computes next recurring add-on slot count and expiry date when approving a slip.
 * - STACK (standalone ADDON purchase): adds new slots to active slots and guarantees at least
 *   durationDays from now without shortening any longer existing expiry.
 * - SYNC_WITH_PLAN (PLAN_UPGRADE with bundled add-ons): keeps max(existingActive, qty) so
 *   renewing a plan + same add-on count does not accidentally double slots, aligned with periodEnd.
 */
export function computeNextAddonSlots(params: {
  existingSlots: number;
  existingEndsAt: Date | null;
  purchasedQty: number;
  durationDays: number;
  mode: 'STACK' | 'SYNC_WITH_PLAN';
  planPeriodEnd?: Date | null;
  now?: Date;
}): { slots: number; endsAt: Date | null } {
  const {
    existingSlots,
    existingEndsAt,
    purchasedQty,
    durationDays,
    mode,
    planPeriodEnd = null,
    now = new Date(),
  } = params;

  const qty = Math.max(0, Math.floor(purchasedQty));
  if (qty === 0) {
    return { slots: existingSlots, endsAt: existingEndsAt };
  }

  const isExistingActive =
    existingSlots > 0 && (!existingEndsAt || existingEndsAt.getTime() > now.getTime());
  const minNewEnd = new Date(now.getTime() + durationDays * 86_400_000);

  if (mode === 'SYNC_WITH_PLAN') {
    const targetEnd = planPeriodEnd && planPeriodEnd.getTime() > minNewEnd.getTime()
      ? planPeriodEnd
      : minNewEnd;
    const endsAt =
      isExistingActive && existingEndsAt && existingEndsAt.getTime() > targetEnd.getTime()
        ? existingEndsAt
        : targetEnd;
    return {
      slots: isExistingActive ? Math.max(existingSlots, qty) : qty,
      endsAt,
    };
  }

  // STACK mode (standalone ADDON purchase)
  const nextSlots = isExistingActive ? existingSlots + qty : qty;
  const endsAt =
    isExistingActive && existingEndsAt && existingEndsAt.getTime() > minNewEnd.getTime()
      ? existingEndsAt
      : minNewEnd;

  return { slots: nextSlots, endsAt };
}

/**
 * Computes how many monthly fees are saved by paying yearly (e.g., 25,000*12=300,000 vs 250,000 => 2 months).
 */
export function computeYearlySavedMonths(monthlyPriceMmk: number, yearlyPriceMmk: number): number {
  if (monthlyPriceMmk <= 0 || yearlyPriceMmk <= 0) return 0;
  const fullYear = monthlyPriceMmk * 12;
  if (yearlyPriceMmk >= fullYear) return 0;
  return Math.round((fullYear - yearlyPriceMmk) / monthlyPriceMmk);
}


