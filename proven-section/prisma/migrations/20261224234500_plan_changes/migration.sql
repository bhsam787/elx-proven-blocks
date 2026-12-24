-- AlterTable
ALTER TABLE "ShopPlan" ADD COLUMN "cancelled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "nextPeriod" TEXT,
ADD COLUMN "pausedByPlan" JSONB;
