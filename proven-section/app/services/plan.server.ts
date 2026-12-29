import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { limitsOf, PLAN_NAME, type ActivePlan, type PlanId } from "../plans";
import { CHOOSE_DAYS, decide, type Slot } from "../utils/freeSlots";
import { FREE_SECTIONS } from "../plans";
import { activePlan, appKey, billingOn, checkPlan, effectivePlan, ensurePlanRow, isStale, planRow, slotsOf } from "./plan-state.server";
import { publishWidgets } from "./widgets.server";
import { getDrawer, republishLiveDrawer, unpublishDrawer } from "./cart.server";
import { recordBundleTests, syncBundles } from "./bundles.server";
import { recordSectionTests } from "./test-results.server";

/**
 * Keeps the store in line with the plan. Reading the plan is in plan-state.server.ts; this
 * file acts on it: `refreshPlan` asks Shopify when the answer is old and, when the plan
 * changed, `settle` switches off what the new plan doesn't have (nothing is deleted) and
 * puts back what an earlier downgrade switched off.
 */
interface Paused {
  drawer?: string;
  bundles?: string[];
}

/**
 * Call when the merchant opens the app, comes back from Shopify's plan page, or a webhook says something changed.
 * Waits until the new plan and the Free plan's 3 sections are known. Updating the store (publishing, pausing the
 * drawer and bundles) takes up to half a minute and goes on behind the page (`PlanView.switching`); `whole` waits for it too.
 */
export async function refreshPlan(admin: AdminApiContext, shopDomain: string, shopId: string, { force = false, whole = false } = {}) {
  const row = await planRow(shopId);
  if (billingOn() && (force || isStale(row))) await checkPlan(admin, shopId);
  const { known, done } = settleNow(admin, shopDomain, shopId);
  await (whole ? done : known).catch(() => {}); // logged in settleNow
}

const settling = new Map<string, { known: Promise<void>; done: Promise<void> }>();
/** Requests at the same time (the layout and the page) share one switch, so none of them reads it half done. */
function settleNow(admin: AdminApiContext, shopDomain: string, shopId: string) {
  const running = settling.get(shopId);
  if (running) return running;
  let picked = () => {};
  const picks = new Promise<void>((resolve) => (picked = resolve));
  const done = settle(admin, shopDomain, shopId, picked).finally(() => settling.delete(shopId));
  done.catch((error) => console.error(`Plan change not applied for ${shopDomain}`, error));
  const run = { known: Promise.race([picks, done]), done };
  settling.set(shopId, run);
  return run;
}

/** The dates in the free slots after a downgrade: the merchant can choose freely until then. */
const chooseUntil = () => new Date(Date.now() + CHOOSE_DAYS * 864e5);

/** Free: keeps earlier picks that still exist, then the sections shoppers saw most. */
async function fillSlots(shopId: string) {
  const [slots, widgets] = await Promise.all([
    slotsOf(shopId),
    prisma.$queryRaw<{ id: string; name: string }[]>`
      SELECT w."id", w."name" FROM "Widget" w
      LEFT JOIN "WidgetDailyStat" s ON s."shopId" = w."shopId" AND s."widgetCode" = w."code" AND s."variant" NOT IN ('show', 'holdout')
        AND s."day" >= (CURRENT_DATE - INTERVAL '30 days')
      WHERE w."shopId" = ${shopId}
      GROUP BY w."id", w."name", w."updatedAt"
      ORDER BY COALESCE(SUM(s."views"), 0) DESC, w."updatedAt" DESC`,
  ]);
  const byId = new Map(widgets.map((widget) => [widget.id, widget]));
  const picked = slots.flatMap((slot) => byId.get(slot.widgetId) ?? []);
  const chosen = [...picked, ...widgets.filter((widget) => !picked.includes(widget))].slice(0, FREE_SECTIONS);
  await prisma.$transaction([
    prisma.$executeRaw`DELETE FROM "FreeSlot" WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`,
    ...chosen.map((widget, index) => writeSlot(shopId, { slot: index + 1, widgetId: widget.id, widgetName: widget.name, graceUntil: chooseUntil() })),
  ]);
}

const writeSlot = (shopId: string, slot: Slot) => prisma.$executeRaw`
  INSERT INTO "FreeSlot" ("id", "shopId", "appKey", "slot", "widgetId", "widgetName", "graceUntil")
  VALUES (gen_random_uuid()::text, ${shopId}, ${appKey()}, ${slot.slot}::int, ${slot.widgetId}, ${slot.widgetName}, ${slot.graceUntil})
  ON CONFLICT ("shopId", "appKey", "slot") DO UPDATE SET
    "widgetId" = EXCLUDED."widgetId", "widgetName" = EXCLUDED."widgetName", "graceUntil" = EXCLUDED."graceUntil", "filledAt" = CURRENT_TIMESTAMP`;

/** A switch that didn't finish in this time (the server stopped) is done again. */
const BUSY_MS = 2 * 60_000;

/** `settledPlan`: the plan the store was last brought in line with, or "plan@time" while that is happening. */
async function settle(admin: AdminApiContext, shopDomain: string, shopId: string, picked: () => void): Promise<void> {
  const row = await planRow(shopId);
  const plan = effectivePlan(row);
  const before = row?.settledPlan ?? null;
  if (before === plan) return;
  const since = Number(before?.split("@")[1] ?? 0);
  if (Date.now() - since < BUSY_MS) return;
  await ensurePlanRow(shopId);
  const mark = async (from: string | null, to: string | null) => prisma.$executeRaw`
    UPDATE "ShopPlan" SET "settledPlan" = ${to}, "updatedAt" = CURRENT_TIMESTAMP
    WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()} AND "settledPlan" IS NOT DISTINCT FROM ${from}`;
  // First visit of a store whose features are all open: there is nothing to change.
  if (before === null && plan === "open") {
    await mark(before, plan);
    return;
  }
  // Two requests at once: only one gets to do it.
  const busy = `${plan}@${Date.now()}`;
  if (!(await mark(before, busy))) return;
  try {
    if (plan === "free") await fillSlots(shopId);
    picked();
    await apply(admin, shopDomain, shopId, plan);
  } catch (error) {
    // Tried again on the next page load.
    await mark(busy, before);
    throw error;
  }
  await mark(busy, plan);
  console.log(`Plan of ${shopDomain}: ${before ?? "new"} -> ${plan}`);
  // The plan may have changed again while this ran.
  await settle(admin, shopDomain, shopId, picked);
}

async function apply(admin: AdminApiContext, shopDomain: string, shopId: string, plan: ActivePlan) {
  const limits = limitsOf(plan);
  const [stored] = await prisma.$queryRaw<{ pausedByPlan: Paused | null }[]>`
    SELECT "pausedByPlan" FROM "ShopPlan" WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`;
  const paused: Paused = stored?.pausedByPlan ?? {};
  // Written down BEFORE anything is switched off, so a switch that fails halfway still knows what to put back.
  const remember = (keep: Paused) => prisma.$executeRaw`
    UPDATE "ShopPlan" SET "pausedByPlan" = ${JSON.stringify(keep)}::jsonb WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`;

  // Section A/B tests over the limit end with their result kept; the longest running stay.
  if (limits.sectionTests !== null) {
    const over = await prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Widget" WHERE "shopId" = ${shopId} AND "testMode" ORDER BY "testStartedAt" ASC NULLS LAST OFFSET ${limits.sectionTests}::int`;
    for (const { id } of over) {
      await recordSectionTests(shopId, id);
      await prisma.$executeRaw`UPDATE "Widget" SET "testMode" = FALSE WHERE "id" = ${id}`;
    }
  }

  // Bundle tests: every shopper gets the main offer again, no winner is claimed.
  if (!limits.bundleTests) {
    await recordBundleTests(shopId);
    for (const column of ["published", "draft"] as const) {
      const sql = `UPDATE "Bundle" SET "${column}" = jsonb_set("${column}", '{test,status}', '"ended"') WHERE "shopId" = $1 AND "${column}"->'test'->>'status' = 'running'`;
      await prisma.$executeRawUnsafe(sql, shopId);
    }
  }

  // Bundles: first put back what a smaller plan paused, then pause what is over the limit.
  const live = () => prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Bundle" WHERE "shopId" = ${shopId} AND "status" IN ('active', 'scheduled') ORDER BY "publishedAt" DESC NULLS LAST`;
  const running = await live();
  const over = running.slice(limits.liveBundles).map((bundle) => bundle.id);
  const [liveDrawer] = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "CartDrawer" WHERE "shopId" = ${shopId} AND "isLive" LIMIT 1`;
  const known: Paused = {
    drawer: !limits.cartDrawer && liveDrawer ? liveDrawer.id : paused.drawer,
    bundles: [...new Set([...over, ...(paused.bundles ?? [])])],
  };
  await remember(known);
  const isRunning = (id: string) => running.some((bundle) => bundle.id === id);
  const back = (paused.bundles ?? []).filter((id) => !isRunning(id)).slice(0, Math.max(0, limits.liveBundles - running.length));
  if (back.length)
    await prisma.$executeRaw`
      UPDATE "Bundle" SET "status" = 'active' WHERE "shopId" = ${shopId} AND "id" = ANY(${back}) AND "status" = 'paused' AND "published" IS NOT NULL`;
  if (over.length) await prisma.$executeRaw`UPDATE "Bundle" SET "status" = 'paused' WHERE "shopId" = ${shopId} AND "id" = ANY(${over})`;
  const waiting = known.bundles!.filter((id) => over.includes(id) || (!back.includes(id) && !isRunning(id)));

  // Cart drawer: the theme's own cart takes over, or our drawer comes back as it was published.
  let drawer = known.drawer;
  if (!limits.cartDrawer && liveDrawer) await unpublishDrawer(admin, shopId, liveDrawer.id);
  else if (limits.cartDrawer && drawer) {
    // Live already: an earlier try stopped before the store was updated.
    if ((!liveDrawer || liveDrawer.id === drawer) && (await getDrawer(shopId, drawer))?.published) {
      await prisma.$executeRaw`UPDATE "CartDrawer" SET "isLive" = TRUE WHERE "shopId" = ${shopId} AND "id" = ${drawer}`;
      await republishLiveDrawer(admin, shopId);
    }
    drawer = undefined;
  }

  if (await prisma.widget.count({ where: { shopId } })) await publishWidgets(admin, shopId);
  const [bundles] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS "n" FROM "Bundle" WHERE "shopId" = ${shopId} AND "published" IS NOT NULL`;
  if (Number(bundles?.n ?? 0)) {
    const sync = await syncBundles(admin, shopDomain);
    if (!sync.ok) {
      // Something was paused or put back but the store still has the old bundles: once more on the next page load.
      if (over.length || back.length) throw new Error(`Bundles not synced: ${sync.error}`);
      console.error(`Bundles not synced after a plan change for ${shopDomain}: ${sync.error}`);
    }
  }
  await remember({ ...(drawer ? { drawer } : {}), ...(waiting.length ? { bundles: waiting } : {}) });
}

/* ---------------------------------------------------- the Free plan's picks */

export type LiveResult = { ok: true; swapped: boolean } | { ok: false; error: string };
const day = (value: Date) => value.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** Puts a section on the store. On Free it takes one of the 3 places (`replace`: the place to give up). */
export async function makeLive(admin: AdminApiContext, shopId: string, widgetId: string, replace: number | null): Promise<LiveResult> {
  // The plan has no limit (upgraded in another tab): nothing to pick, only publish.
  const limited = (await activePlan(shopId)).limits.liveSections !== null;
  await ensurePlanRow(shopId);
  const result = await prisma.$transaction(
    async (tx): Promise<LiveResult & { publish?: boolean }> => {
      // Locks the shop's plan row, so two clicks can't use one swap twice.
      const [plan] = await tx.$queryRaw<{ lastSwapAt: Date | null }[]>`
        SELECT "lastSwapAt" FROM "ShopPlan" WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()} FOR UPDATE`;
      const [widget] = await tx.$queryRaw<{ id: string; name: string }[]>`SELECT "id", "name" FROM "Widget" WHERE "id" = ${widgetId} AND "shopId" = ${shopId}`;
      if (!widget) return { ok: false, error: "This section no longer exists." };
      if (!limited) return { ok: true, swapped: false };
      const slots = await tx.$queryRaw<Slot[]>`
        SELECT "slot", "widgetId", "widgetName", "graceUntil" FROM "FreeSlot" WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()} ORDER BY "slot"`;
      const decision = decide(slots, plan?.lastSwapAt ?? null, widgetId, replace);
      if (!decision.ok) {
        // Already live: publishing again repairs a publish that failed.
        if (decision.reason === "live") return { ok: true, swapped: false };
        if (decision.reason === "choose") return { ok: false, error: `Your ${FREE_SECTIONS} free sections are all in use. Choose which one this section replaces.` };
        return { ok: false, error: `You already swapped a section this month. The next swap is on ${day(decision.nextSwapAt!)}.` };
      }
      await tx.$executeRaw`
        INSERT INTO "FreeSlot" ("id", "shopId", "appKey", "slot", "widgetId", "widgetName", "graceUntil")
        VALUES (gen_random_uuid()::text, ${shopId}, ${appKey()}, ${decision.slot}::int, ${widget.id}, ${widget.name}, ${decision.graceUntil})
        ON CONFLICT ("shopId", "appKey", "slot") DO UPDATE SET
          "widgetId" = EXCLUDED."widgetId", "widgetName" = EXCLUDED."widgetName", "graceUntil" = EXCLUDED."graceUntil", "filledAt" = CURRENT_TIMESTAMP`;
      if (decision.swap)
        await tx.$executeRaw`UPDATE "ShopPlan" SET "lastSwapAt" = CURRENT_TIMESTAMP WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`;
      return { ok: true, swapped: decision.swap };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
  if (!result.ok) return result;
  try {
    await publishWidgets(admin, shopId);
  } catch (error) {
    console.error(`Publishing after a pick failed for shop ${shopId}`, error);
    return { ok: false, error: "Your choice is saved, but your store couldn't be updated. Click “Make it live” again." };
  }
  return result;
}

/** Development stores while billing isn't connected: use the app as if on this plan (null = everything open). */
export async function setTestPlan(admin: AdminApiContext, shopDomain: string, shopId: string, plan: PlanId | null): Promise<{ ok: boolean; error?: string }> {
  if (billingOn()) return { ok: false, error: "Billing is connected: pick a plan on Shopify's page." };
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { isDevStore: true } });
  if (!shop?.isDevStore) return { ok: false, error: "Plans can only be tried on development stores." };
  await ensurePlanRow(shopId);
  await prisma.$executeRaw`UPDATE "ShopPlan" SET "testPlan" = ${plan} WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`;
  try {
    await settleNow(admin, shopDomain, shopId).done;
  } catch (error) {
    console.error(`Test plan not applied for ${shopDomain}`, error);
    return { ok: false, error: `Your store couldn't be updated to ${plan ? PLAN_NAME[plan] : "everything open"}. Try again.` };
  }
  return { ok: true };
}

/** From the web pixel: a paid period that ran out ends (or changes plan) although nobody opens the app. */
const lookedAt = new Map<string, number>();
export function planSoon(shopDomain: string) {
  if (!billingOn() || Date.now() - (lookedAt.get(shopDomain) ?? 0) < 60 * 60_000) return;
  lookedAt.set(shopDomain, Date.now());
  void (async () => {
    const shop = await prisma.shop.findUnique({ where: { shop: shopDomain }, select: { id: true, uninstalledAt: true } });
    if (!shop || shop.uninstalledAt) return;
    const row = await planRow(shop.id);
    if (!row?.endsAt || row.endsAt.getTime() > Date.now() || (row.checkedAt && row.checkedAt >= row.endsAt)) return;
    const { unauthenticated } = await import("../shopify.server");
    const { admin } = await unauthenticated.admin(shopDomain);
    await refreshPlan(admin as unknown as AdminApiContext, shopDomain, shop.id, { force: true });
  })().catch((error) => console.error(`Plan check failed for ${shopDomain}`, error));
}
