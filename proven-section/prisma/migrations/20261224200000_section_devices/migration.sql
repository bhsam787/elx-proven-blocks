-- Devices the section is on: any of m (phones), t (tablets), d (computers); '' = off everywhere.
ALTER TABLE "Widget" ADD COLUMN "devices" TEXT NOT NULL DEFAULT 'mtd';
