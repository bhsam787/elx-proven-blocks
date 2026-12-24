-- The final result of every ended A/B test. Goes with the shop's data (cascade).
CREATE TABLE "StoreTestResult" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "layout" TEXT,
    "device" TEXT NOT NULL DEFAULT 'all',
    "pages" TEXT NOT NULL DEFAULT '',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,
    "split" INTEGER NOT NULL,
    "showVisitors" INTEGER NOT NULL,
    "holdVisitors" INTEGER NOT NULL,
    "showOrders" INTEGER NOT NULL,
    "holdOrders" INTEGER NOT NULL,
    "showRevenue" DECIMAL(14,2) NOT NULL,
    "holdRevenue" DECIMAL(14,2) NOT NULL,
    "currency" TEXT,
    "conversionLift" DOUBLE PRECISION,
    "revenueLift" DOUBLE PRECISION,
    "confidence" DOUBLE PRECISION,
    "revenueConfidence" DOUBLE PRECISION,
    "outcome" TEXT NOT NULL,
    "isTestStore" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreTestResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreTestResult_kind_isTestStore_idx" ON "StoreTestResult"("kind", "isTestStore");

-- CreateIndex
CREATE UNIQUE INDEX "StoreTestResult_shopId_kind_refId_startedAt_key" ON "StoreTestResult"("shopId", "kind", "refId", "startedAt");

-- AddForeignKey
ALTER TABLE "StoreTestResult" ADD CONSTRAINT "StoreTestResult_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sum of squared order values per day and group: how sure a revenue lift is needs their spread.
ALTER TABLE "WidgetDailyStat" ADD COLUMN "revenueSq" DOUBLE PRECISION NOT NULL DEFAULT 0;
