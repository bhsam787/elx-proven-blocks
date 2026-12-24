-- The daily counters again, split by the shopper's device (additive: the totals stay where they are).
-- CreateTable
CREATE TABLE "WidgetDeviceStat" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "widgetCode" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'all',
    "device" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "interactions" INTEGER NOT NULL DEFAULT 0,
    "addToCarts" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "WidgetDeviceStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopDeviceStat" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "device" TEXT NOT NULL,
    "visitors" INTEGER NOT NULL DEFAULT 0,
    "seenVisitors" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "seenOrders" INTEGER NOT NULL DEFAULT 0,
    "seenRevenue" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "ShopDeviceStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BundleDeviceStat" (
    "id" TEXT NOT NULL,
    "bundleId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'main',
    "device" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "selects" INTEGER NOT NULL DEFAULT 0,
    "adds" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" INTEGER NOT NULL DEFAULT 0,
    "units" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BundleDeviceStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WidgetDeviceStat_shopId_day_idx" ON "WidgetDeviceStat"("shopId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "WidgetDeviceStat_shopId_widgetCode_day_variant_device_key" ON "WidgetDeviceStat"("shopId", "widgetCode", "day", "variant", "device");

-- CreateIndex
CREATE UNIQUE INDEX "ShopDeviceStat_shopId_day_device_key" ON "ShopDeviceStat"("shopId", "day", "device");

-- CreateIndex
CREATE INDEX "BundleDeviceStat_day_idx" ON "BundleDeviceStat"("day");

-- CreateIndex
CREATE UNIQUE INDEX "BundleDeviceStat_bundleId_day_variant_device_key" ON "BundleDeviceStat"("bundleId", "day", "variant", "device");

-- AddForeignKey
ALTER TABLE "WidgetDeviceStat" ADD CONSTRAINT "WidgetDeviceStat_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopDeviceStat" ADD CONSTRAINT "ShopDeviceStat_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BundleDeviceStat" ADD CONSTRAINT "BundleDeviceStat_bundleId_fkey" FOREIGN KEY ("bundleId") REFERENCES "Bundle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

