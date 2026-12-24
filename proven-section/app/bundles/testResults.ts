/**
 * Results of a bundle's A/B test as Analytics and the A/B tests pages show them
 * (shared by server and browser). Numbers count from the day the test started.
 */
import type { TestResult } from "../services/analytics.server";
import { byVariant, sureness, verdict, ZERO, type StatDay, type StatTotals, type Verdict } from "./stats";

export interface BundleTestArm {
  /** "main", a variant id, or "holdout" (no bundle). */
  id: string;
  name: string;
  letter: string;
  share: number;
  /** What differs from the main offer, in words. */
  changes: string[];
}

export interface BundleTestInfo {
  id: string;
  code: string;
  name: string;
  /** "paused": the test is on, but the bundle isn't live. */
  status: "running" | "paused" | "ended";
  startedAt: string;
  /** Every day of the test up to today (or up to its last day). */
  days: string[];
  arms: BundleTestArm[];
  daily: StatDay[];
  /** The version the merchant kept for everyone ("main" or a variant id). */
  winner?: string;
}

export type BundleTone = "win" | "lose" | "wait" | "even";
const TONE: Record<Verdict["tone"], BundleTone> = { success: "win", critical: "lose", info: "wait", neutral: "even" };

export interface BundleArmResult extends BundleTestArm {
  totals: StatTotals;
  /** Orders per shopper who saw it, 0..1. */
  rate: number;
  /** Revenue per shopper who saw it, minor units. */
  perVisitor: number;
  /** Against the main offer; null for the main offer and "no bundle". */
  verdict: (Verdict & { tone2: BundleTone }) | null;
}

export interface BundleTestSummary {
  arms: BundleArmResult[];
  tone: BundleTone;
  label: string;
  text: string;
  visitors: number;
}

export function summarize(test: BundleTestInfo): BundleTestSummary {
  const totals = byVariant(test.daily);
  const main = totals.main ?? ZERO;
  const arms = test.arms.map((arm): BundleArmResult => {
    const own = totals[arm.id] ?? ZERO;
    const said = arm.id === "main" || arm.id === "holdout" ? null : verdict(main, own, arm.name);
    return {
      ...arm,
      totals: own,
      rate: own.views ? Math.min(1, own.orders / own.views) : 0,
      perVisitor: own.views ? own.revenue / own.views : 0,
      verdict: said && { ...said, tone2: TONE[said.tone] },
    };
  });
  const visitors = arms.reduce((all, arm) => all + arm.totals.views, 0);
  const rivals = arms.filter((arm) => arm.verdict);
  const wins = test.status === "ended" ? "won" : "is winning";
  const winner = rivals.filter((arm) => arm.verdict!.tone2 === "win").sort((a, b) => b.perVisitor - a.perVisitor)[0];
  if (winner) return { arms, visitors, tone: "win", label: `${winner.name} ${wins}`, text: winner.verdict!.text };
  if (rivals.length && rivals.every((arm) => arm.verdict!.tone2 === "lose"))
    return { arms, visitors, tone: "win", label: `Main offer ${wins}`, text: rivals[0].verdict!.text };
  const early = rivals.find((arm) => arm.verdict!.tone2 === "wait");
  if (early) return { arms, visitors, tone: "wait", label: "Too early", text: early.verdict!.text };
  const even = rivals.find((arm) => arm.verdict!.tone2 === "even");
  if (even) return { arms, visitors, tone: "even", label: "No clear difference", text: even.verdict!.text };
  return {
    arms,
    visitors,
    tone: "wait",
    label: "No second version",
    text: "This test only hides the bundle from some shoppers. Add a second version to compare two offers.",
  };
}

/** One version against the main offer, in the shape the day-by-day chart draws. */
export function asTestResult(test: BundleTestInfo, armId: string): TestResult {
  const totals = byVariant(test.daily);
  const arm = totals[armId] ?? ZERO;
  const main = totals.main ?? ZERO;
  const rate = (one: StatTotals) => (one.views ? Math.min(1, one.orders / one.views) : 0);
  const byDay = new Map(test.days.map((day) => [day, { day, showV: 0, showO: 0, holdV: 0, holdO: 0 }]));
  for (const row of test.daily) {
    const day = byDay.get(row.day);
    if (!day) continue;
    if (row.variant === armId) {
      day.showV += row.views;
      day.showO += row.orders;
    } else if (row.variant === "main") {
      day.holdV += row.views;
      day.holdO += row.orders;
    }
  }
  return {
    status: "no_difference",
    showVisitors: arm.views,
    holdVisitors: main.views,
    showConversion: rate(arm),
    holdConversion: rate(main),
    lift: rate(main) ? rate(arm) / rate(main) - 1 : null,
    confidence: sureness(main, arm),
    startedAt: test.startedAt,
    split: test.arms.find((one) => one.id === armId)?.share ?? 50,
    device: "all",
    daily: [...byDay.values()],
  };
}

/** The days a test covers: from its start to today, or to the last day another version was shown. */
export function testDays(startedAt: string, daily: StatDay[], ended: boolean, today = new Date()): string[] {
  const start = startedAt.slice(0, 10);
  let end = today.toISOString().slice(0, 10);
  if (ended) end = daily.filter((row) => row.variant !== "main" && row.day >= start).reduce((last, row) => (row.day > last ? row.day : last), start);
  const out: string[] = [];
  for (let at = Date.parse(`${start}T00:00:00Z`); at <= Date.parse(`${end}T00:00:00Z`) && out.length < 366; at += 864e5)
    out.push(new Date(at).toISOString().slice(0, 10));
  return out;
}
