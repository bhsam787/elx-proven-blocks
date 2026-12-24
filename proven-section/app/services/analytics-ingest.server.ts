import { Prisma } from "@prisma/client";
import prisma from "../db.server";
import { isDevice, type Device } from "../utils/device";

/**
 * Turns pixel batches (POST /api/events) into daily counters. Stores no
 * personal data: widget codes, day, counts, order ids (for dedupe only, kept
 * 60 days) and order totals. Raw SQL so it works with any generated Prisma
 * client and every counter update is an atomic upsert.
 */

export const MAX_BODY_BYTES = 16 * 1024;
const MAX_EVENTS = 50;
const MAX_CODES = 30;
const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const CODE = /^[A-Z0-9]{2,6}-[A-Z0-9]{3,8}$/;
const ACTIONS = new Set(["view", "interact", "add_to_cart", "holdout_view"]);
/** ELX Bundles (pixel event "elx_bundle"): counted into BundleDailyStat. */
const BUNDLE_ACTIONS: Record<string, "views" | "selects" | "adds"> = {
  bundle_view: "views",
  bundle_select: "selects",
  bundle_add: "adds",
};
const BUNDLE_CODE = /^BND-[A-Z0-9]{3,8}$/;
const MAX_BUNDLES = 20;
function cleanVariant(value: unknown) {
  const v = String(value ?? "main").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return v || "main";
}
/** Store-level, no widget code: one per visitor per day (deduped by the pixel). */
const STORE_ACTIONS = new Set(["visit", "seen_visit"]);
const DAY_MS = 864e5;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);

export interface IngestResult {
  ok: boolean;
  status: number;
  accepted: number;
  order: "counted" | "duplicate" | "none";
}

/* ---------------- shop + widget cache ---------------- */

interface WidgetMeta {
  type: string;
  testMode: boolean;
  /** The test runs on one kind of device only. */
  oneDevice: boolean;
}
interface ShopEntry {
  id: string | null; // null: unknown or uninstalled shop
  at: number;
  widgets: Map<string, WidgetMeta>;
  /** Bundle code -> Bundle id. */
  bundles: Map<string, string>;
}
const SHOP_TTL = 60_000;
const shops = new Map<string, ShopEntry>();

async function loadShop(domain: string): Promise<ShopEntry> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Shop" WHERE "shop" = ${domain} AND "uninstalledAt" IS NULL`;
  const id = rows[0]?.id ?? null;
  const widgets = new Map<string, WidgetMeta>();
  if (id) {
    const list = await prisma.$queryRaw<{ code: string; type: string; testMode: boolean; testDevice: string }[]>`
      SELECT "code", "type", "testMode", "testDevice" FROM "Widget" WHERE "shopId" = ${id}`;
    for (const w of list) widgets.set(w.code, { type: w.type, testMode: w.testMode, oneDevice: w.testDevice !== "all" });
  }
  const bundles = new Map<string, string>();
  if (id) {
    try {
      const rows = await prisma.$queryRaw<{ id: string; code: string }[]>`
        SELECT "id", "code" FROM "Bundle" WHERE "shopId" = ${id}`;
      for (const b of rows) bundles.set(b.code, b.id);
    } catch {
      // Bundle table not migrated yet on this database.
    }
  }
  const entry = { id, at: Date.now(), widgets, bundles };
  shops.set(domain, entry);
  if (shops.size > 5000) shops.delete(shops.keys().next().value as string);
  return entry;
}

async function shopFor(domain: string, codes: string[]): Promise<ShopEntry> {
  const cached = shops.get(domain);
  const age = cached ? Date.now() - cached.at : Infinity;
  if (cached && age < SHOP_TTL) {
    // A widget made a moment ago: refresh (at most every 10 s).
    const unknown = cached.id && codes.some((code) => !cached.widgets.has(code) && !cached.bundles.has(code));
    if (!unknown || age < 10_000) return cached;
  }
  return loadShop(domain);
}

/** Drops the cached shop row (called on uninstall and `shop/redact`). */
export function forgetShop(domain?: string) {
  if (domain) shops.delete(domain);
  else shops.clear();
}

/* ---------------- rate limits (per process, fixed 1-minute window) ---------------- */

const SHOP_LIMIT = 1200; // requests per shop per minute
const IP_LIMIT = 120; // requests per visitor IP per minute
const windows = new Map<string, { start: number; count: number }>();

export function rateLimited(key: string, limit: number): boolean {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= 60_000) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 20_000) {
      for (const [k, v] of windows) if (now - v.start >= 60_000) windows.delete(k);
    }
    return false;
  }
  w.count += 1;
  return w.count > limit;
}
export const LIMITS = { SHOP_LIMIT, IP_LIMIT };

/* ---------------- parsing ---------------- */

function cleanCode(value: unknown): string | null {
  const code = String(value ?? "").trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The client's day if it's today or yesterday (UTC), else today. */
function pickDay(value: unknown, today: Date): Date {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const yesterday = dayKey(new Date(today.getTime() - DAY_MS));
    if (value === dayKey(today) || value === yesterday) return new Date(`${value}T00:00:00Z`);
  }
  return today;
}

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

interface BundleCounter {
  bundleId: string;
  day: Date;
  variant: string;
  views: number;
  selects: number;
  adds: number;
  orders: number;
  /** Minor units, shop currency (0 when the order was in another currency). */
  revenue: number;
  units: number;
}

interface Counter {
  code: string;
  type: string;
  day: Date;
  variant: "all" | "show" | "holdout";
  views: number;
  interactions: number;
  addToCarts: number;
  orders: number;
  revenue: number;
  /** Sum of the squared order values. */
  revenueSq: number;
}

/* ---------------- pruning ---------------- */

let lastPrune = 0;
async function pruneOrders() {
  if (Date.now() - lastPrune < 60 * 60 * 1000) return;
  lastPrune = Date.now();
  await prisma.$executeRaw`
    DELETE FROM "AttributedOrder" WHERE "day" < (CURRENT_DATE - INTERVAL '60 days')`;
}

/* ---------------- main ---------------- */

export async function ingestEvents(body: unknown): Promise<IngestResult> {
  const none: IngestResult = { ok: false, status: 400, accepted: 0, order: "none" };
  if (!body || typeof body !== "object") return none;
  const input = body as { shop?: unknown; device?: unknown; events?: unknown; order?: unknown };
  const domain = String(input.shop ?? "").toLowerCase();
  if (!SHOP_DOMAIN.test(domain)) return none;
  if (rateLimited(`shop:${domain}`, SHOP_LIMIT)) return { ...none, status: 429 };

  // One batch = one shopper. Older pixels send no device: then only the totals count.
  const device = isDevice(input.device) ? input.device : null;
  const rawEvents = Array.isArray(input.events) ? input.events.slice(0, MAX_EVENTS) : [];
  const rawOrder =
    input.order && typeof input.order === "object"
      ? (input.order as Record<string, unknown>)
      : null;

  const seen = new Set<string>();
  const held = new Set<string>();
  // Codes the shopper saw as part of the test's "show" group; null = sent by an older pixel.
  const shown = Array.isArray(rawOrder?.codesShown) ? new Set(rawOrder.codesShown.slice(0, 30).map(cleanCode)) : null;
  if (rawOrder) {
    for (const c of (Array.isArray(rawOrder.codesSeen) ? rawOrder.codesSeen : []).slice(0, MAX_CODES)) {
      const code = cleanCode(c);
      if (code) seen.add(code);
    }
    for (const c of (Array.isArray(rawOrder.codesHeld) ? rawOrder.codesHeld : []).slice(0, MAX_CODES)) {
      const code = cleanCode(c);
      if (code) held.add(code);
    }
  }
  const eventCodes = rawEvents
    .map((e) => cleanCode((e as { code?: unknown })?.code))
    .filter((c): c is string => Boolean(c));

  const orderBundleCodes = (rawOrder && Array.isArray(rawOrder.bundles) ? rawOrder.bundles.slice(0, MAX_BUNDLES) : [])
    .map((b) => cleanCode((b as { code?: unknown })?.code))
    .filter((c): c is string => Boolean(c));
  const shop = await shopFor(domain, [...eventCodes, ...seen, ...held, ...orderBundleCodes]);
  if (!shop.id) return { ...none, status: 404 };
  const shopId = shop.id;

  const today = utcToday();
  const counters = new Map<string, Counter>();
  const bump = (
    code: string,
    meta: WidgetMeta,
    day: Date,
    variant: Counter["variant"],
    field: "views" | "interactions" | "addToCarts" | "orders",
    revenue = 0,
  ) => {
    const key = `${code}|${dayKey(day)}|${variant}`;
    let c = counters.get(key);
    if (!c) {
      c = { code, type: meta.type, day, variant, views: 0, interactions: 0, addToCarts: 0, orders: 0, revenue: 0, revenueSq: 0 };
      counters.set(key, c);
    }
    c[field] += 1;
    c.revenue += revenue;
    c.revenueSq += revenue * revenue;
  };

  const bundleCounters = new Map<string, BundleCounter>();
  const bumpBundle = (
    bundleId: string,
    day: Date,
    variant: string,
    field: "views" | "selects" | "adds" | "orders",
    revenue: number,
    units: number,
  ) => {
    const key = `${bundleId}|${dayKey(day)}|${variant}`;
    let c = bundleCounters.get(key);
    if (!c) {
      c = { bundleId, day, variant, views: 0, selects: 0, adds: 0, orders: 0, revenue: 0, units: 0 };
      bundleCounters.set(key, c);
    }
    c[field] += 1;
    c.revenue += revenue;
    c.units += units;
  };

  let accepted = 0;
  // Store visitors per day: { day: { visitors, seenVisitors } }.
  const visits = new Map<string, { day: Date; visitors: number; seenVisitors: number }>();
  for (const raw of rawEvents) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    const action = String(e.action ?? "");
    if (STORE_ACTIONS.has(action)) {
      const day = pickDay(e.day, today);
      const key = dayKey(day);
      const v = visits.get(key) ?? { day, visitors: 0, seenVisitors: 0 };
      if (action === "visit") v.visitors += 1;
      else v.seenVisitors += 1;
      visits.set(key, v);
      accepted += 1;
      continue;
    }
    const bundleField = BUNDLE_ACTIONS[action];
    if (bundleField) {
      const code = cleanCode(e.code);
      const bundleId = code ? shop.bundles.get(code) : undefined;
      if (!bundleId) continue;
      bumpBundle(bundleId, pickDay(e.day, today), cleanVariant(e.variant), bundleField, 0, 0);
      accepted += 1;
      continue;
    }
    const code = cleanCode(e.code);
    if (!code || !ACTIONS.has(action)) continue;
    const meta = shop.widgets.get(code);
    if (!meta) continue;
    const day = pickDay(e.day, today);
    const inTest = meta.testMode;
    const variant = e.variant === "show" || e.variant === "holdout" ? e.variant : null;

    if (action === "holdout_view") {
      if (inTest) bump(code, meta, day, "holdout", "views");
      else continue;
    } else {
      const field = action === "view" ? "views" : action === "interact" ? "interactions" : "addToCarts";
      bump(code, meta, day, "all", field);
      if (inTest && variant === "show") bump(code, meta, day, "show", field);
    }
    accepted += 1;
  }

  // Order: counted once per order id, credited to every section the shopper saw.
  let orderResult: IngestResult["order"] = "none";
  let shopRow: { orders: number; revenue: number; seenOrders: number; seenRevenue: number; currency: string | null } | null =
    null;
  if (rawOrder) {
    const orderId = String(rawOrder.id ?? "").slice(0, 120);
    const total = Number(rawOrder.total);
    const currency = typeof rawOrder.currency === "string" ? rawOrder.currency.slice(0, 3).toUpperCase() : null;
    const shopCurrency =
      typeof rawOrder.shopCurrency === "string" ? rawOrder.shopCurrency.slice(0, 3).toUpperCase() : null;
    if (orderId && Number.isFinite(total) && total >= 0 && total < 1e7) {
      const inserted = await prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO "AttributedOrder" ("id", "shopId", "orderId", "day")
        VALUES (gen_random_uuid()::text, ${shopId}, ${orderId}, ${today}::date)
        ON CONFLICT ("shopId", "orderId") DO NOTHING
        RETURNING "id"`;
      if (!inserted.length) {
        orderResult = "duplicate";
      } else {
        orderResult = "counted";
        // Presentment currency != shop currency: count the order, not the
        // amount (we have no exchange rate; mixing currencies would lie).
        const revenue = shopCurrency && currency && shopCurrency !== currency ? 0 : Math.round(total * 100) / 100;
        const seenCodes = [...seen].filter((code) => shop.widgets.has(code));
        for (const code of seenCodes) {
          const meta = shop.widgets.get(code)!;
          bump(code, meta, today, "all", "orders", revenue);
          // Shoppers on a device outside the test saw it too, but aren't in a group.
          if (meta.testMode && !held.has(code) && (shown ? shown.has(code) : !meta.oneDevice)) bump(code, meta, today, "show", "orders", revenue);
        }
        for (const code of held) {
          const meta = shop.widgets.get(code);
          if (!meta?.testMode || seen.has(code)) continue; // saw it anyway: not a clean holdout
          bump(code, meta, today, "holdout", "orders", revenue);
        }
        // ELX Bundles bought in this order (line properties, or the pixel's estimate).
        const sameCurrency = !(shopCurrency && currency && shopCurrency !== currency);
        const rawBundles = Array.isArray(rawOrder.bundles) ? rawOrder.bundles.slice(0, MAX_BUNDLES) : [];
        const credited = new Set<string>();
        for (const raw of rawBundles) {
          if (!raw || typeof raw !== "object") continue;
          const b = raw as Record<string, unknown>;
          const code = cleanCode(b.code);
          const bundleId = code && BUNDLE_CODE.test(code) ? shop.bundles.get(code) : undefined;
          if (!bundleId) continue;
          const variant = cleanVariant(b.variant);
          if (credited.has(`${bundleId}|${variant}`)) continue;
          credited.add(`${bundleId}|${variant}`);
          const bundleRevenue = sameCurrency ? Math.max(0, Math.min(1e9, Math.round(Number(b.revenue) || 0))) : 0;
          const units = Math.max(0, Math.min(1000, Math.round(Number(b.units) || 0)));
          bumpBundle(bundleId, today, variant, "orders", bundleRevenue, units);
        }
        shopRow = {
          orders: 1,
          revenue,
          seenOrders: seenCodes.length ? 1 : 0,
          seenRevenue: seenCodes.length ? revenue : 0,
          currency: shopCurrency ?? currency,
        };
      }
    }
  }

  try {
    await writeCounters(shopId, today, counters, shopRow);
    await writeVisits(shopId, [...visits.values()]);
    await writeBundleCounters([...bundleCounters.values()]);
    // After the totals, and never failing the request: a retry would count the totals twice.
    if (device)
      await writeDevice(device, shopId, today, [...counters.values()], [...visits.values()], shopRow, [...bundleCounters.values()]).catch((error) =>
        console.error(`Device counters failed for ${domain}`, error),
      );
  } catch (error) {
    // Let a retry of the same order count it: undo the dedupe mark.
    if (orderResult === "counted" && rawOrder) {
      await prisma.$executeRaw`
        DELETE FROM "AttributedOrder" WHERE "shopId" = ${shopId} AND "orderId" = ${String(rawOrder.id ?? "").slice(0, 120)}`.catch(
        () => {},
      );
    }
    throw error;
  }

  pruneOrders().catch(() => {});
  return { ok: true, status: 202, accepted, order: orderResult };
}

interface OrderRow {
  orders: number;
  revenue: number;
  seenOrders: number;
  seenRevenue: number;
}

/** The same counts again, split by the shopper's device. */
async function writeDevice(
  device: Device,
  shopId: string,
  today: Date,
  counters: Counter[],
  visits: { day: Date; visitors: number; seenVisitors: number }[],
  order: OrderRow | null,
  bundles: BundleCounter[],
) {
  if (counters.length) {
    const values = counters.map(
      (c) => Prisma.sql`(gen_random_uuid()::text, ${shopId}, ${c.code}, ${c.type}, ${c.day}::date, ${c.variant}, ${device},
        ${c.views}, ${c.interactions}, ${c.addToCarts}, ${c.orders}, ${c.revenue.toFixed(2)}::numeric)`,
    );
    await prisma.$executeRaw`
      INSERT INTO "WidgetDeviceStat"
        ("id", "shopId", "widgetCode", "type", "day", "variant", "device", "views", "interactions", "addToCarts", "orders", "revenue")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("shopId", "widgetCode", "day", "variant", "device") DO UPDATE SET
        "views" = "WidgetDeviceStat"."views" + EXCLUDED."views",
        "interactions" = "WidgetDeviceStat"."interactions" + EXCLUDED."interactions",
        "addToCarts" = "WidgetDeviceStat"."addToCarts" + EXCLUDED."addToCarts",
        "orders" = "WidgetDeviceStat"."orders" + EXCLUDED."orders",
        "revenue" = "WidgetDeviceStat"."revenue" + EXCLUDED."revenue"`;
  }
  const none: OrderRow = { orders: 0, revenue: 0, seenOrders: 0, seenRevenue: 0 };
  const store = [
    ...visits.map((v) => ({ ...none, ...v })),
    ...(order ? [{ ...none, ...order, day: today, visitors: 0, seenVisitors: 0 }] : []),
  ];
  for (const row of store) {
    await prisma.$executeRaw`
      INSERT INTO "ShopDeviceStat"
        ("id", "shopId", "day", "device", "visitors", "seenVisitors", "orders", "revenue", "seenOrders", "seenRevenue")
      VALUES (gen_random_uuid()::text, ${shopId}, ${row.day}::date, ${device}, ${row.visitors}, ${row.seenVisitors},
        ${row.orders}, ${row.revenue.toFixed(2)}::numeric, ${row.seenOrders}, ${row.seenRevenue.toFixed(2)}::numeric)
      ON CONFLICT ("shopId", "day", "device") DO UPDATE SET
        "visitors" = "ShopDeviceStat"."visitors" + EXCLUDED."visitors",
        "seenVisitors" = "ShopDeviceStat"."seenVisitors" + EXCLUDED."seenVisitors",
        "orders" = "ShopDeviceStat"."orders" + EXCLUDED."orders",
        "revenue" = "ShopDeviceStat"."revenue" + EXCLUDED."revenue",
        "seenOrders" = "ShopDeviceStat"."seenOrders" + EXCLUDED."seenOrders",
        "seenRevenue" = "ShopDeviceStat"."seenRevenue" + EXCLUDED."seenRevenue"`;
  }
  if (bundles.length) {
    const values = bundles.map(
      (c) => Prisma.sql`(gen_random_uuid()::text, ${c.bundleId}, ${c.day}::date, ${c.variant}, ${device},
        ${c.views}, ${c.selects}, ${c.adds}, ${c.orders}, ${c.revenue}, ${c.units})`,
    );
    await prisma.$executeRaw`
      INSERT INTO "BundleDeviceStat"
        ("id", "bundleId", "day", "variant", "device", "views", "selects", "adds", "orders", "revenue", "units")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("bundleId", "day", "variant", "device") DO UPDATE SET
        "views" = "BundleDeviceStat"."views" + EXCLUDED."views",
        "selects" = "BundleDeviceStat"."selects" + EXCLUDED."selects",
        "adds" = "BundleDeviceStat"."adds" + EXCLUDED."adds",
        "orders" = "BundleDeviceStat"."orders" + EXCLUDED."orders",
        "revenue" = "BundleDeviceStat"."revenue" + EXCLUDED."revenue",
        "units" = "BundleDeviceStat"."units" + EXCLUDED."units"`;
  }
}

async function writeBundleCounters(rows: BundleCounter[]) {
  if (!rows.length) return;
  const values = rows.map(
    (c) => Prisma.sql`(gen_random_uuid()::text, ${c.bundleId}, ${c.day}::date, ${c.variant},
      ${c.views}, ${c.selects}, ${c.adds}, ${c.orders}, ${c.revenue}, ${c.units})`,
  );
  await prisma.$executeRaw`
    INSERT INTO "BundleDailyStat"
      ("id", "bundleId", "day", "variant", "views", "selects", "adds", "orders", "revenue", "units")
    VALUES ${Prisma.join(values)}
    ON CONFLICT ("bundleId", "day", "variant") DO UPDATE SET
      "views" = "BundleDailyStat"."views" + EXCLUDED."views",
      "selects" = "BundleDailyStat"."selects" + EXCLUDED."selects",
      "adds" = "BundleDailyStat"."adds" + EXCLUDED."adds",
      "orders" = "BundleDailyStat"."orders" + EXCLUDED."orders",
      "revenue" = "BundleDailyStat"."revenue" + EXCLUDED."revenue",
      "units" = "BundleDailyStat"."units" + EXCLUDED."units"`;
}

async function writeVisits(
  shopId: string,
  visits: { day: Date; visitors: number; seenVisitors: number }[],
) {
  for (const v of visits) {
    await prisma.$executeRaw`
      INSERT INTO "ShopDailyStat" ("id", "shopId", "day", "visitors", "seenVisitors")
      VALUES (gen_random_uuid()::text, ${shopId}, ${v.day}::date, ${v.visitors}, ${v.seenVisitors})
      ON CONFLICT ("shopId", "day") DO UPDATE SET
        "visitors" = "ShopDailyStat"."visitors" + EXCLUDED."visitors",
        "seenVisitors" = "ShopDailyStat"."seenVisitors" + EXCLUDED."seenVisitors"`;
  }
}

async function writeCounters(
  shopId: string,
  today: Date,
  counters: Map<string, Counter>,
  shopRow: { orders: number; revenue: number; seenOrders: number; seenRevenue: number; currency: string | null } | null,
) {
  if (counters.size) {
    const values = [...counters.values()].map(
      (c) => Prisma.sql`(gen_random_uuid()::text, ${shopId}, ${c.code}, ${c.type}, ${c.day}::date, ${c.variant},
        ${c.views}, ${c.interactions}, ${c.addToCarts}, ${c.orders}, ${c.revenue.toFixed(2)}::numeric, ${c.revenueSq}::float8)`,
    );
    await prisma.$executeRaw`
      INSERT INTO "WidgetDailyStat"
        ("id", "shopId", "widgetCode", "type", "day", "variant", "views", "interactions", "addToCarts", "orders", "revenue", "revenueSq")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("shopId", "widgetCode", "day", "variant") DO UPDATE SET
        "views" = "WidgetDailyStat"."views" + EXCLUDED."views",
        "interactions" = "WidgetDailyStat"."interactions" + EXCLUDED."interactions",
        "addToCarts" = "WidgetDailyStat"."addToCarts" + EXCLUDED."addToCarts",
        "orders" = "WidgetDailyStat"."orders" + EXCLUDED."orders",
        "revenue" = "WidgetDailyStat"."revenue" + EXCLUDED."revenue",
        "revenueSq" = "WidgetDailyStat"."revenueSq" + EXCLUDED."revenueSq"`;
  }

  if (shopRow) {
    await prisma.$executeRaw`
      INSERT INTO "ShopDailyStat" ("id", "shopId", "day", "orders", "revenue", "seenOrders", "seenRevenue", "currency")
      VALUES (gen_random_uuid()::text, ${shopId}, ${today}::date, ${shopRow.orders}, ${shopRow.revenue.toFixed(2)}::numeric,
        ${shopRow.seenOrders}, ${shopRow.seenRevenue.toFixed(2)}::numeric, ${shopRow.currency})
      ON CONFLICT ("shopId", "day") DO UPDATE SET
        "orders" = "ShopDailyStat"."orders" + EXCLUDED."orders",
        "revenue" = "ShopDailyStat"."revenue" + EXCLUDED."revenue",
        "seenOrders" = "ShopDailyStat"."seenOrders" + EXCLUDED."seenOrders",
        "seenRevenue" = "ShopDailyStat"."seenRevenue" + EXCLUDED."seenRevenue",
        "currency" = COALESCE(EXCLUDED."currency", "ShopDailyStat"."currency")`;
  }
}
