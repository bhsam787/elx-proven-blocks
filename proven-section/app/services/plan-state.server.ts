import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { type ActivePlan, isPlan, isYearly, limitsOf, PLAN_NAME, planOfItems, planWith, type PlanId, type PlanLimits } from "../plans";
import { slotsView, type Slot, type SlotsView } from "../utils/freeSlots";

/**
 * Which plan a shop is on, and asking Shopify for it.
 *
 * Billing is Shopify App Pricing (https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing):
 * Shopify hosts the plan page and makes the charges. The ONLY thing we open features on is the
 * Partner API's `activeSubscription`: it is what the merchant pays for right now. The Admin API,
 * billing.check(), the `plan_handle` / `charge_id` in the URL and the app_subscriptions/update
 * webhook follow the charge instead (a downgrade that waits for the end of the paid period
 * already shows there), so they are only a signal to ask again.
 *
 * Rows are per app (`appKey`): a second dev app on the same store has its own subscription.
 * Raw SQL, like the other services: works with any generated Prisma client.
 */
const appKey = () => process.env.SHOPIFY_API_KEY ?? "";
/** The number in the PARTNER Dashboard URL (partners.shopify.com/<number>). The Dev Dashboard's number is another one and doesn't work here. */
const partnerOrg = () => process.env.SHOPIFY_PARTNER_ORG_ID ?? "";
const partnerToken = () => process.env.SHOPIFY_PARTNER_API_ACCESS_TOKEN ?? "";
/** Is billing connected? Without the Partner API credentials everything stays open. */
export const billingOn = () => Boolean(partnerOrg() && partnerToken());

/** Shopify's docs: keep a confirmed subscription for a few minutes at most. */
const FRESH_MS = 5 * 60_000;
/** "No subscription" is asked again sooner, so an approved plan shows quickly. */
const FRESH_FREE_MS = 60_000;
const PARTNER_API = "2026-07";

interface PlanRow {
  plan: string;
  billingPeriod: string | null;
  trialEndsAt: Date | null;
  endsAt: Date | null;
  nextPlan: string | null;
  nextPeriod: string | null;
  cancelled: boolean;
  checkedAt: Date | null;
  testPlan: string | null;
  settledPlan: string | null;
  lastSwapAt: Date | null;
}

export async function planRow(shopId: string): Promise<PlanRow | null> {
  const rows = await prisma.$queryRaw<PlanRow[]>`
    SELECT "plan", "billingPeriod", "trialEndsAt", "endsAt", "nextPlan", "nextPeriod", "cancelled", "checkedAt", "testPlan", "settledPlan", "lastSwapAt"
    FROM "ShopPlan" WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`;
  return rows[0] ?? null;
}

/** The row to update; made on first use. */
export async function ensurePlanRow(shopId: string) {
  await prisma.$executeRaw`
    INSERT INTO "ShopPlan" ("id", "shopId", "appKey") VALUES (gen_random_uuid()::text, ${shopId}, ${appKey()})
    ON CONFLICT ("shopId", "appKey") DO NOTHING`;
}

/** Shopify has never answered yet: nothing is closed on a guess. */
export function effectivePlan(row: PlanRow | null): ActivePlan {
  if (!billingOn()) return isPlan(row?.testPlan) ? row.testPlan : "open";
  if (!row?.checkedAt) return "open";
  return isPlan(row.plan) ? row.plan : "free";
}

export async function activePlan(shopId: string): Promise<{ plan: ActivePlan; limits: PlanLimits }> {
  const plan = effectivePlan(await planRow(shopId));
  return { plan, limits: limitsOf(plan) };
}

export async function slotsOf(shopId: string): Promise<Slot[]> {
  return prisma.$queryRaw<Slot[]>`
    SELECT "slot", "widgetId", "widgetName", "graceUntil" FROM "FreeSlot"
    WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()} ORDER BY "slot"`;
}

/** The sections that may be on the store, or null when all of them may. */
export async function liveWidgetIds(shopId: string): Promise<Set<string> | null> {
  const [{ limits }, slots] = await Promise.all([activePlan(shopId), slotsOf(shopId)]);
  return limits.liveSections === null ? null : new Set(slots.map((slot) => slot.widgetId));
}

/* ---------------------------------------------------------------- Shopify */

const IDS = `#graphql
  query PlanIds { shop { id } currentAppInstallation { app { id handle } } }
`;
const ACTIVE = `query ActiveSubscription($appId: ID!, $shopId: ID!) {
  activeSubscription(appId: $appId, shopId: $shopId) {
    billingPeriod
    cancelAtEndOfCycle
    trialEndsAt
    currentBillingCycle { startTime endTime }
    items { handle price { __typename ... on FlatRatePrice { amount } } }
    pendingUpdate { billingPeriod items { handle price { __typename ... on FlatRatePrice { amount } } } }
  }
}`;

interface Ids {
  shop: string;
  app: string;
  handle: string;
}
const ids = new Map<string, Ids>();
async function idsOf(admin: AdminApiContext, shopId: string): Promise<Ids> {
  const known = ids.get(shopId);
  if (known) return known;
  const { data } = await (await admin.graphql(IDS)).json();
  const found = { shop: data?.shop?.id, app: data?.currentAppInstallation?.app?.id, handle: data?.currentAppInstallation?.app?.handle ?? "" };
  if (!found.shop || !found.app) throw new Error("Shopify didn't return the shop and app ids");
  ids.set(shopId, found);
  return found;
}

/** Shopify's own page where the merchant picks, changes or cancels a plan. */
export async function planPageUrl(admin: AdminApiContext, shopId: string, shopDomain: string) {
  const { handle } = await idsOf(admin, shopId);
  return `https://admin.shopify.com/store/${shopDomain.replace(".myshopify.com", "")}/charges/${handle}/pricing_plans`;
}

interface Item {
  handle: string;
  price: { amount?: string | number } | null;
}
interface Subscription {
  billingPeriod: string | null;
  cancelAtEndOfCycle: boolean;
  trialEndsAt: string | null;
  currentBillingCycle: { startTime: string; endTime: string } | null;
  items: Item[];
  pendingUpdate: { billingPeriod: string | null; items: Item[] } | null;
}

/** null only when Shopify says there is no subscription; anything else that fails throws. */
async function askShopify(admin: AdminApiContext, shopId: string): Promise<Subscription | null> {
  const { shop, app } = await idsOf(admin, shopId);
  const response = await fetch(`https://partners.shopify.com/${partnerOrg()}/api/${PARTNER_API}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": partnerToken() },
    body: JSON.stringify({ query: ACTIVE, variables: { appId: app, shopId: shop } }),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await response.json().catch(() => null)) as { data?: { activeSubscription?: Subscription | null }; errors?: { message: string }[] } | null;
  if (!response.ok || body?.errors?.length || body?.data?.activeSubscription === undefined)
    throw new Error(`Partner API ${response.status}: ${body?.errors?.map((error) => error.message).join("; ") ?? "no answer"}`);
  return body.data.activeSubscription;
}

const planOf = (items: Item[]) =>
  planOfItems(items.map((item) => ({ handle: item.handle, amount: item.price?.amount === undefined ? null : Number(item.price.amount) })));
const date = (value: string | null | undefined) => (value ? new Date(value) : null);

const asking = new Map<string, Promise<boolean>>();

/**
 * Asks Shopify what the shop pays for now and stores it. False when Shopify couldn't answer
 * (throttled, down) or the plan isn't one of ours: the last known plan stays.
 */
export function checkPlan(admin: AdminApiContext, shopId: string): Promise<boolean> {
  const running = asking.get(shopId);
  if (running) return running;
  const run = (async () => {
    try {
      const sub = await askShopify(admin, shopId);
      const plan: PlanId | null = sub ? planOf(sub.items) : "free";
      if (!plan) {
        console.error(`Unknown plan for shop ${shopId}: ${sub?.items.map((item) => item.handle).join(", ")}. Plan handles must contain free, growth or pro.`);
        return false;
      }
      const waiting = sub?.pendingUpdate ? planOf(sub.pendingUpdate.items) : null;
      const next = sub?.cancelAtEndOfCycle ? "free" : waiting;
      await ensurePlanRow(shopId);
      await prisma.$executeRaw`
        UPDATE "ShopPlan" SET "plan" = ${plan}, "billingPeriod" = ${sub?.billingPeriod ?? null},
          "trialEndsAt" = ${date(sub?.trialEndsAt)}, "endsAt" = ${date(sub?.currentBillingCycle?.endTime)},
          "nextPlan" = ${next}, "nextPeriod" = ${sub?.cancelAtEndOfCycle ? null : (sub?.pendingUpdate?.billingPeriod ?? null)},
          "cancelled" = ${Boolean(sub?.cancelAtEndOfCycle)}, "checkedAt" = ${new Date()}, "updatedAt" = ${new Date()}
        WHERE "shopId" = ${shopId} AND "appKey" = ${appKey()}`;
      return true;
    } catch (error) {
      console.error(`Plan not read for shop ${shopId}`, error instanceof Error ? error.message : error);
      return false;
    } finally {
      asking.delete(shopId);
    }
  })();
  asking.set(shopId, run);
  return run;
}

export function isStale(row: PlanRow | null, now = Date.now()) {
  if (!billingOn()) return false;
  if (!row?.checkedAt) return true;
  if (row.endsAt && row.endsAt.getTime() <= now && row.checkedAt < row.endsAt) return true;
  return now - row.checkedAt.getTime() > (row.plan === "free" ? FRESH_FREE_MS : FRESH_MS);
}

/**
 * May the shop do this? null = yes, else the sentence to show. A no is checked with Shopify
 * first, so a merchant who just paid is never refused on an old answer.
 */
export async function refusal(admin: AdminApiContext, shopId: string, what: string, allows: (limits: PlanLimits) => boolean): Promise<string | null> {
  if (allows((await activePlan(shopId)).limits)) return null;
  if (billingOn() && (await checkPlan(admin, shopId)) && allows((await activePlan(shopId)).limits)) return null;
  return `${what} on the ${PLAN_NAME[planWith(allows)]} plan. Open Plan in the menu to upgrade.`;
}

/* ------------------------------------------------------------- for pages */

export interface PlanView {
  plan: ActivePlan;
  limits: PlanLimits;
  /** Billing is connected: plans are picked on Shopify's page. */
  billing: boolean;
  /** Development store while billing isn't connected: plans can be tried out. */
  canTry: boolean;
  /** The store is still being brought in line with a new plan. */
  switching: boolean;
  yearly: boolean;
  trialEndsAt: string | null;
  endsAt: string | null;
  /** A change that waits for `endsAt`. */
  next: { plan: PlanId; yearly: boolean; cancelled: boolean } | null;
  /** Free plan only. */
  slots: SlotsView | null;
}

export async function planView(shopId: string): Promise<PlanView> {
  const [row, slots, shops, names] = await Promise.all([
    planRow(shopId),
    slotsOf(shopId),
    prisma.$queryRaw<{ isDevStore: boolean }[]>`SELECT "isDevStore" FROM "Shop" WHERE "id" = ${shopId}`,
    prisma.$queryRaw<{ id: string; name: string }[]>`
      SELECT w."id", w."name" FROM "Widget" w JOIN "FreeSlot" f ON f."widgetId" = w."id" AND f."appKey" = ${appKey()} WHERE f."shopId" = ${shopId}`,
  ]);
  const plan = effectivePlan(row);
  const billing = billingOn();
  const paid = billing && plan !== "open";
  return {
    plan,
    limits: limitsOf(plan),
    billing,
    canTry: !billing && Boolean(shops[0]?.isDevStore),
    switching: Boolean(row?.settledPlan) && row?.settledPlan !== plan,
    yearly: paid && isYearly(row?.billingPeriod),
    trialEndsAt: paid ? (row?.trialEndsAt?.toISOString() ?? null) : null,
    endsAt: paid ? (row?.endsAt?.toISOString() ?? null) : null,
    next: paid && isPlan(row?.nextPlan) ? { plan: row.nextPlan, yearly: isYearly(row.nextPeriod), cancelled: row.cancelled } : null,
    slots: plan === "free" ? slotsView(slots, new Map(names.map((one) => [one.id, one.name])), row?.lastSwapAt ?? null) : null,
  };
}

export { appKey };
