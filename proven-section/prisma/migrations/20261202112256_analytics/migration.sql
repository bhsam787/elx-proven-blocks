-- AlterTable
ALTER TABLE "Shop" ADD COLUMN     "pixelCheckedAt" TIMESTAMP(3),
ADD COLUMN     "pixelEndpoint" TEXT,
ADD COLUMN     "pixelError" TEXT,
ADD COLUMN     "pixelStatus" TEXT NOT NULL DEFAULT 'missing';

-- AlterTable
ALTER TABLE "Widget" ADD COLUMN     "testMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "testSplit" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "testStartedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "WidgetDailyStat" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "widgetCode" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'all',
    "views" INTEGER NOT NULL DEFAULT 0,
    "interactions" INTEGER NOT NULL DEFAULT 0,
    "addToCarts" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "WidgetDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopDailyStat" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "sessions" INTEGER,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT,

    CONSTRAINT "ShopDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributedOrder" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "AttributedOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WidgetDailyStat_shopId_day_idx" ON "WidgetDailyStat"("shopId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "WidgetDailyStat_shopId_widgetCode_day_variant_key" ON "WidgetDailyStat"("shopId", "widgetCode", "day", "variant");

-- CreateIndex
CREATE UNIQUE INDEX "ShopDailyStat_shopId_day_key" ON "ShopDailyStat"("shopId", "day");

-- CreateIndex
CREATE INDEX "AttributedOrder_day_idx" ON "AttributedOrder"("day");

-- CreateIndex
CREATE UNIQUE INDEX "AttributedOrder_shopId_orderId_key" ON "AttributedOrder"("shopId", "orderId");

-- AddForeignKey
ALTER TABLE "WidgetDailyStat" ADD CONSTRAINT "WidgetDailyStat_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopDailyStat" ADD CONSTRAINT "ShopDailyStat_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributedOrder" ADD CONSTRAINT "AttributedOrder_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
