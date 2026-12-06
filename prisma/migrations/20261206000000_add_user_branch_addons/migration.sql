-- Add per-user & per-branch recurring add-on pricing to PlatformConfig
ALTER TABLE "PlatformConfig"
  ADD COLUMN "extraUserMonthlyMmk" DECIMAL(18,2) NOT NULL DEFAULT 5000,
  ADD COLUMN "extraUserYearlyMmk" DECIMAL(18,2) NOT NULL DEFAULT 50000,
  ADD COLUMN "extraBranchMonthlyMmk" DECIMAL(18,2) NOT NULL DEFAULT 15000,
  ADD COLUMN "extraBranchYearlyMmk" DECIMAL(18,2) NOT NULL DEFAULT 150000;

-- Add active recurring add-on slots & expiry dates to Store
ALTER TABLE "Store"
  ADD COLUMN "extraUserSlots" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraUserSlotsEndsAt" TIMESTAMP(3),
  ADD COLUMN "extraBranchSlots" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraBranchSlotsEndsAt" TIMESTAMP(3);

-- Track add-on quantities & request type on SubscriptionRequest & SubscriptionInvoice
ALTER TABLE "SubscriptionRequest"
  ADD COLUMN "requestType" TEXT NOT NULL DEFAULT 'PLAN_UPGRADE',
  ADD COLUMN "extraUserQty" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraBranchQty" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "SubscriptionInvoice"
  ADD COLUMN "requestType" TEXT NOT NULL DEFAULT 'PLAN_UPGRADE',
  ADD COLUMN "extraUserQty" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraBranchQty" INTEGER NOT NULL DEFAULT 0;

-- Switch to 2-tier public plan structure (FREE + PRO with base 1 user & 1 branch + paid add-ons)
UPDATE "PlanConfig"
SET
  "maxUsers" = 1,
  "maxStores" = 1,
  "features" = jsonb_set(COALESCE("features"::jsonb, '{}'::jsonb), '{multiBranch}', 'true'::jsonb, true),
  "descriptionEn" = 'Full enterprise retail POS with unlimited items, sales & all 13 modules. Add extra staff users or branches anytime.',
  "descriptionMm" = 'ကုန်ပစ္စည်းနှင့် ဘောင်ချာ အကန့်အသတ်မရှိ + လုပ်ငန်းသုံး Feature ၁၃ မျိုးလုံး ပါဝင်သည်။ ဝန်ထမ်းနှင့် ဆိုင်ခွဲများကို လိုအပ်သလောက် ထပ်တိုးနိုင်သည်။'
WHERE "code" = 'PRO';

UPDATE "PlanConfig"
SET
  "isPublic" = false,
  "isActive" = false
WHERE "code" = 'BUSINESS';

-- Align default SuperAdmin store to PRO (indefinite) if currently on deactivated BUSINESS plan
UPDATE "Store"
SET "planCode" = 'PRO'
WHERE "id" = 'store_default' AND "planCode" = 'BUSINESS';
