import { testDeviceOf, type TestDevice } from "../utils/testDevice";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { Prisma } from "@prisma/client";
import prisma from "../db.server";
import { findSection } from "../sections/catalog";
import { getPixelState, type PixelStatus } from "./pixel.server";
import { publishWidgets } from "./widgets.server";
import { recordSectionTests } from "./test-results.server";
import { testVerdict } from "./analytics-stats";
import { shopStats, widgetStats as widgetStatTable } from "./device-stats.server";
import { DEVICES, type DeviceFilter, type DeviceReport } from "../utils/device";

/**
 * Section analytics for the dashboard (contract: ANALYTICS_CONTRACT.md).
 * Counters come from the web pixel through /api/events (no personal data).
 *
 * Everything new is read with SQL rather than the Prisma models, so this
 * works on a dev server that still runs the Prisma client it started with.
 *
 * Honesty: "orders"/"revenue" are orders where the shopper SAW a section
 * (influenced), never "caused by". Only the holdout test makes causal claims.
 */

export type Range = "7d" | "30d" | "90d";

export interface AnalyticsTotals {
  views: number;
  interactions: number;
  addToCarts: number;
  orders: number;
  revenue: number;
  currency: string;
  /** Share of all pixel-seen orders, 0..1. */
  ordersShare: number | null;
}
export interface DailyPoint {
  day: string;
  views: number;
  orders: number;
  revenue: number;
}
/** First day a widget got views. */
export interface WidgetMarker {
  day: string;
  code: string;
  name: string;
  type: string;
}
export interface TestResult {
  status: "off" | "too_early" | "winning" | "losing" | "no_difference";
  showVisitors: number;
  holdVisitors: number;
  showConversion: number;
  holdConversion: number;
  /** Relative. */
  lift: number | null;
  /** 0..1 */
  confidence: number | null;
  startedAt: string | null;
  split: number;
  device: TestDevice;
  /** Per day in the range (since the test started): visitors and orders per group. */
  daily: TestDay[];
}
export interface TestDay {
  day: string;
  showV: number;
  showO: number;
  holdV: number;
  holdO: number;
}
export interface WidgetStats {
  id: string;
  code: string;
  name: string;
  type: string;
  sectionName: string;
  icon: string;
  totals: AnalyticsTotals;
  /** The previous equal period, for ▲▼. */
  previous: AnalyticsTotals;
  /** First day this section got a view (any time), or null. */
  firstSeen: string | null;
  series: DailyPoint[];
  test: TestResult;
}
/**
 * Whole-store counts from the pixel. "seen" = shoppers who saw at least one
 * ELX section that day; the rest didn't. Visitors are unique per day.
 */
export interface StoreTotals {
  visitors: number;
  seenVisitors: number;
  orders: number;
  seenOrders: number;
  revenue: number;
  seenRevenue: number;
}
/** Store conversion before vs since a section first got views. */
export interface BeforeAfter {
  status: "ready" | "not_enough";
  firstSeen: string | null;
  /** Days with visitor data on each side (min 7 each for "ready"). */
  beforeDays: number;
  afterDays: number;
  before: { visitors: number; orders: number; revenue: number };
  after: { visitors: number; orders: number; revenue: number };
}
export interface AnalyticsSummary {
  range: Range;
  from: string;
  to: string;
  hasData: boolean;
  pixel: PixelStatus;
  totals: AnalyticsTotals;
  /** The previous equal period, for ▲▼. */
  previous: AnalyticsTotals;
  series: DailyPoint[];
  markers: WidgetMarker[];
  widgets: WidgetStats[];
  currency: string;
  store: StoreTotals;
  previousStore: StoreTotals;
}

export interface WidgetInfo {
  id: string;
  code: string;
  name: string;
  type: string;
  sectionName: string;
  icon: string;
}

const RANGE_DAYS: Record<Range, number> = { "7d": 7, "30d": 30, "90d": 90 };
const DAY_MS = 864e5;
const FALLBACK_CURRENCY = "USD";

export function isRange(value: unknown): value is Range {
  return value === "7d" || value === "30d" || value === "90d";
}

/** The asked period (30 days by default), or the longest one the plan has. */
export function rangeFor(asked: unknown, maxDays: number): Range {
  const range = isRange(asked) ? asked : "30d";
  return RANGE_DAYS[range] <= maxDays ? range : maxDays >= 30 ? "30d" : "7d";
}

/** YYYY-MM-DD (UTC). */
export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function rangeDays(range: Range, today = utcToday()) {
  const n = RANGE_DAYS[range];
  const to = today;
  const from = new Date(to.getTime() - (n - 1) * DAY_MS);
  const prevTo = new Date(from.getTime() - DAY_MS);
  const prevFrom = new Date(prevTo.getTime() - (n - 1) * DAY_MS);
  const days: string[] = [];
  for (let i = 0; i < n; i++) days.push(dayKey(new Date(from.getTime() + i * DAY_MS)));
  return { n, from, to, prevFrom, prevTo, days };
}

function emptyTotals(currency: string): AnalyticsTotals {
  return { views: 0, interactions: 0, addToCarts: 0, orders: 0, revenue: 0, currency, ordersShare: null };
}

const round2 = (value: number) => Math.round(value * 100) / 100;

function sectionMeta(type: string) {
  const section = findSection(type);
  return { sectionName: section?.name ?? type, icon: section?.icon ?? "apps" };
}

interface StatRow {
  widgetCode: string;
  type: string;
  day: Date;
  variant: string;
  views: number;
  interactions: number;
  addToCarts: number;
  orders: number;
  revenue: number;
}
interface ShopRow {
  day: Date;
  visitors: number;
  seenVisitors: number;
  orders: number;
  revenue: number;
  seenOrders: number;
  seenRevenue: number;
}
interface WidgetRow {
  id: string;
  code: string;
  name: string;
  type: string;
  testMode: boolean;
  testSplit: number;
  testDevice: string;
  testStartedAt: Date | null;
}

/**
 * `device`: only shoppers on that device (counted since devices are tracked).
 * "Live since" always comes from the totals.
 */
export async function getAnalyticsSummary(shopId: string, range: Range, device: DeviceFilter = "all"): Promise<AnalyticsSummary> {
  const r = rangeDays(range);

  const [widgets, rows, shopRows, firstViews, testRows, pixel, money] = await Promise.all([
    prisma.$queryRaw<WidgetRow[]>`
      SELECT "id", "code", "name", "type", "testMode", "testSplit", "testDevice", "testStartedAt"
      FROM "Widget" WHERE "shopId" = ${shopId} ORDER BY "createdAt" ASC`,
    prisma.$queryRaw<StatRow[]>`
      SELECT "widgetCode", "type", "day", "variant", "views", "interactions", "addToCarts",
             "orders", "revenue"::float8 AS "revenue"
      FROM ${widgetStatTable(device)} s
      WHERE "shopId" = ${shopId} AND "variant" = 'all' AND "day" >= ${r.prevFrom}::date AND "day" <= ${r.to}::date`,
    prisma.$queryRaw<ShopRow[]>`
      SELECT "day", "visitors", "seenVisitors", "orders", "revenue"::float8 AS "revenue", "seenOrders",
             "seenRevenue"::float8 AS "seenRevenue"
      FROM ${shopStats(device)} s
      WHERE "shopId" = ${shopId} AND "day" >= ${r.prevFrom}::date AND "day" <= ${r.to}::date
      ORDER BY "day" ASC`,
    prisma.$queryRaw<{ widgetCode: string; type: string; day: Date }[]>`
      SELECT "widgetCode", MIN("type") AS "type", MIN("day") AS "day"
      FROM "WidgetDailyStat"
      WHERE "shopId" = ${shopId} AND "variant" = 'all' AND "views" > 0
      GROUP BY "widgetCode"`,
    // Test groups: everything since each widget's test started (not range-bound).
    prisma.$queryRaw<{ widgetCode: string; day: Date; variant: string; views: number; orders: number }[]>`
      SELECT s."widgetCode", s."day", s."variant", SUM(s."views")::int AS "views", SUM(s."orders")::int AS "orders"
      FROM ${widgetStatTable(device)} s
      JOIN "Widget" w ON w."shopId" = s."shopId" AND w."code" = s."widgetCode"
      WHERE s."shopId" = ${shopId} AND s."variant" IN ('show', 'holdout')
        AND w."testStartedAt" IS NOT NULL AND s."day" >= w."testStartedAt"::date
      GROUP BY s."widgetCode", s."day", s."variant"`,
    getPixelState(shopId),
    prisma.$queryRaw<{ currency: string }[]>`
      SELECT "currency" FROM "ShopDailyStat"
      WHERE "shopId" = ${shopId} AND "currency" IS NOT NULL ORDER BY "day" DESC LIMIT 1`,
  ]);

  const currency = money[0]?.currency ?? FALLBACK_CURRENCY;
  const inRange = (day: Date) => day.getTime() >= r.from.getTime();

  // Shop-level orders (all pixel-seen orders, and unique ones that saw a section).
  let shopOrders = 0;
  let prevShopOrders = 0;
  let seenOrders = 0;
  let seenRevenue = 0;
  let prevSeenOrders = 0;
  let prevSeenRevenue = 0;
  const store = emptyStore();
  const previousStore = emptyStore();
  const shopByDay = new Map<string, ShopRow>();
  for (const row of shopRows) {
    addStore(inRange(row.day) ? store : previousStore, row);
    if (inRange(row.day)) {
      shopOrders += row.orders;
      seenOrders += row.seenOrders;
      seenRevenue += row.seenRevenue;
      shopByDay.set(dayKey(row.day), row);
    } else {
      prevShopOrders += row.orders;
      prevSeenOrders += row.seenOrders;
      prevSeenRevenue += row.seenRevenue;
    }
  }

  const totals = emptyTotals(currency);
  const previous = emptyTotals(currency);
  const viewsByDay = new Map<string, number>();
  const perWidget = new Map<
    string,
    { totals: AnalyticsTotals; previous: AnalyticsTotals; byDay: Map<string, DailyPoint> }
  >();

  for (const row of rows) {
    const target = inRange(row.day) ? totals : previous;
    target.views += row.views;
    target.interactions += row.interactions;
    target.addToCarts += row.addToCarts;
    if (!inRange(row.day)) {
      let entry = perWidget.get(row.widgetCode);
      if (!entry) {
        entry = { totals: emptyTotals(currency), previous: emptyTotals(currency), byDay: new Map() };
        perWidget.set(row.widgetCode, entry);
      }
      entry.previous.views += row.views;
      entry.previous.interactions += row.interactions;
      entry.previous.addToCarts += row.addToCarts;
      entry.previous.orders += row.orders;
      entry.previous.revenue += row.revenue;
      continue;
    }
    const key = dayKey(row.day);
    viewsByDay.set(key, (viewsByDay.get(key) ?? 0) + row.views);
    let entry = perWidget.get(row.widgetCode);
    if (!entry) {
      entry = { totals: emptyTotals(currency), previous: emptyTotals(currency), byDay: new Map() };
      perWidget.set(row.widgetCode, entry);
    }
    entry.totals.views += row.views;
    entry.totals.interactions += row.interactions;
    entry.totals.addToCarts += row.addToCarts;
    entry.totals.orders += row.orders;
    entry.totals.revenue += row.revenue;
    entry.byDay.set(key, { day: key, views: row.views, orders: row.orders, revenue: row.revenue });
  }

  totals.orders = seenOrders;
  totals.revenue = round2(seenRevenue);
  totals.ordersShare = shopOrders > 0 ? Math.min(1, seenOrders / shopOrders) : null;
  previous.orders = prevSeenOrders;
  previous.revenue = round2(prevSeenRevenue);
  previous.ordersShare = prevShopOrders > 0 ? Math.min(1, prevSeenOrders / prevShopOrders) : null;

  const series: DailyPoint[] = r.days.map((day) => {
    const shopDay = shopByDay.get(day);
    return {
      day,
      views: viewsByDay.get(day) ?? 0,
      orders: shopDay?.seenOrders ?? 0,
      revenue: round2(shopDay?.seenRevenue ?? 0),
    };
  });

  const byCode = new Map(widgets.map((widget) => [widget.code, widget]));
  const firstSeenBy = new Map(firstViews.map((row) => [row.widgetCode, dayKey(row.day)]));
  const markers: WidgetMarker[] = firstViews
    .filter((row) => inRange(row.day) && row.day.getTime() <= r.to.getTime())
    .map((row) => ({
      day: dayKey(row.day),
      code: row.widgetCode,
      name: byCode.get(row.widgetCode)?.name ?? row.widgetCode,
      type: byCode.get(row.widgetCode)?.type ?? row.type,
    }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const groups = new Map<string, { show: { v: number; o: number }; holdout: { v: number; o: number } }>();
  const testDays = new Map<string, Map<string, TestDay>>();
  for (const row of testRows) {
    const group = groups.get(row.widgetCode) ?? { show: { v: 0, o: 0 }, holdout: { v: 0, o: 0 } };
    const bucket = row.variant === "holdout" ? group.holdout : group.show;
    bucket.v += row.views;
    bucket.o += row.orders;
    groups.set(row.widgetCode, group);
    if (!inRange(row.day) || row.day.getTime() > r.to.getTime()) continue;
    const key = dayKey(row.day);
    const days = testDays.get(row.widgetCode) ?? new Map<string, TestDay>();
    const point = days.get(key) ?? { day: key, showV: 0, showO: 0, holdV: 0, holdO: 0 };
    if (row.variant === "holdout") {
      point.holdV += row.views;
      point.holdO += row.orders;
    } else {
      point.showV += row.views;
      point.showO += row.orders;
    }
    days.set(key, point);
    testDays.set(row.widgetCode, days);
  }

  const widgetStats: WidgetStats[] = widgets.map((widget) => {
    const entry = perWidget.get(widget.code);
    const wTotals = entry?.totals ?? emptyTotals(currency);
    wTotals.revenue = round2(wTotals.revenue);
    wTotals.ordersShare = shopOrders > 0 ? Math.min(1, wTotals.orders / shopOrders) : null;
    const group = groups.get(widget.code) ?? { show: { v: 0, o: 0 }, holdout: { v: 0, o: 0 } };
    const verdict = testVerdict({
      on: widget.testMode,
      showVisitors: group.show.v,
      showOrders: group.show.o,
      holdVisitors: group.holdout.v,
      holdOrders: group.holdout.o,
    });
    const wPrev = entry?.previous ?? emptyTotals(currency);
    wPrev.revenue = round2(wPrev.revenue);
    return {
      id: widget.id,
      code: widget.code,
      name: widget.name,
      type: widget.type,
      ...sectionMeta(widget.type),
      totals: wTotals,
      previous: wPrev,
      firstSeen: firstSeenBy.get(widget.code) ?? null,
      series: r.days.map(
        (day) => entry?.byDay.get(day) ?? { day, views: 0, orders: 0, revenue: 0 },
      ),
      test: {
        ...verdict,
        showVisitors: group.show.v,
        holdVisitors: group.holdout.v,
        startedAt: widget.testStartedAt ? widget.testStartedAt.toISOString() : null,
        split: widget.testSplit || 50,
        device: testDeviceOf(widget.testDevice),
        daily: [...(testDays.get(widget.code)?.values() ?? [])].sort((a, b) => a.day.localeCompare(b.day)),
      },
    };
  });

  const hasData =
    rows.some((row) => inRange(row.day)) || shopRows.some((row) => inRange(row.day));

  return {
    range,
    from: dayKey(r.from),
    to: dayKey(r.to),
    hasData,
    pixel: pixel.status,
    totals,
    previous,
    series,
    markers,
    widgets: widgetStats,
    currency,
    store: roundStore(store),
    previousStore: roundStore(previousStore),
  };
}

function emptyStore(): StoreTotals {
  return { visitors: 0, seenVisitors: 0, orders: 0, seenOrders: 0, revenue: 0, seenRevenue: 0 };
}
function addStore(target: StoreTotals, row: ShopRow) {
  target.visitors += row.visitors;
  // The pixel can miss a "visit" (consent given mid-visit): never more seen than all.
  target.seenVisitors += Math.min(row.seenVisitors, row.visitors || row.seenVisitors);
  target.orders += row.orders;
  target.seenOrders += row.seenOrders;
  target.revenue += row.revenue;
  target.seenRevenue += row.seenRevenue;
}
function roundStore(store: StoreTotals): StoreTotals {
  return {
    ...store,
    seenVisitors: Math.min(store.seenVisitors, store.visitors || store.seenVisitors),
    revenue: round2(store.revenue),
    seenRevenue: round2(store.seenRevenue),
  };
}

const BEFORE_AFTER_WINDOW = 28;
const BEFORE_AFTER_MIN_DAYS = 7;

/**
 * Store-wide conversion and revenue per visitor in up to 28 days before a
 * section first got views vs the days since (up to 28). "ready" only with at
 * least 7 days of visitor data on each side. Not proof of cause: seasons and
 * promotions move these numbers too (the UI says so).
 */
export async function getBeforeAfter(shopId: string, code: string, device: DeviceFilter = "all"): Promise<BeforeAfter> {
  const first = await prisma.$queryRaw<{ day: Date | null }[]>`
    SELECT MIN("day") AS "day" FROM "WidgetDailyStat"
    WHERE "shopId" = ${shopId} AND "widgetCode" = ${code} AND "variant" = 'all' AND "views" > 0`;
  const firstDay = first[0]?.day ?? null;
  const none = { visitors: 0, orders: 0, revenue: 0 };
  if (!firstDay) {
    return { status: "not_enough", firstSeen: null, beforeDays: 0, afterDays: 0, before: { ...none }, after: { ...none } };
  }
  const from = new Date(firstDay.getTime() - BEFORE_AFTER_WINDOW * DAY_MS);
  const to = new Date(firstDay.getTime() + (BEFORE_AFTER_WINDOW - 1) * DAY_MS);
  const rows = await prisma.$queryRaw<{ day: Date; visitors: number; orders: number; revenue: number }[]>`
    SELECT "day", "visitors", "orders", "revenue"::float8 AS "revenue" FROM ${shopStats(device)} s
    WHERE "shopId" = ${shopId} AND "day" >= ${from}::date AND "day" <= ${to}::date AND "visitors" > 0`;
  const today = utcToday().getTime();
  const before = { ...none };
  const after = { ...none };
  let beforeDays = 0;
  let afterDays = 0;
  for (const row of rows) {
    // Today is still running: leave it out so a half day doesn't skew "after".
    if (row.day.getTime() >= today) continue;
    const side = row.day.getTime() < firstDay.getTime() ? before : after;
    side.visitors += row.visitors;
    side.orders += row.orders;
    side.revenue += row.revenue;
    if (side === before) beforeDays += 1;
    else afterDays += 1;
  }
  before.revenue = round2(before.revenue);
  after.revenue = round2(after.revenue);
  return {
    status: beforeDays >= BEFORE_AFTER_MIN_DAYS && afterDays >= BEFORE_AFTER_MIN_DAYS ? "ready" : "not_enough",
    firstSeen: dayKey(firstDay),
    beforeDays,
    afterDays,
    before,
    after,
  };
}

/** Example before/after for the "Example data" mode (deterministic per code). */
export function sampleBeforeAfter(code: string, firstSeen?: string | null): BeforeAfter {
  const rand = prng(hash(code));
  const visitors = 9000 + Math.floor(rand() * 6000);
  const conv = 0.021 + rand() * 0.006;
  const boost = 1.04 + rand() * 0.12;
  const aov = 60 + rand() * 12;
  const beforeOrders = Math.round(visitors * conv);
  const afterVisitors = Math.round(visitors * (0.95 + rand() * 0.1));
  const afterOrders = Math.round(afterVisitors * conv * boost);
  return {
    status: "ready",
    firstSeen: firstSeen ?? dayKey(new Date(utcToday().getTime() - 28 * DAY_MS)),
    beforeDays: 28,
    afterDays: 28,
    before: { visitors, orders: beforeOrders, revenue: round2(beforeOrders * aov) },
    after: { visitors: afterVisitors, orders: afterOrders, revenue: round2(afterOrders * aov * (0.98 + rand() * 0.06)) },
  };
}

/**
 * Turns the on-store A/B holdout test on or off. `split` is the % of visitors
 * who see the section (clamped 10..90, default: the widget's current split).
 * `device`: which shoppers are in the test (others always see the section, uncounted); set when a test starts.
 * Turning a test on (from off) restarts it: results count from now.
 *
 * Superset of the contract: pass `admin` to republish the storefront metafield
 * right away (the sections need `t` to bucket visitors); otherwise call
 * `publishWidgets(admin, shopId)` yourself after this.
 */
export async function setWidgetTest(
  shopId: string,
  widgetId: string,
  on: boolean,
  split?: number,
  device?: TestDevice,
  admin?: AdminApiContext,
): Promise<void> {
  const rows = await prisma.$queryRaw<{ testMode: boolean; testSplit: number }[]>`
    SELECT "testMode", "testSplit" FROM "Widget" WHERE "id" = ${widgetId} AND "shopId" = ${shopId}`;
  const current = rows[0];
  if (!current) throw new Response("Section not found", { status: 404 });
  const nextSplit = Math.round(
    Math.min(90, Math.max(10, Number.isFinite(split) ? Number(split) : current.testSplit || 50)),
  );
  if (on && !current.testMode) {
    // Stats are per day: today's group counts of an earlier test must not leak into the new one.
    for (const table of [widgetStatTable("all"), Prisma.sql`"WidgetDeviceStat"`])
      await prisma.$executeRaw`
      DELETE FROM ${table} s USING "Widget" w
      WHERE w."id" = ${widgetId} AND w."shopId" = ${shopId} AND s."shopId" = w."shopId" AND s."widgetCode" = w."code"
        AND s."variant" IN ('show', 'holdout') AND s."day" = (NOW() AT TIME ZONE 'UTC')::date`;
    await prisma.$executeRaw`
      UPDATE "Widget" SET "testMode" = TRUE, "testSplit" = ${nextSplit}, "testDevice" = ${device ?? "all"}, "testStartedAt" = NOW(), "updatedAt" = NOW()
      WHERE "id" = ${widgetId} AND "shopId" = ${shopId}`;
  } else {
    if (!on && current.testMode) await recordSectionTests(shopId, widgetId);
    // Off keeps testStartedAt so the last results stay visible.
    await prisma.$executeRaw`
      UPDATE "Widget" SET "testMode" = ${on}, "testSplit" = ${nextSplit}, "updatedAt" = NOW()
      WHERE "id" = ${widgetId} AND "shopId" = ${shopId}`;
  }
  if (admin) await publishWidgets(admin, shopId);
}

/* ------------------------------------------------------------------ */
/* Example data                                                        */
/* ------------------------------------------------------------------ */

/** Small seeded PRNG (mulberry32): same input, same example numbers. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Spreads an example test's totals over its days (the last `days` days, within
 * the range): visitors follow a gentle weekly rhythm, orders are dealt out at
 * random by each group's own rate. Days in the range add up to the totals
 * (or to the share of them inside a short range).
 */
function sampleTestDays(
  rangeList: string[],
  sample: { showV: number; showO: number; holdV: number; holdO: number; days: number },
  seed: number,
): TestDay[] {
  const rand = prng(seed);
  const n = Math.max(1, sample.days);
  const weights = Array.from({ length: n }, (_, i) => (0.8 + rand() * 0.4) * (i % 7 >= 5 ? 1.15 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const deal = (sum: number) => {
    const out = weights.map((w) => Math.floor((w / total) * sum));
    for (let left = sum - out.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) out[Math.floor(rand() * n)]++;
    return out;
  };
  const showV = deal(sample.showV);
  const holdV = deal(sample.holdV);
  const pickOrders = (visitors: number[], orders: number) => {
    const out = visitors.map(() => 0);
    const all = visitors.reduce((a, b) => a + b, 0) || 1;
    for (let k = 0; k < orders; k++) {
      let at = rand() * all;
      let i = 0;
      while (i < n - 1 && at >= visitors[i]) at -= visitors[i++];
      out[i]++;
    }
    return out;
  };
  const showO = pickOrders(showV, sample.showO);
  const holdO = pickOrders(holdV, sample.holdO);
  const days = rangeList.slice(-n);
  const skip = n - days.length;
  return days.map((day, d) => ({
    day,
    showV: showV[d + skip],
    showO: showO[d + skip],
    holdV: holdV[d + skip],
    holdO: holdO[d + skip],
  }));
}

/** Example shares per device: phones look more, computers buy more often. */
const SAMPLE_SHARE = {
  mobile: { views: 0.68, orders: 0.55 },
  tablet: { views: 0.07, orders: 0.06 },
  desktop: { views: 0.25, orders: 0.39 },
};

/** One device's part of a list of daily example numbers; rounded on the running total, so the days add up. */
function samplePart<T extends { views: number; interactions: number; addToCarts: number; orders: number; revenue: number }>(days: T[], device: DeviceFilter): T[] {
  if (device === "all") return days;
  const share = SAMPLE_SHARE[device];
  const run = { views: 0, interactions: 0, addToCarts: 0, orders: 0, revenue: 0 };
  return days.map((day) => {
    const out = { ...day };
    for (const key of Object.keys(run) as (keyof typeof run)[]) {
      const part = key === "views" || key === "interactions" ? share.views : share.orders;
      const round = key === "revenue" ? round2 : Math.round;
      const before = round(run[key] * part);
      run[key] += day[key];
      out[key] = round(round(run[key] * part) - before);
    }
    return out;
  });
}

/** Example "By device" numbers of the first widget, matching `sampleAnalyticsSummary` with that device. */
export function sampleDeviceReport(range: Range, widgets: WidgetInfo[]): DeviceReport {
  return {
    since: null,
    rows: DEVICES.map(({ id }) => {
      const t = sampleAnalyticsSummary(range, widgets, id).widgets[0].totals;
      return { device: id, saw: t.views, used: t.interactions, orders: t.orders, revenue: t.revenue };
    }),
  };
}

const SAMPLE_FALLBACK: WidgetInfo[] = [
  { id: "sample-1", code: "DLV-4K2P", name: "Delivery promise", type: "delivery-promise", sectionName: "Delivery Promise", icon: "truck" },
  { id: "sample-2", code: "TRB-7M3Q", name: "Trust badges", type: "trust-badges", sectionName: "Trust Badges", icon: "shield" },
  { id: "sample-3", code: "REV-9H5T", name: "Review highlights", type: "review-highlights", sectionName: "Review Highlights", icon: "star" },
  { id: "sample-4", code: "FSB-2W8N", name: "Free-shipping bar", type: "free-shipping-bar", sectionName: "Free-Shipping Bar", icon: "delivery" },
];

/**
 * Deterministic, realistic example numbers for the "Example data" mode (the
 * UI must label them so). Uses up to 6 of the given widgets (or 4 stand-ins),
 * a gentle upward trend, one winning test and one that's too early to tell.
 * The day axis is relative to today; numbers depend only on range + codes.
 */
export function sampleAnalyticsSummary(range: Range, widgets: WidgetInfo[], device: DeviceFilter = "all"): AnalyticsSummary {
  const r = rangeDays(range);
  const list = (widgets.length ? widgets : SAMPLE_FALLBACK).slice(0, 6);
  const currency = FALLBACK_CURRENCY;
  const aov = 64;
  const totalDays = r.n * 2; // previous period + this period

  // Daily per widget over both periods; index 0 = first day of previous period.
  const perWidget = list.map((widget, w) => {
    const rand = prng(hash(widget.code) ^ r.n);
    const base = 140 + Math.floor(rand() * 260); // daily viewers
    const interactRate = 0.04 + rand() * 0.1;
    const atcRate = 0.03 + rand() * 0.04;
    const convRate = 0.018 + rand() * 0.014;
    // The newest widgets start partway through the period (markers).
    const startAt = w >= 3 ? Math.floor(totalDays * (0.55 + 0.1 * (w - 3))) : 0;
    const days: { views: number; interactions: number; addToCarts: number; orders: number; revenue: number }[] = [];
    for (let i = 0; i < totalDays; i++) {
      if (i < startAt) {
        days.push({ views: 0, interactions: 0, addToCarts: 0, orders: 0, revenue: 0 });
        continue;
      }
      const date = new Date(r.prevFrom.getTime() + i * DAY_MS);
      const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 1.18 : 1;
      const trend = 1 + 0.35 * (i / totalDays); // gentle growth
      const noise = 0.85 + rand() * 0.3;
      const views = Math.round(base * trend * weekend * noise);
      const orders = Math.round(views * convRate * (0.8 + rand() * 0.4));
      days.push({
        views,
        interactions: Math.round(views * interactRate),
        addToCarts: Math.round(views * atcRate),
        orders,
        revenue: round2(orders * aov * (0.85 + rand() * 0.3)),
      });
    }
    return { widget, days: [...samplePart(days.slice(0, r.n), device), ...samplePart(days.slice(r.n), device)], startAt };
  });

  const overlap = 0.62; // shoppers often see more than one section
  const pick = (from: number, to: number) => {
    const t = emptyTotals(currency);
    let allOrders = 0;
    for (const { days } of perWidget) {
      for (let i = from; i < to; i++) {
        t.views += days[i].views;
        t.interactions += days[i].interactions;
        t.addToCarts += days[i].addToCarts;
        allOrders += days[i].orders;
        t.revenue += days[i].revenue;
      }
    }
    t.orders = Math.round(allOrders * overlap);
    t.revenue = round2(t.revenue * overlap);
    t.ordersShare = t.orders ? Math.min(0.9, round2(0.34 + 0.06 * (to / totalDays))) : null;
    return t;
  };

  const previous = pick(0, r.n);
  const totals = pick(r.n, totalDays);

  const series: DailyPoint[] = r.days.map((day, d) => {
    const i = r.n + d;
    let views = 0;
    let orders = 0;
    let revenue = 0;
    for (const { days } of perWidget) {
      views += days[i].views;
      orders += days[i].orders;
      revenue += days[i].revenue;
    }
    return { day, views, orders: Math.round(orders * overlap), revenue: round2(revenue * overlap) };
  });

  const markers: WidgetMarker[] = perWidget
    .filter(({ startAt }) => startAt >= r.n)
    .map(({ widget, startAt }) => ({
      day: r.days[startAt - r.n],
      code: widget.code,
      name: widget.name,
      type: widget.type,
    }));

  const shopOrders = totals.orders && totals.ordersShare ? totals.orders / totals.ordersShare : 0;

  const widgetStats: WidgetStats[] = perWidget.map(({ widget, days, startAt }, w) => {
    const t = emptyTotals(currency);
    const prev = emptyTotals(currency);
    for (let d = 0; d < r.n; d++) {
      const day = days[d];
      prev.views += day.views;
      prev.interactions += day.interactions;
      prev.addToCarts += day.addToCarts;
      prev.orders += day.orders;
      prev.revenue += day.revenue;
    }
    prev.revenue = round2(prev.revenue);
    const s: DailyPoint[] = [];
    for (let d = 0; d < r.n; d++) {
      const day = days[r.n + d];
      t.views += day.views;
      t.interactions += day.interactions;
      t.addToCarts += day.addToCarts;
      t.orders += day.orders;
      t.revenue += day.revenue;
      s.push({ day: r.days[d], views: day.views, orders: day.orders, revenue: day.revenue });
    }
    t.revenue = round2(t.revenue);
    t.ordersShare = shopOrders ? Math.min(1, round2(t.orders / shopOrders)) : null;

    let test: TestResult = {
      status: "off",
      showVisitors: 0,
      holdVisitors: 0,
      showConversion: 0,
      holdConversion: 0,
      lift: null,
      confidence: null,
      startedAt: null,
      split: 50,
      device: "all",
      daily: [],
    };
    // Example tests, one of each kind: a clear winner, too early, no difference, not helping.
    const SAMPLE_TESTS: { showV: number; showO: number; holdV: number; holdO: number; days: number; split: number }[] = [
      { showV: 2140, showO: 66, holdV: 2085, holdO: 44, days: 21, split: 50 },
      { showV: 61, showO: 2, holdV: 58, holdO: 1, days: 3, split: 50 },
      { showV: 1820, showO: 41, holdV: 1795, holdO: 40, days: 18, split: 50 },
      { showV: 2310, showO: 37, holdV: 990, holdO: 26, days: 25, split: 70 },
    ];
    const sample = SAMPLE_TESTS[w];
    if (sample) {
      const verdict = testVerdict({ on: true, showVisitors: sample.showV, showOrders: sample.showO, holdVisitors: sample.holdV, holdOrders: sample.holdO });
      test = {
        ...verdict,
        showVisitors: sample.showV,
        holdVisitors: sample.holdV,
        // Day 1 of the test is the first of its `days` days.
        startedAt: new Date(r.to.getTime() - (sample.days - 1) * DAY_MS).toISOString(),
        split: sample.split,
        device: "all",
        daily: sampleTestDays(r.days, sample, hash(widget.code)),
      };
    }
    const firstSeen = dayKey(
      startAt >= r.n ? new Date(r.from.getTime() + (startAt - r.n) * DAY_MS) : new Date(r.prevFrom.getTime() + startAt * DAY_MS),
    );
    return { ...widget, totals: t, previous: prev, firstSeen, series: s, test };
  });

  // Whole store: visitors who saw a section buy more often (as real stores show).
  const storeFor = (t: AnalyticsTotals, seed: number): StoreTotals => {
    const rand = prng(seed);
    const seenVisitors = Math.round(t.views * 0.55);
    const visitors = Math.round(seenVisitors / (0.26 + rand() * 0.06));
    const orders = t.ordersShare ? Math.round(t.orders / t.ordersShare) : t.orders;
    const unseenAov = (t.orders ? t.revenue / t.orders : 60) * (0.9 + rand() * 0.04);
    return {
      visitors,
      seenVisitors,
      orders,
      seenOrders: t.orders,
      revenue: round2(t.revenue + (orders - t.orders) * unseenAov),
      seenRevenue: t.revenue,
    };
  };

  return {
    range,
    from: dayKey(r.from),
    to: dayKey(r.to),
    hasData: true,
    pixel: "active",
    totals,
    previous,
    series,
    markers,
    widgets: widgetStats,
    currency,
    store: storeFor(totals, r.n * 7 + 1),
    previousStore: storeFor(previous, r.n * 7 + 2),
  };
}
