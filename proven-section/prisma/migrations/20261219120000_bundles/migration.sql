-- CreateTable
CREATE TABLE "Bundle" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "draft" JSONB NOT NULL,
    "published" JSONB,
    "publishedAt" TIMESTAMP(3),
    "template" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bundle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BundleDailyStat" (
    "id" TEXT NOT NULL,
    "bundleId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'main',
    "views" INTEGER NOT NULL DEFAULT 0,
    "selects" INTEGER NOT NULL DEFAULT 0,
    "adds" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" INTEGER NOT NULL DEFAULT 0,
    "units" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BundleDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bundle_shopId_code_key" ON "Bundle"("shopId", "code");

-- CreateIndex
CREATE INDEX "Bundle_shopId_updatedAt_idx" ON "Bundle"("shopId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BundleDailyStat_bundleId_day_variant_key" ON "BundleDailyStat"("bundleId", "day", "variant");

-- CreateIndex
CREATE INDEX "BundleDailyStat_day_idx" ON "BundleDailyStat"("day");

-- AddForeignKey
ALTER TABLE "Bundle" ADD CONSTRAINT "Bundle_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BundleDailyStat" ADD CONSTRAINT "BundleDailyStat_bundleId_fkey" FOREIGN KEY ("bundleId") REFERENCES "Bundle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
