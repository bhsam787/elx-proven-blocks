/**
 * The three plans and what each one allows: the only place these numbers live.
 * Prices must match the plans set up in the Partner Dashboard (Shopify charges those).
 */
export type PlanId = "free" | "growth" | "pro";
export const PLAN_ORDER: PlanId[] = ["free", "growth", "pro"];

export interface PlanLimits {
  /** Sections live at once; null = no limit. */
  liveSections: number | null;
  cartDrawer: boolean;
  liveBundles: number;
  /** Section A/B tests at once; null = no limit. */
  sectionTests: number | null;
  bundleTests: boolean;
  /** Free gift and second-item discounts at checkout. */
  offerDiscounts: boolean;
  analyticsDays: number;
  deviceReport: boolean;
}

export const FREE_SECTIONS = 3;
/** The checkout Function prices at most this many bundles (MAX_LIVE_BUNDLES in bundle-core). */
const MAX_BUNDLES = 8;

export const LIMITS: Record<PlanId, PlanLimits> = {
  free: { liveSections: FREE_SECTIONS, cartDrawer: false, liveBundles: 0, sectionTests: 0, bundleTests: false, offerDiscounts: false, analyticsDays: 7, deviceReport: false },
  growth: { liveSections: null, cartDrawer: true, liveBundles: 1, sectionTests: 1, bundleTests: false, offerDiscounts: false, analyticsDays: 30, deviceReport: false },
  pro: { liveSections: null, cartDrawer: true, liveBundles: MAX_BUNDLES, sectionTests: null, bundleTests: true, offerDiscounts: true, analyticsDays: 90, deviceReport: true },
};

export const PLAN_NAME: Record<PlanId, string> = { free: "Free", growth: "Growth", pro: "Pro" };
export const PRICE: Record<PlanId, { month: number; year: number }> = {
  free: { month: 0, year: 0 },
  growth: { month: 19, year: 190 },
  pro: { month: 49, year: 490 },
};
export const TRIAL_DAYS = 14;

export const isPlan = (value: unknown): value is PlanId => PLAN_ORDER.includes(value as PlanId);

/**
 * Our plan for a Shopify plan handle or name ("growth", "pro-yearly", "Growth"), or null when
 * it isn't one of ours (then nothing changes: never lock a paying store out over a typo).
 */
export function planFromHandle(handle: string | null | undefined): PlanId | null {
  const words = String(handle ?? "").toLowerCase().split(/[^a-z]+/);
  return [...PLAN_ORDER].reverse().find((plan) => words.includes(plan)) ?? null;
}

/** The cheapest plan that allows something. */
export const planWith = (allows: (limits: PlanLimits) => boolean): PlanId => PLAN_ORDER.find((plan) => allows(LIMITS[plan])) ?? "pro";

/** While billing isn't connected every plan feature is open ("early access"). */
export type ActivePlan = PlanId | "open";
export const OPEN_LIMITS: PlanLimits = { ...LIMITS.pro };
export const limitsOf = (plan: ActivePlan): PlanLimits => (plan === "open" ? OPEN_LIMITS : LIMITS[plan]);

export interface SubscriptionItem {
  handle: string;
  /** What Shopify charges per period; 0 on development stores. */
  amount: number | null;
}

/** Our plan for a subscription's items: by handle, else by price; null when neither says it. */
export function planOfItems(items: SubscriptionItem[]): PlanId | null {
  const known = items.map((item) => planFromHandle(item.handle)).filter((plan): plan is PlanId => Boolean(plan));
  if (known.length) return [...PLAN_ORDER].reverse().find((plan) => known.includes(plan))!;
  const paid = Math.max(0, ...items.map((item) => item.amount ?? 0));
  if (!paid) return null;
  return paid === PRICE.pro.month || paid === PRICE.pro.year ? "pro" : "growth";
}

/** Shopify's billing period: "EVERY_30_DAYS" or "ANNUAL". */
export const isYearly = (period: string | null | undefined) => /annual|year/i.test(period ?? "");
