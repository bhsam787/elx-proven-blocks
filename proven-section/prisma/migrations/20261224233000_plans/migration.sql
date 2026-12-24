-- CreateTable
CREATE TABLE "ShopPlan" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "appKey" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'free',
    "billingPeriod" TEXT,
    "trialEndsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "nextPlan" TEXT,
    "checkedAt" TIMESTAMP(3),
    "testPlan" TEXT,
    "settledPlan" TEXT,
    "lastSwapAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShopPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FreeSlot" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "appKey" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "widgetId" TEXT NOT NULL,
    "widgetName" TEXT NOT NULL,
    "filledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "graceUntil" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FreeSlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopPlan_shopId_appKey_key" ON "ShopPlan"("shopId", "appKey");

-- CreateIndex
CREATE UNIQUE INDEX "FreeSlot_shopId_appKey_slot_key" ON "FreeSlot"("shopId", "appKey", "slot");

-- AddForeignKey
ALTER TABLE "ShopPlan" ADD CONSTRAINT "ShopPlan_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeSlot" ADD CONSTRAINT "FreeSlot_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
