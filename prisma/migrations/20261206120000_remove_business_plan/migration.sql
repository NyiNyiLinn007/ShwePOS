-- Safely migrate any remaining references from BUSINESS to PRO, then delete BUSINESS from PlanConfig
UPDATE "Store"
SET "planCode" = 'PRO'
WHERE "planCode" = 'BUSINESS';

UPDATE "PlatformConfig"
SET "defaultTrialPlanCode" = 'PRO'
WHERE "defaultTrialPlanCode" = 'BUSINESS';

DELETE FROM "VoucherCode"
WHERE "planCode" = 'BUSINESS';

DELETE FROM "PlanConfig"
WHERE "code" = 'BUSINESS';
