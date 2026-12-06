import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { toNumber } from '@/lib/number';
import { normalizePlanFeatures } from '@/lib/permissions';
import type { PlanConfigDTO, PlatformConfigDTO } from '@/lib/planHelpers';

const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const planCache = new Map<string, CacheEntry<PlanConfigDTO>>();
let allPlansCache: CacheEntry<PlanConfigDTO[]> | null = null;
let platformConfigCache: CacheEntry<PlatformConfigDTO> | null = null;

function serializePlanConfig(row: {
  code: string;
  nameEn: string;
  nameMm: string;
  descriptionEn: string | null;
  descriptionMm: string | null;
  badgeTextEn: string | null;
  badgeTextMm: string | null;
  monthlyPriceMmk: unknown;
  yearlyPriceMmk: unknown;
  sortOrder: number;
  isPublic: boolean;
  isActive: boolean;
  maxProducts: number;
  maxUsers: number;
  maxMonthlySales: number;
  maxStores: number;
  reportHistoryDays: number;
  features: unknown;
  updatedBy: string | null;
  updatedAt: Date;
}): PlanConfigDTO {
  return {
    code: row.code,
    nameEn: row.nameEn,
    nameMm: row.nameMm,
    descriptionEn: row.descriptionEn,
    descriptionMm: row.descriptionMm,
    badgeTextEn: row.badgeTextEn,
    badgeTextMm: row.badgeTextMm,
    monthlyPriceMmk: toNumber(row.monthlyPriceMmk as Prisma.Decimal),
    yearlyPriceMmk: toNumber(row.yearlyPriceMmk as Prisma.Decimal),
    sortOrder: row.sortOrder,
    isPublic: row.isPublic,
    isActive: row.isActive,
    maxProducts: row.maxProducts,
    maxUsers: row.maxUsers,
    maxMonthlySales: row.maxMonthlySales,
    maxStores: row.maxStores,
    reportHistoryDays: row.reportHistoryDays,
    features: normalizePlanFeatures(row.features),
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function invalidatePlanCache(code?: string): void {
  if (code) {
    planCache.delete(code.toUpperCase());
  } else {
    planCache.clear();
  }
  allPlansCache = null;
}

export function invalidatePlatformConfigCache(): void {
  platformConfigCache = null;
}

export async function getAllPlanConfigs(options?: {
  includeInactive?: boolean;
  publicOnly?: boolean;
  bypassCache?: boolean;
}): Promise<PlanConfigDTO[]> {
  const now = Date.now();
  let list: PlanConfigDTO[];
  if (!options?.bypassCache && allPlansCache && allPlansCache.expiresAt > now) {
    list = allPlansCache.value;
  } else {
    const rows = await prisma.planConfig.findMany({
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    });
    list = rows.map(serializePlanConfig);
    allPlansCache = { value: list, expiresAt: now + CACHE_TTL_MS };
    for (const plan of list) {
      planCache.set(plan.code.toUpperCase(), { value: plan, expiresAt: now + CACHE_TTL_MS });
    }
  }

  return list.filter((p) => {
    if (!options?.includeInactive && !p.isActive) return false;
    if (options?.publicOnly && !p.isPublic) return false;
    return true;
  });
}

export async function getPlanConfig(
  code: string,
  options?: { bypassCache?: boolean }
): Promise<PlanConfigDTO | null> {
  const normalized = code.trim().toUpperCase();
  const now = Date.now();
  const cached = planCache.get(normalized);
  if (!options?.bypassCache && cached && cached.expiresAt > now) {
    return cached.value;
  }

  const row = await prisma.planConfig.findUnique({ where: { code: normalized } });
  if (!row) return null;
  const dto = serializePlanConfig(row);
  planCache.set(normalized, { value: dto, expiresAt: now + CACHE_TTL_MS });
  return dto;
}

const DEFAULT_PLATFORM_CONFIG: PlatformConfigDTO = {
  id: 'platform',
  defaultTrialPlanCode: 'PRO',
  defaultTrialDays: 14,
  gracePeriodDays: 3,
  extraProductPackSize: 50,
  extraProductMonthlyMmk: 5000,
  extraProductYearlyMmk: 50000,
  extraUserMonthlyMmk: 5000,
  extraUserYearlyMmk: 50000,
  extraBranchMonthlyMmk: 15000,
  extraBranchYearlyMmk: 150000,
  kbzPayName: null,
  kbzPayPhone: null,
  kbzPayQrImage: null,
  wavePayName: null,
  wavePayPhone: null,
  wavePayQrImage: null,
  bankTransferNotes: null,
  supportPhone: null,
  supportViber: null,
  supportEmail: null,
  allowSelfRegistration: true,
  requireEmailVerification: true,
  maintenanceMode: false,
  announcementBannerEn: null,
  announcementBannerMm: null,
  updatedAt: new Date(0).toISOString(),
};

export async function getPlatformConfig(options?: {
  bypassCache?: boolean;
}): Promise<PlatformConfigDTO> {
  const now = Date.now();
  if (!options?.bypassCache && platformConfigCache && platformConfigCache.expiresAt > now) {
    return platformConfigCache.value;
  }

  const row = await prisma.platformConfig.findUnique({ where: { id: 'platform' } });
  const dto: PlatformConfigDTO = row
    ? {
        id: row.id,
        defaultTrialPlanCode: row.defaultTrialPlanCode,
        defaultTrialDays: row.defaultTrialDays,
        gracePeriodDays: row.gracePeriodDays,
        extraProductPackSize: row.extraProductPackSize,
        extraProductMonthlyMmk: toNumber(row.extraProductMonthlyMmk),
        extraProductYearlyMmk: toNumber(row.extraProductYearlyMmk),
        extraUserMonthlyMmk: toNumber(row.extraUserMonthlyMmk),
        extraUserYearlyMmk: toNumber(row.extraUserYearlyMmk),
        extraBranchMonthlyMmk: toNumber(row.extraBranchMonthlyMmk),
        extraBranchYearlyMmk: toNumber(row.extraBranchYearlyMmk),
        kbzPayName: row.kbzPayName,
        kbzPayPhone: row.kbzPayPhone,
        kbzPayQrImage: row.kbzPayQrImage,
        wavePayName: row.wavePayName,
        wavePayPhone: row.wavePayPhone,
        wavePayQrImage: row.wavePayQrImage,
        bankTransferNotes: row.bankTransferNotes,
        supportPhone: row.supportPhone,
        supportViber: row.supportViber,
        supportEmail: row.supportEmail,
        allowSelfRegistration: row.allowSelfRegistration,
        requireEmailVerification: row.requireEmailVerification,
        maintenanceMode: row.maintenanceMode,
        announcementBannerEn: row.announcementBannerEn,
        announcementBannerMm: row.announcementBannerMm,
        updatedAt: row.updatedAt.toISOString(),
      }
    : DEFAULT_PLATFORM_CONFIG;

  platformConfigCache = { value: dto, expiresAt: now + CACHE_TTL_MS };
  return dto;
}
