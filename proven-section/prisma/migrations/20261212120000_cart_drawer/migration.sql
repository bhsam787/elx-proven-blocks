-- CreateTable
CREATE TABLE "CartDrawer" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "draft" JSONB NOT NULL,
    "published" JSONB,
    "publishedAt" TIMESTAMP(3),
    "isLive" BOOLEAN NOT NULL DEFAULT false,
    "template" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CartDrawer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CartDrawerVersion" (
    "id" TEXT NOT NULL,
    "drawerId" TEXT NOT NULL,
    "design" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CartDrawerVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CartDrawer_shopId_updatedAt_idx" ON "CartDrawer"("shopId", "updatedAt");

-- CreateIndex
CREATE INDEX "CartDrawerVersion_drawerId_createdAt_idx" ON "CartDrawerVersion"("drawerId", "createdAt");

-- AddForeignKey
ALTER TABLE "CartDrawer" ADD CONSTRAINT "CartDrawer_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartDrawerVersion" ADD CONSTRAINT "CartDrawerVersion_drawerId_fkey" FOREIGN KEY ("drawerId") REFERENCES "CartDrawer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
