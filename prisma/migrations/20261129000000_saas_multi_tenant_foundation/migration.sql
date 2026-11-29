-- ============================================================================
-- ShwePOS SaaS Multi-Tenant Foundation Migration (Zero-Loss / Idempotent)
-- Safe to run directly in Neon PostgreSQL SQL Editor on existing production DB.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Create SaaS Core Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "PlanConfig" (
    "code" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameMm" TEXT NOT NULL,
    "descriptionEn" TEXT,
    "descriptionMm" TEXT,
    "badgeTextEn" TEXT,
    "badgeTextMm" TEXT,
    "monthlyPriceMmk" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "yearlyPriceMmk" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "maxProducts" INTEGER NOT NULL DEFAULT 100,
    "maxUsers" INTEGER NOT NULL DEFAULT 1,
    "maxMonthlySales" INTEGER NOT NULL DEFAULT 300,
    "maxStores" INTEGER NOT NULL DEFAULT 1,
    "reportHistoryDays" INTEGER NOT NULL DEFAULT 30,
    "features" JSONB NOT NULL,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlanConfig_pkey" PRIMARY KEY ("code")
);

CREATE TABLE IF NOT EXISTS "PlatformConfig" (
    "id" TEXT NOT NULL DEFAULT 'platform',
    "defaultTrialPlanCode" TEXT NOT NULL DEFAULT 'PRO',
    "defaultTrialDays" INTEGER NOT NULL DEFAULT 14,
    "gracePeriodDays" INTEGER NOT NULL DEFAULT 3,
    "kbzPayName" TEXT,
    "kbzPayPhone" TEXT,
    "kbzPayQrImage" TEXT,
    "wavePayName" TEXT,
    "wavePayPhone" TEXT,
    "wavePayQrImage" TEXT,
    "bankTransferNotes" TEXT,
    "supportPhone" TEXT,
    "supportViber" TEXT,
    "supportEmail" TEXT,
    "allowSelfRegistration" BOOLEAN NOT NULL DEFAULT true,
    "requireEmailVerification" BOOLEAN NOT NULL DEFAULT true,
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "announcementBannerEn" TEXT,
    "announcementBannerMm" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Store" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "businessType" TEXT NOT NULL DEFAULT 'RETAIL',
    "phone" TEXT,
    "address" TEXT,
    "planCode" TEXT NOT NULL DEFAULT 'FREE',
    "subscriptionStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "graceEndsAt" TIMESTAMP(3),
    "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
    "hasDemoData" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "suspendedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "StoreRole" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "systemKey" TEXT,
    "permissions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoreRole_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "StoreMember" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeRoleId" TEXT NOT NULL,
    "isOwner" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoreMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SubscriptionRequest" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "submittedByUserId" TEXT NOT NULL,
    "targetPlanCode" TEXT NOT NULL,
    "billingCycle" TEXT NOT NULL,
    "amountMmk" DECIMAL(18,2) NOT NULL,
    "paymentProvider" TEXT NOT NULL,
    "transactionRef" TEXT NOT NULL,
    "payerPhone" TEXT,
    "slipImage" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubscriptionRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SubscriptionInvoice" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "planCode" TEXT NOT NULL,
    "billingCycle" TEXT NOT NULL,
    "amountMmk" DECIMAL(18,2) NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceRefId" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubscriptionInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "VoucherCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "planCode" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 30,
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "batchLabel" TEXT,
    "redeemedByStoreId" TEXT,
    "redeemedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VoucherCode_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "VerificationToken" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PlatformAuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetStoreId" TEXT,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformAuditLog_pkey" PRIMARY KEY ("id")
);

-- ----------------------------------------------------------------------------
-- 2. Seed Default PlanConfig & PlatformConfig
-- ----------------------------------------------------------------------------

INSERT INTO "PlanConfig" (
    "code", "nameEn", "nameMm", "descriptionEn", "descriptionMm", "badgeTextEn", "badgeTextMm",
    "monthlyPriceMmk", "yearlyPriceMmk", "sortOrder", "isPublic", "isActive",
    "maxProducts", "maxUsers", "maxMonthlySales", "maxStores", "reportHistoryDays", "features"
) VALUES
(
    'FREE',
    'Free Starter',
    'အခမဲ့ အစပြုပလန်',
    'Essential POS & stock tracking for solo shops getting started.',
    'ဆိုင်ငယ်များ စတင်အသုံးပြုရန် အခြေခံ POS နှင့် ကုန်ပစ္စည်းစာရင်း။',
    NULL,
    NULL,
    0, 0, 1, true, true,
    100, 1, 300, 1, 30,
    '{
      "creditLedger": false,
      "suppliersAndPurchases": false,
      "stocktake": false,
      "promotions": false,
      "quotations": false,
      "loyaltyPoints": false,
      "multiUnitPackaging": false,
      "advancedReports": false,
      "customRoles": false,
      "customerDisplay": false,
      "offlineQueue": false,
      "dataMigration": false,
      "auditLogs": false
    }'::jsonb
),
(
    'PRO',
    'Pro Retail',
    'Pro ဆိုင်လုပ်ငန်းပလန်',
    'Full retail operations: credit ledger, suppliers, promotions, custom roles & analytics.',
    'အကြွေးစာရင်း၊ ပေးသွင်းသူ၊ ပရိုမိုးရှင်း၊ စိတ်ကြိုက် Role နှင့် အစီရင်ခံစာအပြည့်အစုံ။',
    'Most Popular',
    'လူကြိုက်အများဆုံး',
    25000, 250000, 2, true, true,
    -1, 5, -1, 1, -1,
    '{
      "creditLedger": true,
      "suppliersAndPurchases": true,
      "stocktake": true,
      "promotions": true,
      "quotations": true,
      "loyaltyPoints": true,
      "multiUnitPackaging": true,
      "advancedReports": true,
      "customRoles": true,
      "customerDisplay": true,
      "offlineQueue": true,
      "dataMigration": true,
      "auditLogs": true
    }'::jsonb
),
(
    'BUSINESS',
    'Business Multi-Branch',
    'Business ဆိုင်ခွဲစုံပလန်',
    'Unlimited stores, unlimited staff, and enterprise retail management.',
    'ဆိုင်ခွဲအကန့်အသတ်မရှိ၊ ဝန်ထမ်းအကန့်အသတ်မရှိ လုပ်ငန်းကြီးများအတွက်။',
    'Multi-Branch',
    'ဆိုင်ခွဲများစွာ',
    50000, 500000, 3, true, true,
    -1, -1, -1, -1, -1,
    '{
      "creditLedger": true,
      "suppliersAndPurchases": true,
      "stocktake": true,
      "promotions": true,
      "quotations": true,
      "loyaltyPoints": true,
      "multiUnitPackaging": true,
      "advancedReports": true,
      "customRoles": true,
      "customerDisplay": true,
      "offlineQueue": true,
      "dataMigration": true,
      "auditLogs": true
    }'::jsonb
)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "PlatformConfig" ("id", "defaultTrialPlanCode", "defaultTrialDays", "gracePeriodDays")
VALUES ('platform', 'PRO', 14, 3)
ON CONFLICT ("id") DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Create Default Store & Default StoreRoles for Existing Data
-- ----------------------------------------------------------------------------

INSERT INTO "Store" (
    "id", "name", "slug", "businessType", "phone", "address",
    "planCode", "subscriptionStatus", "onboardingCompleted", "isActive"
)
SELECT
    'store_default',
    COALESCE((SELECT "businessName" FROM "Settings" LIMIT 1), 'ShwePOS'),
    'default-store',
    'RETAIL',
    (SELECT "phone" FROM "Settings" LIMIT 1),
    (SELECT "address" FROM "Settings" LIMIT 1),
    'BUSINESS',
    'ACTIVE',
    true,
    true
WHERE NOT EXISTS (SELECT 1 FROM "Store" WHERE "id" = 'store_default');

-- Default Owner Role (all permissions)
INSERT INTO "StoreRole" ("id", "storeId", "name", "description", "systemKey", "permissions")
VALUES (
    'role_default_owner',
    'store_default',
    'Owner',
    'Full unrestricted access to this store',
    'OWNER',
    '{
      "modules": {
        "dashboard": {"view": true, "edit": true, "delete": true},
        "pos": {"view": true, "edit": true, "delete": true},
        "shifts": {"view": true, "edit": true, "delete": true},
        "sales": {"view": true, "edit": true, "delete": true},
        "customers": {"view": true, "edit": true, "delete": true},
        "products": {"view": true, "edit": true, "delete": true},
        "categories": {"view": true, "edit": true, "delete": true},
        "inventory": {"view": true, "edit": true, "delete": true},
        "stocktake": {"view": true, "edit": true, "delete": true},
        "suppliers": {"view": true, "edit": true, "delete": true},
        "purchases": {"view": true, "edit": true, "delete": true},
        "promotions": {"view": true, "edit": true, "delete": true},
        "quotations": {"view": true, "edit": true, "delete": true},
        "expenses": {"view": true, "edit": true, "delete": true},
        "reports": {"view": true, "edit": true, "delete": true},
        "users": {"view": true, "edit": true, "delete": true},
        "roles": {"view": true, "edit": true, "delete": true},
        "settings": {"view": true, "edit": true, "delete": true},
        "auditLogs": {"view": true, "edit": true, "delete": true}
      },
      "capabilities": {
        "viewCostAndProfit": true,
        "posPriceOverride": true,
        "processRefundVoid": true,
        "exportData": true
      }
    }'::jsonb
)
ON CONFLICT ("id") DO NOTHING;

-- Default Manager Role
INSERT INTO "StoreRole" ("id", "storeId", "name", "description", "systemKey", "permissions")
VALUES (
    'role_default_manager',
    'store_default',
    'Manager',
    'Operations management for catalog, inventory, purchasing, sales & reports',
    'MANAGER',
    '{
      "modules": {
        "dashboard": {"view": true, "edit": true, "delete": false},
        "pos": {"view": true, "edit": true, "delete": false},
        "shifts": {"view": true, "edit": true, "delete": false},
        "sales": {"view": true, "edit": true, "delete": true},
        "customers": {"view": true, "edit": true, "delete": false},
        "products": {"view": true, "edit": true, "delete": false},
        "categories": {"view": true, "edit": true, "delete": false},
        "inventory": {"view": true, "edit": true, "delete": false},
        "stocktake": {"view": true, "edit": true, "delete": true},
        "suppliers": {"view": true, "edit": true, "delete": false},
        "purchases": {"view": true, "edit": true, "delete": true},
        "promotions": {"view": true, "edit": true, "delete": true},
        "quotations": {"view": true, "edit": true, "delete": true},
        "expenses": {"view": true, "edit": true, "delete": true},
        "reports": {"view": true, "edit": true, "delete": false},
        "users": {"view": false, "edit": false, "delete": false},
        "roles": {"view": false, "edit": false, "delete": false},
        "settings": {"view": false, "edit": false, "delete": false},
        "auditLogs": {"view": false, "edit": false, "delete": false}
      },
      "capabilities": {
        "viewCostAndProfit": true,
        "posPriceOverride": true,
        "processRefundVoid": true,
        "exportData": true
      }
    }'::jsonb
)
ON CONFLICT ("id") DO NOTHING;

-- Default Cashier Role
INSERT INTO "StoreRole" ("id", "storeId", "name", "description", "systemKey", "permissions")
VALUES (
    'role_default_cashier',
    'store_default',
    'Cashier',
    'Front-desk POS sales, cashier shift drawer, and customer quotations',
    'CASHIER',
    '{
      "modules": {
        "dashboard": {"view": true, "edit": false, "delete": false},
        "pos": {"view": true, "edit": true, "delete": false},
        "shifts": {"view": true, "edit": true, "delete": false},
        "sales": {"view": true, "edit": false, "delete": false},
        "customers": {"view": true, "edit": true, "delete": false},
        "products": {"view": true, "edit": false, "delete": false},
        "categories": {"view": true, "edit": false, "delete": false},
        "inventory": {"view": false, "edit": false, "delete": false},
        "stocktake": {"view": false, "edit": false, "delete": false},
        "suppliers": {"view": false, "edit": false, "delete": false},
        "purchases": {"view": false, "edit": false, "delete": false},
        "promotions": {"view": false, "edit": false, "delete": false},
        "quotations": {"view": true, "edit": true, "delete": false},
        "expenses": {"view": false, "edit": false, "delete": false},
        "reports": {"view": false, "edit": false, "delete": false},
        "users": {"view": false, "edit": false, "delete": false},
        "roles": {"view": false, "edit": false, "delete": false},
        "settings": {"view": false, "edit": false, "delete": false},
        "auditLogs": {"view": false, "edit": false, "delete": false}
      },
      "capabilities": {
        "viewCostAndProfit": false,
        "posPriceOverride": false,
        "processRefundVoid": false,
        "exportData": false
      }
    }'::jsonb
)
ON CONFLICT ("id") DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. Upgrade User Table & Backfill StoreMember Rows
-- ----------------------------------------------------------------------------

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "defaultStoreId" TEXT;

UPDATE "User"
SET
    "emailVerifiedAt" = COALESCE("emailVerifiedAt", CURRENT_TIMESTAMP),
    "defaultStoreId" = COALESCE("defaultStoreId", 'store_default'),
    "isPlatformAdmin" = CASE WHEN "role" = 'ADMIN' THEN true ELSE "isPlatformAdmin" END;

INSERT INTO "StoreMember" ("id", "storeId", "userId", "storeRoleId", "isOwner", "isActive")
SELECT
    'sm_default_' || u."id",
    'store_default',
    u."id",
    CASE
        WHEN u."role" = 'ADMIN' THEN 'role_default_owner'
        WHEN u."role" = 'MANAGER' THEN 'role_default_manager'
        ELSE 'role_default_cashier'
    END,
    CASE WHEN u."role" = 'ADMIN' THEN true ELSE false END,
    u."isActive"
FROM "User" u
WHERE NOT EXISTS (
    SELECT 1 FROM "StoreMember" sm
    WHERE sm."storeId" = 'store_default' AND sm."userId" = u."id"
);

-- ----------------------------------------------------------------------------
-- 5. Add storeId to All 21 Operational Tables & Backfill Existing Rows
-- ----------------------------------------------------------------------------

ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "ProductUnit" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "SalePayment" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "SaleAdjustment" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "StockMovement" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Expense" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Shift" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "CashDrawerMovement" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Settings" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "InvoiceCounter" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "DataMigrationAudit" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Supplier" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "SupplierPayment" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "StocktakeSession" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Promotion" ADD COLUMN IF NOT EXISTS "storeId" TEXT;
ALTER TABLE "Quotation" ADD COLUMN IF NOT EXISTS "storeId" TEXT;

UPDATE "Category" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Product" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "ProductUnit" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Customer" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Sale" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "SalePayment" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "SaleAdjustment" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "StockMovement" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Expense" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Shift" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "CashDrawerMovement" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Settings" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "InvoiceCounter" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "DataMigrationAudit" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Supplier" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "PurchaseOrder" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "SupplierPayment" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "AuditLog" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "StocktakeSession" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Promotion" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;
UPDATE "Quotation" SET "storeId" = 'store_default' WHERE "storeId" IS NULL;

-- Ensure Settings row exists for default store
INSERT INTO "Settings" ("id", "storeId", "businessName", "businessNameMm")
SELECT 'default', 'store_default', 'ShwePOS', 'ရွှေPOS'
WHERE NOT EXISTS (SELECT 1 FROM "Settings" WHERE "storeId" = 'store_default');

-- Enforce NOT NULL on storeId
ALTER TABLE "Category" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Product" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "ProductUnit" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Customer" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Sale" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "SalePayment" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "SaleAdjustment" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "StockMovement" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Expense" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Shift" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "CashDrawerMovement" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Settings" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "InvoiceCounter" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "DataMigrationAudit" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "SupplierPayment" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "AuditLog" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "StocktakeSession" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Promotion" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Quotation" ALTER COLUMN "storeId" SET NOT NULL;

-- ----------------------------------------------------------------------------
-- 6. Drop Old Global Unique Indexes & Recreate Store-Scoped Uniques / PKs
-- ----------------------------------------------------------------------------

-- Drop old global unique constraints first (in case created as CONSTRAINT), then standalone indexes
ALTER TABLE "Category" DROP CONSTRAINT IF EXISTS "Category_slug_key";
ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_sku_key";
ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_barcode_key";
ALTER TABLE "ProductUnit" DROP CONSTRAINT IF EXISTS "ProductUnit_barcode_key";
ALTER TABLE "Customer" DROP CONSTRAINT IF EXISTS "Customer_phone_key";
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_invoiceNumber_key";
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_clientSaleId_key";
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT IF EXISTS "PurchaseOrder_poNumber_key";
ALTER TABLE "StocktakeSession" DROP CONSTRAINT IF EXISTS "StocktakeSession_sessionNumber_key";
ALTER TABLE "Promotion" DROP CONSTRAINT IF EXISTS "Promotion_code_key";
ALTER TABLE "Quotation" DROP CONSTRAINT IF EXISTS "Quotation_quoteNumber_key";

DROP INDEX IF EXISTS "Category_slug_key";
DROP INDEX IF EXISTS "Product_sku_key";
DROP INDEX IF EXISTS "Product_barcode_key";
DROP INDEX IF EXISTS "ProductUnit_barcode_key";
DROP INDEX IF EXISTS "Customer_phone_key";
DROP INDEX IF EXISTS "Sale_invoiceNumber_key";
DROP INDEX IF EXISTS "Sale_clientSaleId_key";
DROP INDEX IF EXISTS "PurchaseOrder_poNumber_key";
DROP INDEX IF EXISTS "StocktakeSession_sessionNumber_key";
DROP INDEX IF EXISTS "Promotion_code_key";
DROP INDEX IF EXISTS "Quotation_quoteNumber_key";
DROP INDEX IF EXISTS "Shift_one_open_per_user_idx";

ALTER TABLE "InvoiceCounter" DROP CONSTRAINT IF EXISTS "InvoiceCounter_pkey";
ALTER TABLE "InvoiceCounter" ADD CONSTRAINT "InvoiceCounter_pkey" PRIMARY KEY ("storeId", "date");

-- SaaS Table Uniques & Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "Store_slug_key" ON "Store"("slug");
CREATE INDEX IF NOT EXISTS "Store_planCode_idx" ON "Store"("planCode");
CREATE INDEX IF NOT EXISTS "Store_subscriptionStatus_idx" ON "Store"("subscriptionStatus");
CREATE INDEX IF NOT EXISTS "Store_isActive_idx" ON "Store"("isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "StoreRole_storeId_name_key" ON "StoreRole"("storeId", "name");
CREATE INDEX IF NOT EXISTS "StoreRole_storeId_idx" ON "StoreRole"("storeId");
CREATE INDEX IF NOT EXISTS "StoreRole_storeId_systemKey_idx" ON "StoreRole"("storeId", "systemKey");

CREATE UNIQUE INDEX IF NOT EXISTS "StoreMember_storeId_userId_key" ON "StoreMember"("storeId", "userId");
CREATE INDEX IF NOT EXISTS "StoreMember_userId_isActive_idx" ON "StoreMember"("userId", "isActive");
CREATE INDEX IF NOT EXISTS "StoreMember_storeId_isActive_idx" ON "StoreMember"("storeId", "isActive");
CREATE INDEX IF NOT EXISTS "StoreMember_storeRoleId_idx" ON "StoreMember"("storeRoleId");

CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionRequest_paymentProvider_transactionRef_key" ON "SubscriptionRequest"("paymentProvider", "transactionRef");
CREATE INDEX IF NOT EXISTS "SubscriptionRequest_storeId_createdAt_idx" ON "SubscriptionRequest"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "SubscriptionRequest_status_createdAt_idx" ON "SubscriptionRequest"("status", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionInvoice_invoiceNumber_key" ON "SubscriptionInvoice"("invoiceNumber");
CREATE INDEX IF NOT EXISTS "SubscriptionInvoice_storeId_issuedAt_idx" ON "SubscriptionInvoice"("storeId", "issuedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "VoucherCode_code_key" ON "VoucherCode"("code");
CREATE INDEX IF NOT EXISTS "VoucherCode_isActive_expiresAt_idx" ON "VoucherCode"("isActive", "expiresAt");
CREATE INDEX IF NOT EXISTS "VoucherCode_batchLabel_idx" ON "VoucherCode"("batchLabel");

CREATE INDEX IF NOT EXISTS "VerificationToken_email_purpose_createdAt_idx" ON "VerificationToken"("email", "purpose", "createdAt");
CREATE INDEX IF NOT EXISTS "VerificationToken_expiresAt_idx" ON "VerificationToken"("expiresAt");

CREATE INDEX IF NOT EXISTS "PlatformAuditLog_actorUserId_createdAt_idx" ON "PlatformAuditLog"("actorUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_targetStoreId_createdAt_idx" ON "PlatformAuditLog"("targetStoreId", "createdAt");
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_action_idx" ON "PlatformAuditLog"("action");

-- Tenant-Scoped Composite Uniques & Performance Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "Settings_storeId_key" ON "Settings"("storeId");
CREATE UNIQUE INDEX IF NOT EXISTS "Category_storeId_slug_key" ON "Category"("storeId", "slug");
CREATE INDEX IF NOT EXISTS "Category_storeId_isActive_idx" ON "Category"("storeId", "isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "Product_storeId_sku_key" ON "Product"("storeId", "sku");
CREATE UNIQUE INDEX IF NOT EXISTS "Product_storeId_barcode_key" ON "Product"("storeId", "barcode");
CREATE INDEX IF NOT EXISTS "Product_storeId_isActive_categoryId_idx" ON "Product"("storeId", "isActive", "categoryId");
CREATE INDEX IF NOT EXISTS "Product_storeId_isActive_expiryDate_idx" ON "Product"("storeId", "isActive", "expiryDate");

CREATE UNIQUE INDEX IF NOT EXISTS "ProductUnit_storeId_barcode_key" ON "ProductUnit"("storeId", "barcode");
CREATE INDEX IF NOT EXISTS "ProductUnit_storeId_productId_idx" ON "ProductUnit"("storeId", "productId");

CREATE UNIQUE INDEX IF NOT EXISTS "Customer_storeId_phone_key" ON "Customer"("storeId", "phone");
CREATE INDEX IF NOT EXISTS "Customer_storeId_name_idx" ON "Customer"("storeId", "name");
CREATE INDEX IF NOT EXISTS "Customer_storeId_creditBalance_idx" ON "Customer"("storeId", "creditBalance");

CREATE UNIQUE INDEX IF NOT EXISTS "Sale_storeId_invoiceNumber_key" ON "Sale"("storeId", "invoiceNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "Sale_storeId_clientSaleId_key" ON "Sale"("storeId", "clientSaleId");
CREATE INDEX IF NOT EXISTS "Sale_storeId_status_createdAt_idx" ON "Sale"("storeId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Sale_storeId_userId_createdAt_idx" ON "Sale"("storeId", "userId", "createdAt");
CREATE INDEX IF NOT EXISTS "Sale_storeId_customerId_dueAmount_idx" ON "Sale"("storeId", "customerId", "dueAmount");
CREATE INDEX IF NOT EXISTS "Sale_storeId_createdAt_idx" ON "Sale"("storeId", "createdAt");

CREATE INDEX IF NOT EXISTS "SalePayment_storeId_createdAt_idx" ON "SalePayment"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "SaleAdjustment_storeId_createdAt_idx" ON "SaleAdjustment"("storeId", "createdAt");

CREATE INDEX IF NOT EXISTS "StockMovement_storeId_createdAt_idx" ON "StockMovement"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "StockMovement_storeId_productId_createdAt_idx" ON "StockMovement"("storeId", "productId", "createdAt");
CREATE INDEX IF NOT EXISTS "StockMovement_storeId_type_createdAt_idx" ON "StockMovement"("storeId", "type", "createdAt");

CREATE INDEX IF NOT EXISTS "Expense_storeId_date_idx" ON "Expense"("storeId", "date");
CREATE INDEX IF NOT EXISTS "Expense_storeId_category_date_idx" ON "Expense"("storeId", "category", "date");

CREATE INDEX IF NOT EXISTS "Shift_storeId_userId_status_idx" ON "Shift"("storeId", "userId", "status");
CREATE INDEX IF NOT EXISTS "Shift_storeId_openedAt_idx" ON "Shift"("storeId", "openedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "Shift_one_open_per_store_user_idx" ON "Shift"("storeId", "userId") WHERE "status" = 'OPEN';

CREATE INDEX IF NOT EXISTS "CashDrawerMovement_storeId_shiftId_idx" ON "CashDrawerMovement"("storeId", "shiftId");
CREATE INDEX IF NOT EXISTS "DataMigrationAudit_storeId_createdAt_idx" ON "DataMigrationAudit"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "Supplier_storeId_isActive_idx" ON "Supplier"("storeId", "isActive");
CREATE INDEX IF NOT EXISTS "Supplier_storeId_creditBalance_idx" ON "Supplier"("storeId", "creditBalance");

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_storeId_poNumber_key" ON "PurchaseOrder"("storeId", "poNumber");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_storeId_supplierId_idx" ON "PurchaseOrder"("storeId", "supplierId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_storeId_userId_idx" ON "PurchaseOrder"("storeId", "userId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_storeId_createdAt_idx" ON "PurchaseOrder"("storeId", "createdAt");

CREATE INDEX IF NOT EXISTS "SupplierPayment_storeId_supplierId_idx" ON "SupplierPayment"("storeId", "supplierId");
CREATE INDEX IF NOT EXISTS "SupplierPayment_storeId_createdAt_idx" ON "SupplierPayment"("storeId", "createdAt");

CREATE INDEX IF NOT EXISTS "AuditLog_storeId_createdAt_idx" ON "AuditLog"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_storeId_action_idx" ON "AuditLog"("storeId", "action");
CREATE INDEX IF NOT EXISTS "AuditLog_storeId_entityType_idx" ON "AuditLog"("storeId", "entityType");

CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeSession_storeId_sessionNumber_key" ON "StocktakeSession"("storeId", "sessionNumber");
CREATE INDEX IF NOT EXISTS "StocktakeSession_storeId_status_idx" ON "StocktakeSession"("storeId", "status");
CREATE INDEX IF NOT EXISTS "StocktakeSession_storeId_createdAt_idx" ON "StocktakeSession"("storeId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "Promotion_storeId_code_key" ON "Promotion"("storeId", "code");
CREATE INDEX IF NOT EXISTS "Promotion_storeId_isActive_startDate_endDate_idx" ON "Promotion"("storeId", "isActive", "startDate", "endDate");
CREATE INDEX IF NOT EXISTS "Promotion_storeId_code_idx" ON "Promotion"("storeId", "code");

CREATE UNIQUE INDEX IF NOT EXISTS "Quotation_storeId_quoteNumber_key" ON "Quotation"("storeId", "quoteNumber");
CREATE INDEX IF NOT EXISTS "Quotation_storeId_status_idx" ON "Quotation"("storeId", "status");
CREATE INDEX IF NOT EXISTS "Quotation_storeId_customerId_idx" ON "Quotation"("storeId", "customerId");
CREATE INDEX IF NOT EXISTS "Quotation_storeId_createdAt_idx" ON "Quotation"("storeId", "createdAt");

-- ----------------------------------------------------------------------------
-- 7. Add Foreign Keys Safely (Idempotent DO block)
-- ----------------------------------------------------------------------------

DO $$
DECLARE
    fk RECORD;
BEGIN
    FOR fk IN
        SELECT * FROM (VALUES
            ('Store', 'Store_planCode_fkey', 'FOREIGN KEY ("planCode") REFERENCES "PlanConfig"("code") ON DELETE RESTRICT ON UPDATE CASCADE'),
            ('StoreRole', 'StoreRole_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('StoreMember', 'StoreMember_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('StoreMember', 'StoreMember_userId_fkey', 'FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('StoreMember', 'StoreMember_storeRoleId_fkey', 'FOREIGN KEY ("storeRoleId") REFERENCES "StoreRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE'),
            ('SubscriptionRequest', 'SubscriptionRequest_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('SubscriptionRequest', 'SubscriptionRequest_submittedByUserId_fkey', 'FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE'),
            ('SubscriptionRequest', 'SubscriptionRequest_reviewedByUserId_fkey', 'FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE'),
            ('SubscriptionInvoice', 'SubscriptionInvoice_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('VoucherCode', 'VoucherCode_redeemedByStoreId_fkey', 'FOREIGN KEY ("redeemedByStoreId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE'),
            ('VoucherCode', 'VoucherCode_createdByUserId_fkey', 'FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE'),
            ('PlatformAuditLog', 'PlatformAuditLog_actorUserId_fkey', 'FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE'),
            ('PlatformAuditLog', 'PlatformAuditLog_targetStoreId_fkey', 'FOREIGN KEY ("targetStoreId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE'),
            ('Category', 'Category_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Product', 'Product_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('ProductUnit', 'ProductUnit_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Customer', 'Customer_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Sale', 'Sale_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('SalePayment', 'SalePayment_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('SaleAdjustment', 'SaleAdjustment_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('StockMovement', 'StockMovement_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Expense', 'Expense_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Shift', 'Shift_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('CashDrawerMovement', 'CashDrawerMovement_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Settings', 'Settings_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('InvoiceCounter', 'InvoiceCounter_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('DataMigrationAudit', 'DataMigrationAudit_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Supplier', 'Supplier_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('PurchaseOrder', 'PurchaseOrder_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('SupplierPayment', 'SupplierPayment_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('AuditLog', 'AuditLog_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('StocktakeSession', 'StocktakeSession_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Promotion', 'Promotion_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
            ('Quotation', 'Quotation_storeId_fkey', 'FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE')
        ) AS t(table_name, constraint_name, fk_clause)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = fk.constraint_name
        ) THEN
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I %s', fk.table_name, fk.constraint_name, fk.fk_clause);
        END IF;
    END LOOP;
END $$;

COMMIT;
