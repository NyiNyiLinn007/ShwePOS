-- Create StoreFeedback table for store-owner suggestions & bug reports to Platform Admin
CREATE TABLE "StoreFeedback" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'SUGGESTION',
    "rating" INTEGER,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "contactPhone" TEXT,
    "screenshot" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "adminReply" TEXT,
    "repliedByUserId" TEXT,
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreFeedback_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StoreFeedback_storeId_createdAt_idx" ON "StoreFeedback"("storeId", "createdAt");
CREATE INDEX "StoreFeedback_status_createdAt_idx" ON "StoreFeedback"("status", "createdAt");
CREATE INDEX "StoreFeedback_category_idx" ON "StoreFeedback"("category");

ALTER TABLE "StoreFeedback" ADD CONSTRAINT "StoreFeedback_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreFeedback" ADD CONSTRAINT "StoreFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreFeedback" ADD CONSTRAINT "StoreFeedback_repliedByUserId_fkey" FOREIGN KEY ("repliedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
