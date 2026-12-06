-- Add configurable extra-product pack add-on pricing to PlatformConfig
ALTER TABLE "PlatformConfig"
  ADD COLUMN "extraProductPackSize" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN "extraProductMonthlyMmk" DECIMAL(18,2) NOT NULL DEFAULT 5000,
  ADD COLUMN "extraProductYearlyMmk" DECIMAL(18,2) NOT NULL DEFAULT 50000;

-- Add active recurring extra-product slots & expiry to Store
ALTER TABLE "Store"
  ADD COLUMN "extraProductSlots" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraProductSlotsEndsAt" TIMESTAMP(3);

-- Snapshot requested/purchased product pack count & total items on SubscriptionRequest & SubscriptionInvoice
ALTER TABLE "SubscriptionRequest"
  ADD COLUMN "extraProductQty" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraProductUnits" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "SubscriptionInvoice"
  ADD COLUMN "extraProductQty" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraProductUnits" INTEGER NOT NULL DEFAULT 0;

-- Set PRO plan base active products to 300 (FREE stays 100; extra items sold via recurring packs)
UPDATE "PlanConfig"
SET
  "maxProducts" = 300,
  "descriptionEn" = 'Full enterprise retail POS with 300 base products, unlimited sales & all 13 modules. Add extra products, staff users, or branches anytime.',
  "descriptionMm" = 'အခြေခံ ကုန်ပစ္စည်း ၃၀၀ မျိုး၊ ဘောင်ချာ အကန့်အသတ်မရှိ + Feature ၁၃ မျိုးလုံး ပါဝင်သည်။ ကုန်ပစ္စည်း၊ ဝန်ထမ်းနှင့် ဆိုင်ခွဲများကို လိုအပ်သလောက် ထပ်တိုးနိုင်သည်။'
WHERE "code" = 'PRO';
