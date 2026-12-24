import prisma from "../db.server";
import { bundleNumbers, sectionNumbers, spreadKnown, type GroupTotals, type ResultNumbers } from "../sections/storeProof";
import type { BundleTestInfo } from "../bundles/testResults";
import { testDeviceOf } from "../utils/testDevice";
import { effectivePlacement, placementOf } from "../widgets/placement";

/**
 * Writes the final result of an ended A/B test into "StoreTestResult": the merchant's
 * own test history. One row per test run (shop, section or bundle, start), so recording
 * twice updates the row. Deleted with the shop's data. Call it BEFORE the test is
 * switched off or its section deleted. Nothing here throws: ending a test always works.
 */

const layoutOf = (settings: Record<string, unknown>) => {
  const look = settings.look;
  return typeof look === "string" && /^[a-z0-9_-]{1,40}$/i.test(look) ? look : "classic";
};

interface Result {
  shopId: string;
  kind: "section" | "bundle";
  refId: string;
  type: string;
  layout: string | null;
  device: string;
  pages: string;
  startedAt: Date;
  split: number;
  show: GroupTotals;
  hold: GroupTotals;
  numbers: ResultNumbers;
}

async function save(r: Result) {
  await prisma.$executeRaw`
    INSERT INTO "StoreTestResult"
      ("id", "shopId", "kind", "refId", "type", "layout", "device", "pages", "startedAt", "endedAt", "split",
       "showVisitors", "holdVisitors", "showOrders", "holdOrders", "showRevenue", "holdRevenue", "currency",
       "conversionLift", "revenueLift", "confidence", "revenueConfidence", "outcome", "isTestStore")
    SELECT gen_random_uuid()::text, s."id", ${r.kind}, ${r.refId}, ${r.type}, ${r.layout}, ${r.device}, ${r.pages}, ${r.startedAt},
      NOW() AT TIME ZONE 'UTC', ${r.split}::int,
      ${r.show.visitors}::int, ${r.hold.visitors}::int, ${r.show.orders}::int, ${r.hold.orders}::int,
      ${r.show.revenue.toFixed(2)}::numeric, ${r.hold.revenue.toFixed(2)}::numeric,
      (SELECT d."currency" FROM "ShopDailyStat" d WHERE d."shopId" = s."id" AND d."currency" IS NOT NULL ORDER BY d."day" DESC LIMIT 1),
      ${r.numbers.conversionLift}::float8, ${r.numbers.revenueLift}::float8, ${r.numbers.confidence}::float8,
      ${r.numbers.revenueConfidence}::float8, ${r.numbers.outcome}, s."isDevStore"
    FROM "Shop" s WHERE s."id" = ${r.shopId}
    ON CONFLICT ("shopId", "kind", "refId", "startedAt") DO UPDATE SET
      "layout" = EXCLUDED."layout", "device" = EXCLUDED."device", "pages" = EXCLUDED."pages", "endedAt" = EXCLUDED."endedAt",
      "split" = EXCLUDED."split", "showVisitors" = EXCLUDED."showVisitors", "holdVisitors" = EXCLUDED."holdVisitors",
      "showOrders" = EXCLUDED."showOrders", "holdOrders" = EXCLUDED."holdOrders", "showRevenue" = EXCLUDED."showRevenue",
      "holdRevenue" = EXCLUDED."holdRevenue", "currency" = EXCLUDED."currency", "conversionLift" = EXCLUDED."conversionLift",
      "revenueLift" = EXCLUDED."revenueLift", "confidence" = EXCLUDED."confidence", "revenueConfidence" = EXCLUDED."revenueConfidence",
      "outcome" = EXCLUDED."outcome", "isTestStore" = EXCLUDED."isTestStore", "updatedAt" = CURRENT_TIMESTAMP`;
}

interface StatRow {
  variant: string;
  views: number;
  orders: number;
  revenue: number;
  revenueSq: number;
}

/** Records the running test of one section, or of every section of the shop (uninstall). */
export async function recordSectionTests(shopId: string, widgetId?: string): Promise<void> {
  try {
    const widgets = await prisma.$queryRaw<
      { id: string; code: string; type: string; settings: unknown; testSplit: number; testDevice: string; testStartedAt: Date }[]
    >`
      SELECT "id", "code", "type", "settings", "testSplit", "testDevice", "testStartedAt" FROM "Widget"
      WHERE "shopId" = ${shopId} AND "testMode" AND "testStartedAt" IS NOT NULL AND (${widgetId ?? null}::text IS NULL OR "id" = ${widgetId ?? null})`;
    for (const widget of widgets) {
      try {
        const rows = await prisma.$queryRaw<StatRow[]>`
          SELECT "variant", "views", "orders", "revenue"::float8 AS "revenue", "revenueSq" FROM "WidgetDailyStat"
          WHERE "shopId" = ${shopId} AND "widgetCode" = ${widget.code} AND "variant" IN ('show', 'holdout') AND "day" >= ${widget.testStartedAt}::date`;
        const group = (variant: string): GroupTotals => {
          const own = rows.filter((row) => row.variant === variant);
          const sum = (key: "views" | "orders" | "revenue" | "revenueSq") => own.reduce((total, row) => total + row[key], 0);
          return { visitors: sum("views"), orders: sum("orders"), revenue: sum("revenue"), revenueSq: spreadKnown(own) ? sum("revenueSq") : null };
        };
        const show = group("show");
        const hold = group("holdout");
        const settings = (widget.settings ?? {}) as Record<string, unknown>;
        await save({
          shopId,
          kind: "section",
          refId: widget.id,
          type: widget.type,
          layout: layoutOf(settings),
          device: testDeviceOf(widget.testDevice),
          pages: (effectivePlacement(placementOf(settings), widget.type).pages ?? []).join(","),
          startedAt: widget.testStartedAt,
          split: widget.testSplit || 50,
          show,
          hold,
          numbers: sectionNumbers(show, hold),
        });
      } catch (error) {
        console.error(`Test result not recorded for section ${widget.id}`, error);
      }
    }
  } catch (error) {
    console.error(`Test results not recorded for shop ${shopId}`, error);
  }
}

/** Records a bundle test that is ending (`bundles.server.ts` reads it and calls this). */
export async function saveBundleResult(shopId: string, kind: string, test: BundleTestInfo): Promise<void> {
  const { show, hold, split, ...numbers } = bundleNumbers(test);
  await save({
    shopId,
    kind: "bundle",
    refId: test.id,
    type: kind,
    layout: null,
    device: "all",
    pages: "",
    startedAt: new Date(test.startedAt),
    split,
    show,
    hold,
    numbers,
  });
}
