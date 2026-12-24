/**
 * Results of merchants' own A/B tests: how an ended test is written down, and how
 * wins are added to the static proof (proof.json) when STORE_PROOF=1. Pure,
 * unit-tested in packages/bundle-core/test/storeProof.test.ts. Rules: docs/ANALYTICS.md §10.
 */
import { SURE_ENOUGH, normalCdf, sureOf, testVerdict, type TestStatus } from "../services/analytics-stats";
import { summarize, type BundleTestInfo } from "../bundles/testResults";
import { FULL_WEEK } from "../utils/nextSteps";
import type { TestDevice } from "../utils/testDevice";
import { findSection } from "./catalog";
import type { Proof, Summary } from "./proof";

/** The lift policy of scripts/proof-data/build.py (MIN_CONFIDENCE, MAX_LIFT). */
export const MIN_LIFT_CONFIDENCE = 0.8;
export const MAX_LIFT = 0.6;
/** A win counts as recent (trending) this long; the static data uses 18 months too. */
const RECENT_MS = 548 * 864e5;

/* ------------------------------------------------------------ one result */

export type Outcome = Exclude<TestStatus, "off">;

export interface GroupTotals {
  visitors: number;
  orders: number;
  revenue: number;
  /** Sum of the squared order values; null = not known for every order. */
  revenueSq: number | null;
}

export interface ResultNumbers {
  conversionLift: number | null;
  confidence: number | null;
  revenueLift: number | null;
  revenueConfidence: number | null;
  outcome: Outcome;
}

/** Revenue per visitor, shown vs hidden: the lift and P(shown earns more), from a z-test on the two means. */
export function revenueCompare(show: GroupTotals, hold: GroupTotals): { lift: number | null; confidence: number | null } {
  if (!show.visitors || !hold.visitors || !(show.revenue > 0) || !(hold.revenue > 0)) return { lift: null, confidence: null };
  const a = show.revenue / show.visitors;
  const b = hold.revenue / hold.visitors;
  const lift = a / b - 1;
  if (show.revenueSq === null || hold.revenueSq === null) return { lift, confidence: null };
  const spread = (group: GroupTotals, mean: number) => Math.max(0, group.revenueSq! / group.visitors - mean * mean) / group.visitors;
  const se = Math.sqrt(spread(show, a) + spread(hold, b));
  return { lift, confidence: se > 0 ? normalCdf((a - b) / se) : null };
}

/** A section test's numbers, with the same verdict as the A/B test pages. */
export function sectionNumbers(show: GroupTotals, hold: GroupTotals): ResultNumbers {
  const verdict = testVerdict({ on: true, showVisitors: show.visitors, showOrders: show.orders, holdVisitors: hold.visitors, holdOrders: hold.orders });
  const revenue = revenueCompare(show, hold);
  return {
    conversionLift: verdict.lift,
    confidence: verdict.confidence,
    revenueLift: revenue.lift,
    revenueConfidence: revenue.confidence,
    outcome: verdict.status as Outcome,
  };
}

/** Days (or groups of a day) whose squares were not counted (older server): Σx² is never under (Σx)² ÷ n. */
export const spreadKnown = (rows: { orders: number; revenue: number; revenueSq: number }[]) =>
  rows.every((row) => !(row.revenue > 0) || row.revenueSq >= ((row.revenue * row.revenue) / Math.max(1, row.orders)) * (1 - 1e-6));

export type BundleResult = ResultNumbers & { split: number; show: GroupTotals; hold: GroupTotals };

/** A bundle test: its best other version ("show") against the main offer ("hold"). Money arrives in minor units. */
export function bundleNumbers(test: BundleTestInfo): BundleResult {
  const summary = summarize(test);
  const totals = (arm?: (typeof summary.arms)[number]): GroupTotals => ({
    visitors: arm?.totals.views ?? 0,
    orders: arm?.totals.orders ?? 0,
    revenue: (arm?.totals.revenue ?? 0) / 100,
    revenueSq: null,
  });
  const rivals = summary.arms.filter((arm) => arm.verdict).sort((a, b) => b.perVisitor - a.perVisitor);
  const best = rivals.find((arm) => arm.verdict!.tone2 === "win") ?? rivals[0];
  const show = totals(best);
  const hold = totals(summary.arms.find((arm) => arm.id === "main"));
  const numbers = sectionNumbers(show, hold);
  const tone = best?.verdict?.tone2;
  const outcome: Outcome =
    tone === "win" ? "winning" : !rivals.length || summary.tone === "wait" ? "too_early" : rivals.every((arm) => arm.verdict!.tone2 === "lose") ? "losing" : "no_difference";
  return { ...numbers, outcome, split: best?.share ?? 0, show, hold };
}

/* --------------------------------------------------------- counting wins */

export interface StoreResultRow {
  shopId: string;
  kind: string;
  type: string;
  device: string;
  pages: string;
  startedAt: Date;
  endedAt: Date;
  confidence: number | null;
  revenueLift: number | null;
  revenueConfidence: number | null;
  outcome: string;
  isTestStore: boolean;
}

export interface StoreWin {
  shopId: string;
  type: string;
  device: string;
  /** A page label of the static tests ("Product page"), or null when it ran on several or any page. */
  page: string | null;
  endedAt: Date;
  /** Revenue per visitor, only when it passes the lift policy. */
  lift: number | null;
}

export interface StoreProof {
  /** At most one per store and section type: the newest. */
  wins: StoreWin[];
  /** Every finished section test that counts as an experiment, won or not. */
  testsRun: number;
}
export const NO_STORE_PROOF: StoreProof = { wins: [], testsRun: 0 };

/** The lift, if the policy allows it in the median. Never a conversion lift. */
export function usableLift(row: Pick<StoreResultRow, "revenueLift" | "revenueConfidence">): number | null {
  if (row.revenueLift === null || row.revenueConfidence === null) return null;
  if (sureOf(row.revenueConfidence) < MIN_LIFT_CONFIDENCE || Math.abs(row.revenueLift) > MAX_LIFT) return null;
  return Math.round(row.revenueLift * 1e4) / 1e4;
}

const PAGE_LABEL: Record<string, string> = { product: "Product page", collection: "Collection page", cart: "Cart", index: "Home page" };

/**
 * Bundle tests are recorded but don't count: the pixel only sees orders that contain the
 * bundle, so a version can "win" by moving orders the store would have had anyway.
 */
const isExperiment = (row: StoreResultRow) =>
  row.kind === "section" &&
  !row.isTestStore &&
  row.outcome !== "too_early" &&
  row.endedAt.getTime() - row.startedAt.getTime() >= FULL_WEEK * 864e5 &&
  Boolean(findSection(row.type));

export function countStoreProof(rows: StoreResultRow[]): StoreProof {
  const experiments = rows.filter(isExperiment);
  const newest = new Map<string, StoreResultRow>();
  for (const row of experiments) {
    if (row.outcome !== "winning" || (row.confidence ?? 0) < SURE_ENOUGH) continue;
    const key = `${row.shopId}|${row.type}`;
    const known = newest.get(key);
    if (!known || row.endedAt > known.endedAt) newest.set(key, row);
  }
  return {
    testsRun: experiments.length,
    wins: [...newest.values()].map((row) => ({
      shopId: row.shopId,
      type: row.type,
      device: row.device,
      page: PAGE_LABEL[row.pages] ?? null,
      endedAt: row.endedAt,
      lift: usableLift(row),
    })),
  };
}

/* ------------------------------------------------------------- the merge */

/** Like build.py: the middle value, or the mean of the two middle ones. */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
const round4 = (value: number | null) => (value === null ? null : Math.round(value * 1e4) / 1e4);
/** Published medians use the lifts above zero (build.py), from all tests again. */
const typicalLift = (lifts: number[]) => round4(median(lifts.filter((lift) => lift > 0)));
const liftsOf = (wins: StoreWin[]) => wins.flatMap((win) => (win.lift === null ? [] : [win.lift]));
const newestOf = (wins: StoreWin[]) => new Date(Math.max(...wins.map((win) => win.endedAt.getTime())));

/** One section's proof with its store wins; the same object when there are none. */
export function mergeProof(base: Proof, all: StoreWin[], type: string, now = new Date()): Proof {
  const wins = all.filter((win) => win.type === type);
  if (!wins.length) return base;
  const lifts = liftsOf(wins);
  const liftSeries = [...base.liftSeries, ...lifts].sort((a, b) => a - b);
  const pages = { ...base.pages };
  for (const { page } of wins) if (page) pages[page] = (pages[page] ?? 0) + 1;
  const latest = newestOf(wins).toISOString().slice(0, 10);
  return {
    ...base,
    wins: base.wins + wins.length,
    fullWins: base.fullWins + wins.filter((win) => win.device === "all").length,
    // One win per store and type, so every win is another store.
    brands: base.brands + wins.length,
    recentWins: base.recentWins + wins.filter((win) => now.getTime() - win.endedAt.getTime() <= RECENT_MS).length,
    measured: base.measured + lifts.length,
    ...(lifts.length ? { liftSeries, medianLift: typicalLift(liftSeries), bestLift: round4(Math.max(base.bestLift ?? 0, ...lifts)) || null } : {}),
    // Only the median of the old durations is known, so it can't be recomputed: the "about N weeks" line goes.
    medianDays: null,
    latest: base.latest && base.latest > latest ? base.latest : latest,
    pages: Object.fromEntries(Object.entries(pages).sort((a, b) => b[1] - a[1])),
    storeWins: wins.length,
  };
}

/** The app-wide totals. `baseLifts`: every measured lift of the static tests. */
export function mergeSummary(base: Summary, baseLifts: number[], proof: StoreProof): Summary {
  const { wins } = proof;
  if (!wins.length) return base;
  const lifts = liftsOf(wins);
  const stores = new Set(wins.map((win) => win.shopId)).size;
  return {
    ...base,
    winningTests: base.winningTests + wins.length,
    brands: base.brands + stores,
    testsRun: base.testsRun + proof.testsRun,
    measured: base.measured + lifts.length,
    medianLift: lifts.length ? (typicalLift([...baseLifts, ...lifts]) ?? base.medianLift) : base.medianLift,
    stores,
    latestYear: newestOf(wins).getUTCFullYear(),
  };
}

/** A row of the Winning tests explorer (tests.json). */
export interface ListedTest {
  t: string;
  i: string;
  l: number | null;
  d: string;
  p: string;
  y: number | null;
  w: boolean;
  s: string[];
}
/** Shown where the static tests name an industry; not counted as one. */
export const STORE_LABEL = "Store using this app";
const DEVICE_LABEL: Record<TestDevice, string> = { all: "All devices", mobile: "Mobile", tablet: "Tablet", desktop: "Desktop", mobile_tablet: "Mobile, Tablet", tablet_desktop: "Tablet, Desktop" };

export const listedWins = (wins: StoreWin[]): ListedTest[] =>
  wins.map((win) => ({
    t: `Added the “${findSection(win.type)?.name ?? win.type}” section`,
    i: STORE_LABEL,
    l: win.lift,
    d: DEVICE_LABEL[win.device as TestDevice] ?? DEVICE_LABEL.all,
    p: win.page ?? "Any page",
    y: win.endedAt.getUTCFullYear(),
    w: win.device === "all",
    s: [win.type],
  }));
