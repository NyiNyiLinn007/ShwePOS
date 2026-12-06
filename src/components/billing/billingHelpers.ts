import type {
  AddonPricingDTO,
  PlanConfigDTO,
  QuotaUsageEvaluation,
  StoreAddonSlots,
} from '@/lib/planHelpers';
import type { SubscriptionInvoiceItem } from '@/components/billing/SubscriptionInvoiceModal';

export type TranslateFn = (keyOrEn: string, mmFallback?: string) => string;

export interface BillingPaymentConfig {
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
}

export interface BillingPaymentRequestItem {
  id: string;
  requestType: string;
  targetPlanCode: string;
  billingCycle: string;
  extraProductQty: number;
  extraProductUnits: number;
  extraUserQty: number;
  extraBranchQty: number;
  amountMmk: number;
  paymentProvider: string;
  transactionRef: string;
  payerPhone: string | null;
  slipImage: string | null;
  notes: string | null;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  submittedByName: string;
}

export interface BillingSummaryData {
  store: {
    id: string;
    name: string;
    slug: string;
    planCode: string;
    effectivePlanCode: string;
    subscriptionStatus: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    graceEndsAt: string | null;
    isOwner: boolean;
    addonSlots: StoreAddonSlots;
  };
  usage: {
    products: QuotaUsageEvaluation;
    users: QuotaUsageEvaluation;
    monthlySales: QuotaUsageEvaluation;
    stores: QuotaUsageEvaluation;
  };
  plans: PlanConfigDTO[];
  addonPricing: AddonPricingDTO;
  paymentConfig: BillingPaymentConfig;
  requests: BillingPaymentRequestItem[];
  invoices: SubscriptionInvoiceItem[];
}

export interface BillingPlanEligibility {
  paidPlans: PlanConfigDTO[];
  selectablePaidPlans: PlanConfigDTO[];
  isIndefiniteActivePaid: boolean;
  reachedPendingLimit: boolean;
}

export function getBillingStatusBadge(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'APPROVED':
      return 'badge-success';
    case 'TRIALING':
    case 'PENDING':
      return 'badge-primary';
    case 'PAST_DUE':
      return 'badge-warning';
    case 'REJECTED':
    case 'SUSPENDED':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

export function deriveBillingPlanEligibility(data: BillingSummaryData): BillingPlanEligibility {
  const paidPlans = data.plans.filter((p) => p.code !== 'FREE' && p.isActive);
  const currentPlanObj = data.plans.find((p) => p.code === data.store.planCode);
  const currentSortOrder = currentPlanObj?.sortOrder ?? 0;
  const isIndefiniteActivePaid =
    data.store.planCode !== 'FREE' &&
    data.store.subscriptionStatus === 'ACTIVE' &&
    !data.store.currentPeriodEnd &&
    !data.store.trialEndsAt;
  const hasActiveFinitePaidPeriod =
    data.store.planCode !== 'FREE' &&
    (data.store.subscriptionStatus === 'ACTIVE' || data.store.subscriptionStatus === 'PAST_DUE') &&
    Boolean(
      data.store.currentPeriodEnd &&
        new Date(data.store.currentPeriodEnd).getTime() > Date.now()
    );
  const selectablePaidPlans = paidPlans.filter((p) => {
    if (isIndefiniteActivePaid && currentPlanObj) {
      return p.sortOrder > currentSortOrder;
    }
    if (hasActiveFinitePaidPeriod && currentPlanObj && p.code !== data.store.planCode) {
      return p.sortOrder >= currentSortOrder;
    }
    return true;
  });

  const pendingSlipCount = data.requests.filter((r) => r.status === 'PENDING').length;

  return {
    paidPlans,
    selectablePaidPlans,
    isIndefiniteActivePaid,
    reachedPendingLimit: pendingSlipCount >= 2,
  };
}

export function getSlipSubmitErrorMessage(
  code: string | undefined,
  error: string | undefined,
  planCode: string,
  t: TranslateFn
): string {
  if (code === 'PLAN_ALREADY_INDEFINITE') {
    return t(
      `Your store already holds an active indefinite ${planCode} plan. Please select a higher-tier plan to upgrade.`,
      `သင့်ဆိုင်တွင် သက်တမ်းကန့်သတ်ချက်မရှိသော ${planCode} Plan ပွင့်နေပြီးဖြစ်ပါသည်။ ပိုမိုမြင့်မားသော Plan သို့သာ အဆင့်မြှင့်တင်နိုင်ပါသည်။`
    );
  }
  if (code === 'PLAN_DOWNGRADE_BLOCKED') {
    return t(
      `Cannot switch to a lower-tier plan while your active ${planCode} period is still valid.`,
      `လက်ရှိ ${planCode} Plan သက်တမ်းကျန်နေသေးချိန်တွင် အဆင့်ပိုနိမ့်သော Plan သို့ မပြောင်းနိုင်ပါ။`
    );
  }
  if (code === 'TOO_MANY_PENDING_REQUESTS') {
    return t(
      'You already have pending payment requests under review. Please wait for approval.',
      'စစ်ဆေးနေဆဲ ငွေလွှဲဘောင်ချာ ၂ ခု ရှိနေပြီးဖြစ်ပါသည်။ အတည်ပြုပြီးသည်အထိ ခေတ္တစောင့်ဆိုင်းပေးပါ။'
    );
  }
  if (code === 'DUPLICATE_TRANSACTION_REF') {
    return t(
      'This transaction reference has already been submitted. Please verify your payment reference.',
      'ဤငွေလွှဲနံပါတ်ကို ယခင်က တင်သွင်းပြီးဖြစ်ပါသည်။ ငွေလွှဲနံပါတ်ကို ပြန်လည်စစ်ဆေးပါ။'
    );
  }
  if (code === 'ADDON_REQUIRES_PAID_PLAN') {
    return t(
      'Extra products, staff users, and branches require an active Paid Plan (PRO). Please upgrade to PRO first.',
      'ကုန်ပစ္စည်းအပို၊ ဝန်ထမ်းအပိုနှင့် ဆိုင်ခွဲအပို ဝယ်ယူရန် Paid Plan (PRO) အရင် အဆင့်မြှင့်ရန် လိုအပ်ပါသည်။'
    );
  }
  if (code === 'STORE_SUSPENDED') {
    return t(
      'Your store is currently suspended. Please contact ShwePOS support.',
      'သင့်ဆိုင်အား ယာယီရပ်ဆိုင်းထားပါသည်။ ShwePOS ဝန်ဆောင်မှုဌာနသို့ ဆက်သွယ်ပါ။'
    );
  }
  return error || t('Failed to submit payment slip', 'ငွေလွှဲဘောင်ချာ တင်သွင်းမရပါ');
}

export function getVoucherRedeemErrorMessage(
  code: string | undefined,
  error: string | undefined,
  planCode: string,
  t: TranslateFn
): string {
  if (code === 'PLAN_ALREADY_INDEFINITE') {
    return t(
      `Your store already holds an active indefinite ${planCode} plan. Only higher-tier vouchers can be redeemed.`,
      `သင့်ဆိုင်တွင် သက်တမ်းကန့်သတ်ချက်မရှိသော ${planCode} Plan ပွင့်နေပြီးဖြစ်ပါသည်။ ပိုမိုမြင့်မားသော Plan Voucher များကိုသာ အသုံးပြုနိုင်ပါသည်။`
    );
  }
  if (code === 'PLAN_DOWNGRADE_BLOCKED') {
    return t(
      `Cannot redeem a lower-tier voucher while your active ${planCode} period is still valid.`,
      `လက်ရှိ ${planCode} Plan သက်တမ်းကျန်နေသေးချိန်တွင် အဆင့်ပိုနိမ့်သော Voucher ကို အသုံးမပြုနိုင်ပါ။`
    );
  }
  return error || t('Invalid voucher code', 'Voucher ကုဒ် မမှန်ကန်ပါ');
}
