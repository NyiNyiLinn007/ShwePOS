import prisma from '@/lib/prisma';
import { toNumber } from '@/lib/number';
import {
  hasModulePermission,
  type PlanFeatureFlags,
  type RolePermissions,
} from '@/lib/permissions';
import type { BusinessSettings } from '@/store/settingsStore';

export interface RawStoreSettings {
  businessName: string;
  businessNameMm: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxRate: number;
  currencySymbol: string;
  logo: string | null;
  receiptFooter: string | null;
  loyaltyEnabled: boolean;
  loyaltyEarnRate: unknown;
  loyaltyRedeemRate: unknown;
  mobileBankingQrUrl: string | null;
  mobileBankingName: string | null;
}

/**
 * Pure least-privilege settings projection based on the user's effective store permissions:
 * - `settings:view` => full store settings (including admin contact email)
 * - POS / Sales / Customers / Quotations / Shifts view => operational receipt, tax, loyalty & QR fields (email redacted)
 * - Other restricted roles => workspace shell branding only (businessName, businessNameMm, currencySymbol, logo)
 */
export function scopeStoreSettings(
  raw: RawStoreSettings | null,
  fallbackStoreName: string | null | undefined,
  permissions: RolePermissions,
  isOwner: boolean,
  planFeatures: PlanFeatureFlags
): BusinessSettings {
  const businessName = raw?.businessName || fallbackStoreName || 'ShwePOS';
  const businessNameMm = raw?.businessNameMm ?? fallbackStoreName ?? 'ရွှေPOS';
  const currencySymbol = raw?.currencySymbol || 'K';
  const logo = raw?.logo ?? null;

  const canViewSettings = hasModulePermission(permissions, 'settings', 'view', isOwner);
  const canUseOperationalSettings =
    canViewSettings ||
    hasModulePermission(permissions, 'pos', 'view', isOwner) ||
    hasModulePermission(permissions, 'sales', 'view', isOwner) ||
    hasModulePermission(permissions, 'customers', 'view', isOwner) ||
    hasModulePermission(permissions, 'quotations', 'view', isOwner) ||
    hasModulePermission(permissions, 'shifts', 'view', isOwner);

  if (!canUseOperationalSettings) {
    return {
      businessName,
      businessNameMm,
      address: null,
      phone: null,
      email: null,
      taxRate: 0,
      currencySymbol,
      logo,
      receiptFooter: null,
      loyaltyEnabled: false,
      loyaltyEarnRate: 1000,
      loyaltyRedeemRate: 10,
      mobileBankingQrUrl: null,
      mobileBankingName: null,
    };
  }

  return {
    businessName,
    businessNameMm,
    address: raw?.address ?? null,
    phone: raw?.phone ?? null,
    email: canViewSettings ? (raw?.email ?? null) : null,
    taxRate: typeof raw?.taxRate === 'number' && Number.isFinite(raw.taxRate) ? raw.taxRate : 0,
    currencySymbol,
    logo,
    receiptFooter: raw?.receiptFooter ?? null,
    loyaltyEnabled: Boolean(raw?.loyaltyEnabled ?? true) && Boolean(planFeatures.loyaltyPoints),
    loyaltyEarnRate: raw ? toNumber(raw.loyaltyEarnRate) || 1000 : 1000,
    loyaltyRedeemRate: raw ? toNumber(raw.loyaltyRedeemRate) || 10 : 10,
    mobileBankingQrUrl: raw?.mobileBankingQrUrl ?? null,
    mobileBankingName: raw?.mobileBankingName ?? 'KBZPay / WavePay',
  };
}

export async function loadScopedStoreSettings(
  storeId: string,
  fallbackStoreName: string | null | undefined,
  permissions: RolePermissions,
  isOwner: boolean,
  planFeatures: PlanFeatureFlags
): Promise<BusinessSettings> {
  const settings = await prisma.settings.findUnique({
    where: { storeId },
    select: {
      businessName: true,
      businessNameMm: true,
      address: true,
      phone: true,
      email: true,
      taxRate: true,
      currencySymbol: true,
      logo: true,
      receiptFooter: true,
      loyaltyEnabled: true,
      loyaltyEarnRate: true,
      loyaltyRedeemRate: true,
      mobileBankingQrUrl: true,
      mobileBankingName: true,
    },
  });

  return scopeStoreSettings(settings, fallbackStoreName, permissions, isOwner, planFeatures);
}
