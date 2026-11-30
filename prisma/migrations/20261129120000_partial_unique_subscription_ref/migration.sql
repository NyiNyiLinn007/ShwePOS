-- H-11: Replace unconditional unique index on SubscriptionRequest(paymentProvider, transactionRef)
-- with a PostgreSQL partial unique index covering only PENDING and APPROVED requests,
-- allowing store owners to resubmit corrected slips after a REJECTED typo while preserving anti-fraud protection.

ALTER TABLE "SubscriptionRequest"
  DROP CONSTRAINT IF EXISTS "SubscriptionRequest_paymentProvider_transactionRef_key";

DROP INDEX IF EXISTS "SubscriptionRequest_paymentProvider_transactionRef_key";

CREATE INDEX IF NOT EXISTS "SubscriptionRequest_paymentProvider_transactionRef_idx"
  ON "SubscriptionRequest" ("paymentProvider", "transactionRef");

CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionRequest_active_provider_ref_uidx"
  ON "SubscriptionRequest" ("paymentProvider", "transactionRef")
  WHERE "status" IN ('PENDING', 'APPROVED');
