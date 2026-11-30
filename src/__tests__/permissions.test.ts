import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_TRUE_PLAN_FEATURES,
  CASHIER_PERMISSIONS,
  EMPTY_PERMISSIONS,
  FREE_PLAN_FEATURES,
  MANAGER_PERMISSIONS,
  OWNER_PERMISSIONS,
  canManageAllQuotations,
  canManageCustomerCredit,
  canOverrideOtherShifts,
  canProcessSaleRefund,
  canViewAllStoreSales,
  canViewAllStoreShifts,
  computeEffectivePlanCode,
  deriveLegacyRole,
  hasCapability,
  hasEffectiveModuleAccess,
  hasModulePermission,
  isPermissionSubset,
  normalizeRolePermissions,
} from '@/lib/permissions';
import {
  clampReportDateRange,
  computeNextSubscriptionPeriod,
  evaluateLifecycleTransition,
  evaluateQuotaUsage,
  getMyanmarCurrentMonthRange,
  getRemainingDays,
  isUnlimitedQuota,
  resolveEffectiveTrialOffer,
} from '@/lib/planHelpers';
import {
  createSaleSchema,
  createStoreRoleSchema,
  createUserSchema,
  generateVouchersSchema,
  registerAccountSchema,
  resetPasswordSchema,
  submitSubscriptionRequestSchema,
  updatePlanConfigSchema,
  updatePlatformConfigSchema,
} from '@/lib/validations';
import { calculateSinglePromotionDiscount } from '@/lib/promotionEngine';
import {
  buildOtpEmailTemplate,
  maskEmailAddress,
  resolveEmailProvider,
} from '@/lib/mailer';
import {
  generateSixDigitOtp,
  hashOtpToken,
  isValidCronBearerToken,
  timingSafeHashEqual,
} from '@/services/authTokenService';
import {
  generateSubscriptionInvoiceNumber,
  generateVoucherCodeString,
} from '@/services/billingService';
import { isPublicPath } from '@/lib/auth.config';

describe('Custom Store Role & Permission Matrix', () => {
  it('enforces view=true invariant whenever edit or delete is granted', () => {
    const normalized = normalizeRolePermissions({
      modules: {
        products: { view: false, edit: true, delete: false },
        sales: { view: false, edit: false, delete: true },
      },
      capabilities: {
        posPriceOverride: true,
      },
    });

    assert.deepEqual(normalized.modules.products, { view: true, edit: true, delete: false });
    assert.deepEqual(normalized.modules.sales, { view: true, edit: false, delete: true });
    assert.deepEqual(normalized.modules.reports, { view: false, edit: false, delete: false });
    assert.equal(normalized.capabilities.posPriceOverride, true);
    assert.equal(normalized.capabilities.viewCostAndProfit, false);
  });

  it('supports custom role with view-only form1 and view+edit form2', () => {
    const role1 = normalizeRolePermissions({
      ...EMPTY_PERMISSIONS,
      modules: {
        ...EMPTY_PERMISSIONS.modules,
        products: { view: true, edit: false, delete: false },
        sales: { view: true, edit: true, delete: false },
      },
      capabilities: {
        viewCostAndProfit: false,
        posPriceOverride: false,
        processRefundVoid: false,
        exportData: false,
      },
    });

    assert.equal(hasModulePermission(role1, 'products', 'view'), true);
    assert.equal(hasModulePermission(role1, 'products', 'edit'), false);
    assert.equal(hasModulePermission(role1, 'products', 'delete'), false);
    assert.equal(hasModulePermission(role1, 'sales', 'view'), true);
    assert.equal(hasModulePermission(role1, 'sales', 'edit'), true);
    assert.equal(hasModulePermission(role1, 'sales', 'delete'), false);
    assert.equal(hasModulePermission(role1, 'reports', 'view'), false);
    assert.equal(hasCapability(role1, 'posPriceOverride'), false);
  });

  it('always grants store owners full module and capability permissions', () => {
    assert.equal(hasModulePermission(EMPTY_PERMISSIONS, 'settings', 'delete', true), true);
    assert.equal(hasCapability(EMPTY_PERMISSIONS, 'processRefundVoid', true), true);
    assert.equal(deriveLegacyRole(null, true, EMPTY_PERMISSIONS), 'ADMIN');
  });

  it('intersects Store Plan Entitlement and StoreRole permissions accurately', () => {
    const freeOwnerStocktake = hasEffectiveModuleAccess({
      permissions: OWNER_PERMISSIONS,
      planFeatures: FREE_PLAN_FEATURES,
      module: 'stocktake',
      action: 'view',
      isOwner: true,
    });
    assert.deepEqual(freeOwnerStocktake, { allowed: false, reason: 'PLAN_LOCKED' });

    const proManagerStocktake = hasEffectiveModuleAccess({
      permissions: MANAGER_PERMISSIONS,
      planFeatures: ALL_TRUE_PLAN_FEATURES,
      module: 'stocktake',
      action: 'edit',
    });
    assert.deepEqual(proManagerStocktake, { allowed: true });

    const proCashierStocktake = hasEffectiveModuleAccess({
      permissions: CASHIER_PERMISSIONS,
      planFeatures: ALL_TRUE_PLAN_FEATURES,
      module: 'stocktake',
      action: 'view',
    });
    assert.deepEqual(proCashierStocktake, { allowed: false, reason: 'ROLE_DENIED' });

    const freeCashierPos = hasEffectiveModuleAccess({
      permissions: CASHIER_PERMISSIONS,
      planFeatures: FREE_PLAN_FEATURES,
      module: 'pos',
      action: 'edit',
    });
    assert.deepEqual(freeCashierPos, { allowed: true });
  });
});

describe('Lazy Subscription Plan Lifecycle Evaluator', () => {
  const now = new Date('2026-11-29T12:00:00Z');

  it('keeps PRO during an active 14-day trial and downgrades to FREE after trialEndsAt', () => {
    const activeTrial = computeEffectivePlanCode(
      {
        planCode: 'PRO',
        subscriptionStatus: 'TRIALING',
        trialEndsAt: new Date('2026-12-05T00:00:00Z'),
        currentPeriodEnd: null,
        graceEndsAt: null,
      },
      now
    );
    assert.deepEqual(activeTrial, { effectivePlanCode: 'PRO', effectiveStatus: 'TRIALING' });

    const expiredTrial = computeEffectivePlanCode(
      {
        planCode: 'PRO',
        subscriptionStatus: 'TRIALING',
        trialEndsAt: new Date('2026-11-28T23:59:59Z'),
        currentPeriodEnd: null,
        graceEndsAt: null,
      },
      now
    );
    assert.deepEqual(expiredTrial, { effectivePlanCode: 'FREE', effectiveStatus: 'EXPIRED' });
  });

  it('honors grace period before downgrading expired paid plans to FREE', () => {
    const inGrace = computeEffectivePlanCode(
      {
        planCode: 'BUSINESS',
        subscriptionStatus: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-28T00:00:00Z'),
        graceEndsAt: new Date('2026-12-01T00:00:00Z'),
      },
      now
    );
    assert.deepEqual(inGrace, { effectivePlanCode: 'BUSINESS', effectiveStatus: 'PAST_DUE' });

    const pastGrace = computeEffectivePlanCode(
      {
        planCode: 'BUSINESS',
        subscriptionStatus: 'PAST_DUE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-25T00:00:00Z'),
        graceEndsAt: new Date('2026-11-28T00:00:00Z'),
      },
      now
    );
    assert.deepEqual(pastGrace, { effectivePlanCode: 'FREE', effectiveStatus: 'EXPIRED' });
  });

  it('always returns FREE/SUSPENDED for suspended stores', () => {
    const suspended = computeEffectivePlanCode(
      {
        planCode: 'BUSINESS',
        subscriptionStatus: 'SUSPENDED',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2027-01-01T00:00:00Z'),
        graceEndsAt: null,
      },
      now
    );
    assert.deepEqual(suspended, { effectivePlanCode: 'FREE', effectiveStatus: 'SUSPENDED' });
  });
});

describe('Dynamic Plan Engine, Quotas & Report History Clamping', () => {
  it('evaluates finite and unlimited (-1) quotas with graceful over-limit detection', () => {
    assert.equal(isUnlimitedQuota(-1), true);
    assert.equal(isUnlimitedQuota(100), false);

    const unlimited = evaluateQuotaUsage(5000, -1);
    assert.equal(unlimited.unlimited, true);
    assert.equal(unlimited.isAtOrOverLimit, false);
    assert.equal(unlimited.remaining, null);

    const under = evaluateQuotaUsage(45, 100);
    assert.equal(under.isAtOrOverLimit, false);
    assert.equal(under.remaining, 55);
    assert.equal(under.percentUsed, 45);

    // Graceful downgrade: store had 150 products on PRO, downgraded to FREE (100)
    const overLimit = evaluateQuotaUsage(150, 100);
    assert.equal(overLimit.isAtOrOverLimit, true);
    assert.equal(overLimit.remaining, 0);
    assert.equal(overLimit.percentUsed, 100);
  });

  it('clamps report date ranges in Myanmar timezone (UTC+6:30) and leaves unlimited plans untouched', () => {
    // 2026-11-29 18:00 UTC === 2026-11-30 00:30 Asia/Yangon
    const lateUtcNow = new Date('2026-11-29T18:00:00Z');

    const clamped = clampReportDateRange({
      startDate: '2026-01-01',
      endDate: '2026-11-30',
      reportHistoryDays: 30,
      now: lateUtcNow,
    });
    assert.equal(clamped.wasClamped, true);
    assert.equal(clamped.earliestAllowedDate, '2026-11-01');
    assert.equal(clamped.effectiveStartDate, '2026-11-01');
    assert.equal(clamped.effectiveEndDate, '2026-11-30');

    const withinWindow = clampReportDateRange({
      startDate: '2026-11-15',
      endDate: '2026-11-30',
      reportHistoryDays: 30,
      now: lateUtcNow,
    });
    assert.equal(withinWindow.wasClamped, false);
    assert.equal(withinWindow.effectiveStartDate, '2026-11-15');

    const unlimited = clampReportDateRange({
      startDate: '2025-01-01',
      endDate: '2026-11-30',
      reportHistoryDays: -1,
      now: lateUtcNow,
    });
    assert.equal(unlimited.wasClamped, false);
    assert.equal(unlimited.earliestAllowedDate, null);
    assert.equal(unlimited.effectiveStartDate, '2025-01-01');
  });

  it('computes Myanmar calendar month boundaries and remaining trial/grace days accurately', () => {
    // 2026-11-30 18:00 UTC === 2026-12-01 00:30 MMT -> December 2026 in Yangon!
    const dec1Mmt = new Date('2026-11-30T18:00:00Z');
    const { start, end } = getMyanmarCurrentMonthRange(dec1Mmt);
    assert.equal(start.toISOString(), '2026-11-30T17:30:00.000Z');
    assert.equal(end.toISOString(), '2026-12-31T17:29:59.999Z');

    const now = new Date('2026-11-29T10:00:00Z');
    assert.equal(getRemainingDays('2026-12-13T10:00:00Z', now), 14);
    assert.equal(getRemainingDays('2026-11-28T10:00:00Z', now), 0);
    assert.equal(getRemainingDays(null, now), null);
  });

  it('validates Super Admin PlanConfig & PlatformConfig Zod schemas strictly', () => {
    const validPlan = updatePlanConfigSchema.safeParse({
      nameEn: 'Pro',
      nameMm: 'ပရို',
      monthlyPriceMmk: 25000,
      yearlyPriceMmk: 250000,
      sortOrder: 1,
      isPublic: true,
      isActive: true,
      maxProducts: -1,
      maxUsers: 5,
      maxMonthlySales: -1,
      maxStores: 1,
      reportHistoryDays: -1,
      features: ALL_TRUE_PLAN_FEATURES,
    });
    assert.equal(validPlan.success, true);

    const invalidQuotaPlan = updatePlanConfigSchema.safeParse({
      nameEn: 'Broken',
      nameMm: 'Broken',
      monthlyPriceMmk: 0,
      yearlyPriceMmk: 0,
      sortOrder: 0,
      isPublic: true,
      isActive: true,
      maxProducts: 0, // must be -1 or >= 1
      maxUsers: 1,
      maxMonthlySales: 100,
      maxStores: 1,
      reportHistoryDays: 30,
      features: FREE_PLAN_FEATURES,
    });
    assert.equal(invalidQuotaPlan.success, false);

    const xssQrPlatform = updatePlatformConfigSchema.safeParse({
      defaultTrialPlanCode: 'PRO',
      defaultTrialDays: 14,
      gracePeriodDays: 3,
      kbzPayQrImage: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      allowSelfRegistration: true,
      requireEmailVerification: true,
      maintenanceMode: false,
    });
    assert.equal(xssQrPlatform.success, false);
  });
});

describe('Pluggable Mailer, OTP Security & Public Route Whitelist', () => {
  it('resolves EMAIL_PROVIDER with explicit override and SMTP -> Resend -> Dev auto-detection', () => {
    assert.equal(resolveEmailProvider({ EMAIL_PROVIDER: 'resend' }), 'resend');
    assert.equal(resolveEmailProvider({ EMAIL_PROVIDER: 'SMTP' }), 'smtp');
    assert.equal(
      resolveEmailProvider({ SMTP_USER: 'a@gmail.com', SMTP_PASS: 'app-pass' }),
      'smtp'
    );
    assert.equal(resolveEmailProvider({ RESEND_API_KEY: 're_123' }), 'resend');
    assert.equal(resolveEmailProvider({}), 'dev');
  });

  it('generates 6-digit OTPs, hashes them with SHA-256 + email/purpose scoping, and masks emails', () => {
    const code = generateSixDigitOtp();
    assert.match(code, /^\d{6}$/);

    const h1 = hashOtpToken('Owner@Shop.com ', 'EMAIL_VERIFY', '123456', 'pepper');
    const h2 = hashOtpToken('owner@shop.com', 'EMAIL_VERIFY', '123456', 'pepper');
    const hReset = hashOtpToken('owner@shop.com', 'PASSWORD_RESET', '123456', 'pepper');
    const hWrong = hashOtpToken('owner@shop.com', 'EMAIL_VERIFY', '654321', 'pepper');

    assert.equal(timingSafeHashEqual(h1, h2), true);
    assert.equal(timingSafeHashEqual(h1, hReset), false);
    assert.equal(timingSafeHashEqual(h1, hWrong), false);
    assert.equal(maskEmailAddress('shwepos@gmail.com'), 'sh*****@gmail.com');

    const tpl = buildOtpEmailTemplate({
      purpose: 'EMAIL_VERIFY',
      code: '482910',
      recipientName: '<script>x</script>',
      expiryMinutes: 10,
    });
    assert.equal(tpl.html.includes('482910'), true);
    assert.equal(tpl.html.includes('<script>'), false);
  });

  it('enforces public route whitelist and validates register/reset schemas', () => {
    assert.equal(isPublicPath('/'), true);
    assert.equal(isPublicPath('/register'), true);
    assert.equal(isPublicPath('/verify-email'), true);
    assert.equal(isPublicPath('/forgot-password'), true);
    assert.equal(isPublicPath('/reset-password'), true);
    assert.equal(isPublicPath('/pricing'), true);
    assert.equal(isPublicPath('/terms'), true);
    assert.equal(isPublicPath('/privacy'), true);
    assert.equal(isPublicPath('/api/plans/public'), true);

    assert.equal(isPublicPath('/pos'), false);
    assert.equal(isPublicPath('/admin'), false);
    assert.equal(isPublicPath('/api/sales'), false);
    assert.equal(isPublicPath('/api/admin/overview'), false);

    assert.equal(
      registerAccountSchema.safeParse({
        name: 'Aung Kyaw',
        email: 'aung@shop.com',
        password: 'password123',
        shopName: 'Shwe Mart',
        businessType: 'MINIMART',
      }).success,
      true
    );
    assert.equal(
      resetPasswordSchema.safeParse({
        email: 'aung@shop.com',
        code: '12345', // must be 6 digits
        newPassword: 'password123',
      }).success,
      false
    );
  });
});

describe('Billing, Vouchers, Subscription Cron Lifecycle & Cron Auth', () => {
  const now = new Date('2026-11-29T18:00:00Z'); // 00:30 MMT next day

  it('transitions TRIALING, ACTIVE, and PAST_DUE stores cleanly in daily lifecycle cron', () => {
    const expiredTrial = evaluateLifecycleTransition(
      {
        planCode: 'PRO',
        subscriptionStatus: 'TRIALING',
        trialEndsAt: new Date('2026-11-29T12:00:00Z'),
        currentPeriodEnd: null,
        graceEndsAt: null,
        isActive: true,
      },
      3,
      now
    );
    assert.equal(expiredTrial.changed, true);
    assert.equal(expiredTrial.reason, 'TRIAL_EXPIRED');
    assert.equal(expiredTrial.nextPlanCode, 'FREE');
    assert.equal(expiredTrial.nextStatus, 'EXPIRED');

    const enterGrace = evaluateLifecycleTransition(
      {
        planCode: 'PRO',
        subscriptionStatus: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-28T18:00:00Z'),
        graceEndsAt: null,
        isActive: true,
      },
      3,
      now
    );
    assert.equal(enterGrace.changed, true);
    assert.equal(enterGrace.reason, 'ENTERED_GRACE');
    assert.equal(enterGrace.nextPlanCode, 'PRO');
    assert.equal(enterGrace.nextStatus, 'PAST_DUE');
    assert.equal(enterGrace.nextGraceEndsAt?.toISOString(), '2026-12-01T18:00:00.000Z');

    const graceExpired = evaluateLifecycleTransition(
      {
        planCode: 'BUSINESS',
        subscriptionStatus: 'PAST_DUE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-20T00:00:00Z'),
        graceEndsAt: new Date('2026-11-23T00:00:00Z'),
        isActive: true,
      },
      3,
      now
    );
    assert.equal(graceExpired.changed, true);
    assert.equal(graceExpired.reason, 'GRACE_EXPIRED');
    assert.equal(graceExpired.nextPlanCode, 'FREE');
    assert.equal(graceExpired.nextStatus, 'EXPIRED');
  });

  it('stacks renewal days on same active plan and resets period when upgrading tier', () => {
    const existingEnd = new Date('2026-12-10T00:00:00Z');
    const renewal = computeNextSubscriptionPeriod({
      currentPlanCode: 'PRO',
      currentStatus: 'ACTIVE',
      currentPeriodEnd: existingEnd,
      targetPlanCode: 'PRO',
      durationDays: 30,
      now,
    });
    assert.equal(renewal.periodStart.toISOString(), existingEnd.toISOString());
    assert.equal(renewal.periodEnd.toISOString(), '2027-01-09T00:00:00.000Z');

    const upgrade = computeNextSubscriptionPeriod({
      currentPlanCode: 'PRO',
      currentStatus: 'ACTIVE',
      currentPeriodEnd: existingEnd,
      targetPlanCode: 'BUSINESS',
      durationDays: 30,
      now,
    });
    assert.equal(upgrade.periodStart.toISOString(), now.toISOString());
  });

  it('generates unambiguous voucher codes, validates billing schemas & verifies cron Bearer auth', () => {
    const code = generateVoucherCodeString('shwe', 'pro');
    assert.match(code, /^SHWE-PRO-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal(/[01IO]/.test(code.split('-').slice(2).join('')), false);

    assert.equal(isValidCronBearerToken('Bearer super-secret-key', 'super-secret-key'), true);
    assert.equal(isValidCronBearerToken('Bearer wrong-key', 'super-secret-key'), false);
    assert.equal(isValidCronBearerToken('Basic super-secret-key', 'super-secret-key'), false);
    assert.equal(isValidCronBearerToken(null, 'super-secret-key'), false);
    assert.equal(isValidCronBearerToken('Bearer anything', undefined), false);
    assert.equal(isPublicPath('/api/cron/subscriptions'), true);

    assert.equal(
      submitSubscriptionRequestSchema.safeParse({
        targetPlanCode: 'PRO',
        billingCycle: 'MONTHLY',
        paymentProvider: 'KBZPAY',
        transactionRef: '010099887766',
      }).success,
      true
    );
    assert.equal(
      generateVouchersSchema.safeParse({
        planCode: 'PRO',
        durationDays: 30,
        quantity: 100, // exceeds max 50
      }).success,
      false
    );
  });
});

describe('Audit v3 Security, RBAC, Grace-Period & Report Clamping Invariants', () => {
  it('enforces isPermissionSubset to block privilege escalation and locks Cashier customer ledger access', () => {
    assert.equal(isPermissionSubset(CASHIER_PERMISSIONS, MANAGER_PERMISSIONS), true);
    assert.equal(isPermissionSubset(MANAGER_PERMISSIONS, CASHIER_PERMISSIONS), false);
    assert.equal(isPermissionSubset(OWNER_PERMISSIONS, MANAGER_PERMISSIONS), false);

    // Capability escalation check: Manager without exportData cannot grant exportData
    const restrictedManager = normalizeRolePermissions({
      ...MANAGER_PERMISSIONS,
      capabilities: { ...MANAGER_PERMISSIONS.capabilities, exportData: false },
    });
    assert.equal(isPermissionSubset(MANAGER_PERMISSIONS, restrictedManager), false);

    // Cashier default permissions have customers module disabled (POS-only lookup)
    assert.deepEqual(CASHIER_PERMISSIONS.modules.customers, {
      view: false,
      edit: false,
      delete: false,
    });

    // Legacy DB CASHIER rows that still had customers.edit=true must still fail canManageCustomerCredit
    const legacyCashierWithCustomers = normalizeRolePermissions({
      ...CASHIER_PERMISSIONS,
      modules: {
        ...CASHIER_PERMISSIONS.modules,
        customers: { view: true, edit: true, delete: false },
      },
    });
    assert.equal(canManageCustomerCredit(legacyCashierWithCustomers, false, 'CASHIER'), false);
    assert.equal(canManageCustomerCredit(MANAGER_PERMISSIONS, false, 'MANAGER'), true);
    assert.equal(canManageCustomerCredit(EMPTY_PERMISSIONS, true, 'OWNER'), true);
  });

  it('evaluates refund, cross-staff sales/shifts, and quotation cancellation RBAC helpers accurately', () => {
    // Manager with sales:edit + processRefundVoid (without sales:delete) CAN process refunds/voids
    const managerNoSalesDelete = normalizeRolePermissions({
      ...MANAGER_PERMISSIONS,
      modules: {
        ...MANAGER_PERMISSIONS.modules,
        sales: { view: true, edit: true, delete: false },
      },
      capabilities: {
        ...MANAGER_PERMISSIONS.capabilities,
        processRefundVoid: true,
      },
    });
    assert.equal(canProcessSaleRefund(managerNoSalesDelete, false), true);

    // Cashier without processRefundVoid cannot refund even with sales:edit
    assert.equal(canProcessSaleRefund(CASHIER_PERMISSIONS, false), false);
    assert.equal(canProcessSaleRefund(EMPTY_PERMISSIONS, true), true);

    // Cross-staff scoping for sales, shifts & quotations
    assert.equal(canViewAllStoreSales(CASHIER_PERMISSIONS, false, 'CASHIER'), false);
    assert.equal(canViewAllStoreSales(MANAGER_PERMISSIONS, false, 'MANAGER'), true);
    assert.equal(canViewAllStoreShifts(CASHIER_PERMISSIONS, false, 'CASHIER'), false);
    assert.equal(canViewAllStoreShifts(MANAGER_PERMISSIONS, false, 'MANAGER'), true);
    assert.equal(canOverrideOtherShifts(CASHIER_PERMISSIONS, false, 'CASHIER'), false);
    assert.equal(canOverrideOtherShifts(MANAGER_PERMISSIONS, false, 'MANAGER'), true);
    assert.equal(canManageAllQuotations(CASHIER_PERMISSIONS, false, 'CASHIER'), false);
    assert.equal(canManageAllQuotations(MANAGER_PERMISSIONS, false, 'MANAGER'), true);
  });

  it('respects configured gracePeriodDays lazily between cron runs and preserves trial days on early payment', () => {
    const now = new Date('2026-11-29T12:00:00Z');

    // ACTIVE store whose currentPeriodEnd passed 1 day ago (cron hasn't set graceEndsAt yet)
    // With 3-day grace period configured, store enters PAST_DUE instead of immediate FREE/EXPIRED!
    const lazyGrace = computeEffectivePlanCode(
      {
        planCode: 'PRO',
        subscriptionStatus: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-28T12:00:00Z'),
        graceEndsAt: null,
      },
      now,
      3
    );
    assert.deepEqual(lazyGrace, { effectivePlanCode: 'PRO', effectiveStatus: 'PAST_DUE' });

    // Once gracePeriodDays also elapsed, lazily falls back to FREE/EXPIRED
    const expiredAfterLazyGrace = computeEffectivePlanCode(
      {
        planCode: 'PRO',
        subscriptionStatus: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-25T11:00:00Z'),
        graceEndsAt: null,
      },
      now,
      3
    );
    assert.deepEqual(expiredAfterLazyGrace, {
      effectivePlanCode: 'FREE',
      effectiveStatus: 'EXPIRED',
    });

    // Paying for the SAME plan while still on TRIALING preserves remaining trial days
    const trialEnds = new Date('2026-12-06T12:00:00Z');
    const earlyTrialUpgrade = computeNextSubscriptionPeriod({
      currentPlanCode: 'PRO',
      currentStatus: 'TRIALING',
      currentPeriodEnd: null,
      trialEndsAt: trialEnds,
      targetPlanCode: 'PRO',
      durationDays: 30,
      now,
    });
    assert.equal(earlyTrialUpgrade.periodStart.toISOString(), trialEnds.toISOString());
    assert.equal(earlyTrialUpgrade.periodEnd.toISOString(), '2027-01-05T12:00:00.000Z');

    // Subscription invoice numbers use 8 uppercase hex chars for collision resistance
    assert.match(generateSubscriptionInvoiceNumber(now), /^SUB-20261129-[0-9A-F]{8}$/);
  });

  it('normalizes non-ISO report dates before clamping and refuses to collapse reversed/invalid ranges', () => {
    const now = new Date('2026-11-29T18:00:00Z'); // 2026-11-30 MMT

    // Non-ISO string "Jan 1, 2020" would bypass naive lexical comparison ('J' > '2') if not normalized!
    const nonIso = clampReportDateRange({
      startDate: 'Jan 1, 2020',
      endDate: '2026-11-30',
      reportHistoryDays: 30,
      now,
    });
    assert.equal(nonIso.wasClamped, true);
    assert.equal(nonIso.effectiveStartDate, '2026-11-01');
    assert.equal(nonIso.effectiveEndDate, '2026-11-30');

    // Reversed date range (start > end) is NOT silently collapsed to a valid single-day range
    const reversed = clampReportDateRange({
      startDate: '2025-05-10',
      endDate: '2025-05-01',
      reportHistoryDays: 30,
      now,
    });
    assert.equal(reversed.wasClamped, false);
    assert.equal(reversed.effectiveStartDate > reversed.effectiveEndDate, true);

    // Invalid date string is preserved so downstream report service returns HTTP 400
    const invalid = clampReportDateRange({
      startDate: 'not-a-date',
      endDate: '2026-11-30',
      reportHistoryDays: 30,
      now,
    });
    assert.equal(invalid.wasClamped, false);
    assert.equal(invalid.effectiveStartDate, 'not-a-date');
  });
});

describe('Audit v4 Lifecycle, Trial Sync, Promo Scaling & Password Hardening Invariants', () => {
  it('applies gracePeriodDays fallback when evaluating PAST_DUE stores with null graceEndsAt (H-12)', () => {
    const now = new Date('2026-11-29T12:00:00Z');

    // PAST_DUE store whose currentPeriodEnd passed 1 day ago with null graceEndsAt (3d grace configured)
    const stillInGrace = evaluateLifecycleTransition(
      {
        planCode: 'PRO',
        subscriptionStatus: 'PAST_DUE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-28T12:00:00Z'),
        graceEndsAt: null,
        isActive: true,
      },
      3,
      now
    );
    assert.equal(stillInGrace.changed, false);
    assert.equal(stillInGrace.nextPlanCode, 'PRO');

    // Once currentPeriodEnd + 3d has passed, transitions cleanly to FREE / EXPIRED
    const expiredPastDue = evaluateLifecycleTransition(
      {
        planCode: 'PRO',
        subscriptionStatus: 'PAST_DUE',
        trialEndsAt: null,
        currentPeriodEnd: new Date('2026-11-25T12:00:00Z'),
        graceEndsAt: null,
        isActive: true,
      },
      3,
      now
    );
    assert.equal(expiredPastDue.changed, true);
    assert.equal(expiredPastDue.reason, 'GRACE_EXPIRED');
    assert.equal(expiredPastDue.nextPlanCode, 'FREE');
    assert.equal(expiredPastDue.nextStatus, 'EXPIRED');
  });

  it('resolves public trial offers & signup availability accurately across maintenance and inactive trial plans (M-13)', () => {
    const plans = [
      { code: 'FREE', nameEn: 'Free', isActive: true },
      { code: 'PRO', nameEn: 'Pro', isActive: false },
      { code: 'BUSINESS', nameEn: 'Business', isActive: true },
    ];

    // Inactive PRO trial plan falls back safely to FREE (0 days)
    const inactiveTrial = resolveEffectiveTrialOffer(
      {
        defaultTrialPlanCode: 'PRO',
        defaultTrialDays: 14,
        allowSelfRegistration: true,
        maintenanceMode: false,
      },
      plans
    );
    assert.equal(inactiveTrial.planCode, 'FREE');
    assert.equal(inactiveTrial.days, 0);
    assert.equal(inactiveTrial.canSelfRegister, true);

    // Maintenance mode pauses public self-registration even when allowSelfRegistration=true
    const maintenanceOffer = resolveEffectiveTrialOffer(
      {
        defaultTrialPlanCode: 'BUSINESS',
        defaultTrialDays: 30,
        allowSelfRegistration: true,
        maintenanceMode: true,
      },
      plans
    );
    assert.equal(maintenanceOffer.planCode, 'BUSINESS');
    assert.equal(maintenanceOffer.days, 30);
    assert.equal(maintenanceOffer.canSelfRegister, false);
    assert.equal(maintenanceOffer.maintenanceMode, true);
  });

  it('scales PERCENT_OFF promotions with post-cart-discount spend and validates unified password/offline sale schemas (L-1, L-4, C-5, H-10)', () => {
    // 50% off eligible line (10,000 K) when 2,000 K cart discount already reduced net spend to 8,000 K => 4,000 K
    const scaled = calculateSinglePromotionDiscount(
      [
        {
          productId: 'prod_1',
          categoryId: 'cat_1',
          quantity: 1,
          unitPrice: 10000,
          lineTotal: 10000,
        },
      ],
      {
        id: 'promo_1',
        name: 'Half Off',
        code: null,
        type: 'PERCENT_OFF',
        discountValue: 50,
        startDate: '2026-01-01T00:00:00Z',
        endDate: '2027-01-01T00:00:00Z',
        isActive: true,
      },
      2000
    );
    assert.equal(scaled, 4000);

    // Unified strong password check across createUserSchema & registerAccountSchema (8-72 chars, letter + digit)
    assert.equal(
      createUserSchema.safeParse({
        name: 'Cashier',
        email: 'cashier@shop.com',
        password: 'short1',
      }).success,
      false
    );
    assert.equal(
      createUserSchema.safeParse({
        name: 'Cashier',
        email: 'cashier@shop.com',
        password: 'a1' + 'x'.repeat(75), // > 72 bcrypt byte truncation boundary
      }).success,
      false
    );
    assert.equal(
      createUserSchema.safeParse({
        name: 'Cashier',
        email: 'cashier@shop.com',
        password: 'ValidPassword1',
      }).success,
      true
    );

    // Offline sale schema accepts expectedTotalAmount & offlineSoldAt ISO timestamp
    assert.equal(
      createSaleSchema.safeParse({
        clientSaleId: '550e8400-e29b-41d4-a716-446655440000',
        offlineSoldAt: '2026-11-30T05:00:00.000Z',
        expectedTotalAmount: 5000,
        items: [{ productId: 'prod_1', quantity: 1 }],
        paymentMethod: 'CASH',
        paidAmount: 5000,
      }).success,
      true
    );
  });

  it('enforces Audit v5 UTF-8 72-byte password ceiling, strict role permission payload, and raster-only slip data URLs (L-2, M-5, M-2)', () => {
    // 2 ASCII bytes ('a1') + 24 Myanmar chars * 3 UTF-8 bytes ('က') = 74 UTF-8 bytes (> 72 bcrypt limit) despite length 26
    const multibyte74Bytes = 'a1' + 'က'.repeat(24);
    assert.equal(multibyte74Bytes.length, 26);
    assert.equal(
      createUserSchema.safeParse({
        name: 'Staff',
        email: 'staff@shop.com',
        password: multibyte74Bytes,
      }).success,
      false
    );

    // Reject arbitrary unknown root keys in createStoreRoleSchema.permissions
    assert.equal(
      createStoreRoleSchema.safeParse({
        name: 'Supervisor',
        permissions: {
          modules: { pos: { view: true, edit: true, delete: false } },
          injectedPayload: 'bad',
        },
      }).success,
      false
    );

    // Reject external HTTP/HTTPS tracking URLs in submitSubscriptionRequestSchema.slipImage; allow raster data URL
    assert.equal(
      submitSubscriptionRequestSchema.safeParse({
        targetPlanCode: 'PRO',
        billingCycle: 'MONTHLY',
        paymentProvider: 'KBZPAY',
        transactionRef: '010099887766',
        slipImage: 'https://evil.example/pixel.png',
      }).success,
      false
    );
    assert.equal(
      submitSubscriptionRequestSchema.safeParse({
        targetPlanCode: 'PRO',
        billingCycle: 'MONTHLY',
        paymentProvider: 'KBZPAY',
        transactionRef: '010099887766',
        slipImage:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      }).success,
      true
    );
  });
});
