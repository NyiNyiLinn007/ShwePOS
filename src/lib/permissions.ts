import { z } from 'zod';
import type { UserRole } from '@/lib/constants';

export const MODULE_KEYS = [
  'dashboard',
  'pos',
  'shifts',
  'sales',
  'customers',
  'products',
  'categories',
  'inventory',
  'stocktake',
  'suppliers',
  'purchases',
  'promotions',
  'quotations',
  'expenses',
  'reports',
  'users',
  'roles',
  'settings',
  'auditLogs',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export const PERMISSION_ACTIONS = ['view', 'edit', 'delete'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const CAPABILITY_KEYS = [
  'viewCostAndProfit',
  'posPriceOverride',
  'processRefundVoid',
  'exportData',
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];

export const PLAN_FEATURE_KEYS = [
  'creditLedger',
  'suppliersAndPurchases',
  'stocktake',
  'promotions',
  'quotations',
  'loyaltyPoints',
  'multiUnitPackaging',
  'advancedReports',
  'customRoles',
  'customerDisplay',
  'offlineQueue',
  'dataMigration',
  'auditLogs',
] as const;

export type PlanFeatureKey = (typeof PLAN_FEATURE_KEYS)[number];

export type PlanFeatureFlags = Record<PlanFeatureKey, boolean>;

export interface ModulePermission {
  view: boolean;
  edit: boolean;
  delete: boolean;
}

export interface RolePermissions {
  modules: Record<ModuleKey, ModulePermission>;
  capabilities: Record<CapabilityKey, boolean>;
}

export interface ModuleDefinition {
  key: ModuleKey;
  group: 'core' | 'catalog' | 'growth' | 'finance' | 'admin';
  labelEn: string;
  labelMm: string;
  requiredPlanFeature?: PlanFeatureKey;
}

export const MODULE_DEFINITIONS: readonly ModuleDefinition[] = [
  { key: 'dashboard', group: 'core', labelEn: 'Dashboard', labelMm: 'ဒက်ရှ်ဘုတ်' },
  { key: 'pos', group: 'core', labelEn: 'POS Terminal', labelMm: 'အရောင်းကောင်တာ' },
  { key: 'shifts', group: 'core', labelEn: 'Cashier Shifts', labelMm: 'အဆိုင်းနှင့် ငွေသေတ္တာ' },
  { key: 'sales', group: 'core', labelEn: 'Sales History', labelMm: 'အရောင်းမှတ်တမ်း' },
  { key: 'customers', group: 'core', labelEn: 'Customers', labelMm: 'ဖောက်သည်များ' },
  { key: 'products', group: 'catalog', labelEn: 'Products', labelMm: 'ကုန်ပစ္စည်းများ' },
  { key: 'categories', group: 'catalog', labelEn: 'Categories', labelMm: 'အမျိုးအစားများ' },
  { key: 'inventory', group: 'catalog', labelEn: 'Inventory Movements', labelMm: 'ကုန်လက်ကျန်' },
  {
    key: 'stocktake',
    group: 'catalog',
    labelEn: 'Stocktake',
    labelMm: 'ကုန်လက်ကျန်စစ်ဆေးခြင်း',
    requiredPlanFeature: 'stocktake',
  },
  {
    key: 'suppliers',
    group: 'growth',
    labelEn: 'Suppliers',
    labelMm: 'ပေးသွင်းသူများ',
    requiredPlanFeature: 'suppliersAndPurchases',
  },
  {
    key: 'purchases',
    group: 'growth',
    labelEn: 'Purchases (PO)',
    labelMm: 'အဝယ်စာရင်း',
    requiredPlanFeature: 'suppliersAndPurchases',
  },
  {
    key: 'promotions',
    group: 'growth',
    labelEn: 'Promotions',
    labelMm: 'ပရိုမိုးရှင်းများ',
    requiredPlanFeature: 'promotions',
  },
  {
    key: 'quotations',
    group: 'growth',
    labelEn: 'Quotations',
    labelMm: 'ဈေးနှုန်းကမ်းလှမ်းလွှာ',
    requiredPlanFeature: 'quotations',
  },
  { key: 'expenses', group: 'finance', labelEn: 'Expenses', labelMm: 'အသုံးစရိတ်များ' },
  { key: 'reports', group: 'finance', labelEn: 'Reports & Profit', labelMm: 'အစီရင်ခံစာများ' },
  { key: 'users', group: 'admin', labelEn: 'Staff & Members', labelMm: 'ဝန်ထမ်းများ' },
  {
    key: 'roles',
    group: 'admin',
    labelEn: 'Roles & Permissions',
    labelMm: 'ရာထူးနှင့် ခွင့်ပြုချက်များ',
  },
  { key: 'settings', group: 'admin', labelEn: 'Store Settings', labelMm: 'ဆိုင်ဆက်တင်များ' },
  {
    key: 'auditLogs',
    group: 'admin',
    labelEn: 'Audit Logs',
    labelMm: 'စစ်ဆေးရေးမှတ်တမ်း',
    requiredPlanFeature: 'auditLogs',
  },
] as const;

export const CAPABILITY_DEFINITIONS: ReadonlyArray<{
  key: CapabilityKey;
  labelEn: string;
  labelMm: string;
  descriptionEn: string;
  descriptionMm: string;
}> = [
  {
    key: 'viewCostAndProfit',
    labelEn: 'View Cost & Profit',
    labelMm: 'အရင်းဈေးနှင့် အမြတ်ကြည့်ခွင့်',
    descriptionEn: 'See product cost prices, COGS, gross/net profit and stock valuation.',
    descriptionMm: 'ကုန်ပစ္စည်းအရင်းဈေး၊ အမြတ်ရာခိုင်နှုန်းနှင့် ကုန်လက်ကျန်တန်ဖိုးများ ကြည့်နိုင်သည်။',
  },
  {
    key: 'posPriceOverride',
    labelEn: 'POS Price Override',
    labelMm: 'POS ဈေးနှုန်းပြင်ဆင်ခွင့်',
    descriptionEn: 'Change unit selling prices during POS checkout.',
    descriptionMm: 'အရောင်းကောင်တာတွင် ရောင်းဈေးကို စိတ်ကြိုက်ပြင်ဆင်နိုင်သည်။',
  },
  {
    key: 'processRefundVoid',
    labelEn: 'Process Refund / Void',
    labelMm: 'ပြန်အမ်း / ပယ်ဖျက်ခွင့်',
    descriptionEn: 'Void invoices or process full and partial sales refunds.',
    descriptionMm: 'အရောင်းဘောင်ချာ ပယ်ဖျက်ခြင်းနှင့် ငွေပြန်အမ်းခြင်း ပြုလုပ်နိုင်သည်။',
  },
  {
    key: 'exportData',
    labelEn: 'Export & Data Migration',
    labelMm: 'ဒေတာ Export / Excel Import',
    descriptionEn: 'Export CSV/Excel files and run Excel Data Migration.',
    descriptionMm: 'CSV/Excel ဖိုင်များ ထုတ်ယူခြင်းနှင့် Excel Data Migration လုပ်နိုင်သည်။',
  },
];

export const ALL_TRUE_PLAN_FEATURES: PlanFeatureFlags = {
  creditLedger: true,
  suppliersAndPurchases: true,
  stocktake: true,
  promotions: true,
  quotations: true,
  loyaltyPoints: true,
  multiUnitPackaging: true,
  advancedReports: true,
  customRoles: true,
  customerDisplay: true,
  offlineQueue: true,
  dataMigration: true,
  auditLogs: true,
};

export const FREE_PLAN_FEATURES: PlanFeatureFlags = {
  creditLedger: false,
  suppliersAndPurchases: false,
  stocktake: false,
  promotions: false,
  quotations: false,
  loyaltyPoints: false,
  multiUnitPackaging: false,
  advancedReports: false,
  customRoles: false,
  customerDisplay: false,
  offlineQueue: false,
  dataMigration: false,
  auditLogs: false,
};

export function normalizePlanFeatures(input: unknown): PlanFeatureFlags {
  const obj = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const result = { ...FREE_PLAN_FEATURES };
  for (const key of PLAN_FEATURE_KEYS) {
    result[key] = Boolean(obj[key]);
  }
  return result;
}

const modulePermissionSchema = z.object({
  view: z.boolean(),
  edit: z.boolean(),
  delete: z.boolean(),
});

export const rolePermissionsSchema = z.object({
  modules: z.record(z.enum(MODULE_KEYS), modulePermissionSchema),
  capabilities: z.record(z.enum(CAPABILITY_KEYS), z.boolean()),
});

function buildAllModules(value: ModulePermission): Record<ModuleKey, ModulePermission> {
  const out = {} as Record<ModuleKey, ModulePermission>;
  for (const key of MODULE_KEYS) {
    out[key] = { ...value };
  }
  return out;
}

export const OWNER_PERMISSIONS: RolePermissions = {
  modules: buildAllModules({ view: true, edit: true, delete: true }),
  capabilities: {
    viewCostAndProfit: true,
    posPriceOverride: true,
    processRefundVoid: true,
    exportData: true,
  },
};

export const MANAGER_PERMISSIONS: RolePermissions = {
  modules: {
    dashboard: { view: true, edit: true, delete: false },
    pos: { view: true, edit: true, delete: false },
    shifts: { view: true, edit: true, delete: false },
    sales: { view: true, edit: true, delete: true },
    customers: { view: true, edit: true, delete: false },
    products: { view: true, edit: true, delete: false },
    categories: { view: true, edit: true, delete: false },
    inventory: { view: true, edit: true, delete: false },
    stocktake: { view: true, edit: true, delete: true },
    suppliers: { view: true, edit: true, delete: false },
    purchases: { view: true, edit: true, delete: true },
    promotions: { view: true, edit: true, delete: true },
    quotations: { view: true, edit: true, delete: true },
    expenses: { view: true, edit: true, delete: true },
    reports: { view: true, edit: true, delete: false },
    users: { view: false, edit: false, delete: false },
    roles: { view: false, edit: false, delete: false },
    settings: { view: false, edit: false, delete: false },
    auditLogs: { view: false, edit: false, delete: false },
  },
  capabilities: {
    viewCostAndProfit: true,
    posPriceOverride: true,
    processRefundVoid: true,
    exportData: true,
  },
};

export const CASHIER_PERMISSIONS: RolePermissions = {
  modules: {
    dashboard: { view: true, edit: false, delete: false },
    pos: { view: true, edit: true, delete: false },
    shifts: { view: true, edit: true, delete: false },
    sales: { view: true, edit: false, delete: false },
    customers: { view: false, edit: false, delete: false },
    products: { view: true, edit: false, delete: false },
    categories: { view: true, edit: false, delete: false },
    inventory: { view: false, edit: false, delete: false },
    stocktake: { view: false, edit: false, delete: false },
    suppliers: { view: false, edit: false, delete: false },
    purchases: { view: false, edit: false, delete: false },
    promotions: { view: false, edit: false, delete: false },
    quotations: { view: true, edit: true, delete: false },
    expenses: { view: false, edit: false, delete: false },
    reports: { view: false, edit: false, delete: false },
    users: { view: false, edit: false, delete: false },
    roles: { view: false, edit: false, delete: false },
    settings: { view: false, edit: false, delete: false },
    auditLogs: { view: false, edit: false, delete: false },
  },
  capabilities: {
    viewCostAndProfit: false,
    posPriceOverride: false,
    processRefundVoid: false,
    exportData: false,
  },
};

export const VIEW_ONLY_PERMISSIONS: RolePermissions = {
  modules: buildAllModules({ view: true, edit: false, delete: false }),
  capabilities: {
    viewCostAndProfit: false,
    posPriceOverride: false,
    processRefundVoid: false,
    exportData: false,
  },
};

export const EMPTY_PERMISSIONS: RolePermissions = {
  modules: buildAllModules({ view: false, edit: false, delete: false }),
  capabilities: {
    viewCostAndProfit: false,
    posPriceOverride: false,
    processRefundVoid: false,
    exportData: false,
  },
};

/**
 * Normalizes untrusted JSON into a full RolePermissions object.
 * Enforces invariant: edit or delete implies view === true.
 */
export function normalizeRolePermissions(input: unknown): RolePermissions {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const rawModules =
    raw.modules && typeof raw.modules === 'object'
      ? (raw.modules as Record<string, unknown>)
      : {};
  const rawCaps =
    raw.capabilities && typeof raw.capabilities === 'object'
      ? (raw.capabilities as Record<string, unknown>)
      : {};

  const modules = {} as Record<ModuleKey, ModulePermission>;
  for (const key of MODULE_KEYS) {
    const entry =
      rawModules[key] && typeof rawModules[key] === 'object'
        ? (rawModules[key] as Record<string, unknown>)
        : {};
    const edit = Boolean(entry.edit);
    const del = Boolean(entry.delete);
    const view = Boolean(entry.view) || edit || del;
    modules[key] = { view, edit, delete: del };
  }

  const capabilities = {} as Record<CapabilityKey, boolean>;
  for (const key of CAPABILITY_KEYS) {
    capabilities[key] = Boolean(rawCaps[key]);
  }

  return { modules, capabilities };
}

export function getPresetPermissions(systemKey: string | null | undefined): RolePermissions {
  if (systemKey === 'OWNER' || systemKey === 'ADMIN') {
    return normalizeRolePermissions(OWNER_PERMISSIONS);
  }
  if (systemKey === 'MANAGER') {
    return normalizeRolePermissions(MANAGER_PERMISSIONS);
  }
  return normalizeRolePermissions(CASHIER_PERMISSIONS);
}

/**
 * Checks whether a member's StoreRole grants the specified module action.
 * Store Owners always hold full permissions inside their store.
 */
export function hasModulePermission(
  permissions: RolePermissions,
  module: ModuleKey,
  action: PermissionAction,
  isOwner = false
): boolean {
  if (isOwner) return true;
  const mod = permissions.modules?.[module];
  if (!mod) return false;
  if (action === 'view') return Boolean(mod.view || mod.edit || mod.delete);
  return Boolean(mod[action]);
}

export function hasCapability(
  permissions: RolePermissions,
  capability: CapabilityKey,
  isOwner = false
): boolean {
  if (isOwner) return true;
  return Boolean(permissions.capabilities?.[capability]);
}

export function getRequiredPlanFeatureForModule(module: ModuleKey): PlanFeatureKey | undefined {
  return MODULE_DEFINITIONS.find((m) => m.key === module)?.requiredPlanFeature;
}

/**
 * Effective Access = Store Plan Entitlement ∩ StoreRole Permission.
 */
export function hasEffectiveModuleAccess(params: {
  permissions: RolePermissions;
  planFeatures: PlanFeatureFlags;
  module: ModuleKey;
  action: PermissionAction;
  isOwner?: boolean;
}): { allowed: boolean; reason?: 'PLAN_LOCKED' | 'ROLE_DENIED' } {
  const { permissions, planFeatures, module, action, isOwner = false } = params;
  const requiredFeature = getRequiredPlanFeatureForModule(module);
  if (requiredFeature && !planFeatures[requiredFeature]) {
    return { allowed: false, reason: 'PLAN_LOCKED' };
  }
  if (!hasModulePermission(permissions, module, action, isOwner)) {
    return { allowed: false, reason: 'ROLE_DENIED' };
  }
  return { allowed: true };
}

/**
 * Whether this role can process refunds or voids on sales.
 * Accepts either `sales:edit` or `sales:delete` combined with `processRefundVoid` capability.
 */
export function canProcessSaleRefund(
  permissions: RolePermissions,
  isOwner: boolean
): boolean {
  return (
    hasCapability(permissions, 'processRefundVoid', isOwner) &&
    (hasModulePermission(permissions, 'sales', 'edit', isOwner) ||
      hasModulePermission(permissions, 'sales', 'delete', isOwner))
  );
}

/**
 * Whether this role can view all store sales (vs strictly own sales for pure POS cashiers).
 * Owners, Managers, roles with sales edit/delete or reports view, and non-POS auditors see all sales.
 */
export function canViewAllStoreSales(
  permissions: RolePermissions,
  isOwner: boolean,
  systemKey?: string | null
): boolean {
  if (isOwner || systemKey === 'OWNER' || systemKey === 'MANAGER') return true;
  if (systemKey === 'CASHIER') {
    return (
      hasModulePermission(permissions, 'sales', 'edit', false) ||
      hasModulePermission(permissions, 'sales', 'delete', false) ||
      hasModulePermission(permissions, 'reports', 'view', false)
    );
  }
  return (
    hasModulePermission(permissions, 'sales', 'edit', false) ||
    hasModulePermission(permissions, 'sales', 'delete', false) ||
    hasModulePermission(permissions, 'reports', 'view', false) ||
    !hasModulePermission(permissions, 'pos', 'edit', false)
  );
}

/**
 * Whether this role can view all cashiers' shifts in the store.
 */
export function canViewAllStoreShifts(
  permissions: RolePermissions,
  isOwner: boolean,
  systemKey?: string | null
): boolean {
  if (isOwner || systemKey === 'OWNER' || systemKey === 'MANAGER') return true;
  if (systemKey === 'CASHIER') {
    return (
      hasModulePermission(permissions, 'shifts', 'delete', false) ||
      hasModulePermission(permissions, 'reports', 'view', false)
    );
  }
  return (
    hasModulePermission(permissions, 'shifts', 'delete', false) ||
    hasModulePermission(permissions, 'reports', 'view', false) ||
    !hasModulePermission(permissions, 'pos', 'edit', false)
  );
}

/**
 * Whether this role can close or record cash movements on ANOTHER cashier's shift.
 */
export function canOverrideOtherShifts(
  permissions: RolePermissions,
  isOwner: boolean,
  systemKey?: string | null
): boolean {
  if (isOwner || systemKey === 'OWNER' || systemKey === 'MANAGER') return true;
  return hasModulePermission(permissions, 'shifts', 'delete', false);
}

/**
 * Whether this role can edit or cancel other staff's quotations.
 */
export function canManageAllQuotations(
  permissions: RolePermissions,
  isOwner: boolean,
  systemKey?: string | null
): boolean {
  if (isOwner || systemKey === 'OWNER' || systemKey === 'MANAGER') return true;
  return hasModulePermission(permissions, 'quotations', 'delete', false);
}

/**
 * Whether this role can modify customer credit limits or run AR credit reconciliation.
 * Protects against both new and legacy seeded Cashier roles.
 */
export function canManageCustomerCredit(
  permissions: RolePermissions,
  isOwner: boolean,
  systemKey?: string | null
): boolean {
  if (isOwner || systemKey === 'OWNER' || systemKey === 'MANAGER') return true;
  if (systemKey === 'CASHIER') return false;
  return hasModulePermission(permissions, 'customers', 'edit', false);
}

/**
 * Checks whether every module action and capability enabled in `candidate`
 * is also enabled in `ceiling` (prevents non-owner privilege escalation).
 */
export function isPermissionSubset(
  candidate: RolePermissions,
  ceiling: RolePermissions
): boolean {
  for (const mod of MODULE_KEYS) {
    const c = candidate.modules[mod];
    const p = ceiling.modules[mod];
    if ((c.view && !p.view) || (c.edit && !p.edit) || (c.delete && !p.delete)) {
      return false;
    }
  }
  for (const cap of CAPABILITY_KEYS) {
    if (candidate.capabilities[cap] && !ceiling.capabilities[cap]) {
      return false;
    }
  }
  return true;
}

/**
 * Maps StoreRole systemKey / owner status to legacy UserRole for backward-compatible UI logic.
 */
export function deriveLegacyRole(
  systemKey: string | null | undefined,
  isOwner: boolean,
  permissions?: RolePermissions
): UserRole {
  if (isOwner || systemKey === 'OWNER') return 'ADMIN';
  if (systemKey === 'MANAGER') return 'MANAGER';
  if (systemKey === 'CASHIER') return 'CASHIER';
  // For custom roles, derive closest legacy level for coarse checks (e.g. own-sales scoping)
  if (permissions) {
    if (permissions.modules.settings.edit || permissions.modules.users.edit) {
      return 'ADMIN';
    }
    if (
      permissions.modules.reports.view ||
      permissions.modules.products.edit ||
      permissions.modules.sales.edit
    ) {
      return 'MANAGER';
    }
  }
  return 'CASHIER';
}

export function buildDefaultStoreRolesSeed(storeId: string) {
  return [
    {
      storeId,
      name: 'Owner',
      description: 'Full unrestricted access to this store',
      systemKey: 'OWNER',
      permissions: OWNER_PERMISSIONS,
    },
    {
      storeId,
      name: 'Manager',
      description: 'Operations management for catalog, inventory, purchasing, sales & reports',
      systemKey: 'MANAGER',
      permissions: MANAGER_PERMISSIONS,
    },
    {
      storeId,
      name: 'Cashier',
      description: 'Front-desk POS sales, cashier shift drawer, and customer quotations',
      systemKey: 'CASHIER',
      permissions: CASHIER_PERMISSIONS,
    },
  ];
}

/**
 * Pure subscription lifecycle evaluator: computes effective plan code & status lazily
 * so expired trials or past-due paid plans downgrade cleanly even between cron runs.
 */
export function computeEffectivePlanCode(
  store: {
    planCode: string;
    subscriptionStatus: string;
    trialEndsAt: Date | null;
    currentPeriodEnd: Date | null;
    graceEndsAt: Date | null;
  },
  now = new Date(),
  gracePeriodDays = 0
): { effectivePlanCode: string; effectiveStatus: string } {
  if (store.subscriptionStatus === 'SUSPENDED') {
    return { effectivePlanCode: 'FREE', effectiveStatus: 'SUSPENDED' };
  }
  if (store.planCode === 'FREE') {
    return { effectivePlanCode: 'FREE', effectiveStatus: store.subscriptionStatus };
  }
  if (store.subscriptionStatus === 'TRIALING') {
    if (store.trialEndsAt && store.trialEndsAt.getTime() < now.getTime()) {
      return { effectivePlanCode: 'FREE', effectiveStatus: 'EXPIRED' };
    }
    return { effectivePlanCode: store.planCode, effectiveStatus: 'TRIALING' };
  }
  if (store.subscriptionStatus === 'EXPIRED') {
    return { effectivePlanCode: 'FREE', effectiveStatus: 'EXPIRED' };
  }
  const safeGraceDays = Math.max(0, Math.floor(gracePeriodDays));
  if (store.subscriptionStatus === 'PAST_DUE') {
    const deadline =
      store.graceEndsAt ??
      (store.currentPeriodEnd && safeGraceDays > 0
        ? new Date(store.currentPeriodEnd.getTime() + safeGraceDays * 86_400_000)
        : store.currentPeriodEnd);
    if (deadline && deadline.getTime() < now.getTime()) {
      return { effectivePlanCode: 'FREE', effectiveStatus: 'EXPIRED' };
    }
    return { effectivePlanCode: store.planCode, effectiveStatus: 'PAST_DUE' };
  }
  if (store.currentPeriodEnd && store.currentPeriodEnd.getTime() < now.getTime()) {
    const effectiveGraceEnd =
      store.graceEndsAt ??
      (safeGraceDays > 0
        ? new Date(store.currentPeriodEnd.getTime() + safeGraceDays * 86_400_000)
        : null);
    if (effectiveGraceEnd && effectiveGraceEnd.getTime() >= now.getTime()) {
      return { effectivePlanCode: store.planCode, effectiveStatus: 'PAST_DUE' };
    }
    return { effectivePlanCode: 'FREE', effectiveStatus: 'EXPIRED' };
  }
  return { effectivePlanCode: store.planCode, effectiveStatus: store.subscriptionStatus };
}
