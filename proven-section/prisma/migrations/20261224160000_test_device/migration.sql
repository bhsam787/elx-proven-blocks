-- Which devices an on-store A/B test runs on: "all", "mobile" (phones) or "desktop" (computers and tablets).
ALTER TABLE "Widget" ADD COLUMN "testDevice" TEXT NOT NULL DEFAULT 'all';
