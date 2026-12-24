/** Bundle stats as the admin shows them (from `bundleStats`, money in minor units). */
import { SURE_ENOUGH, sureLabel } from "../services/analytics-stats";

export interface StatDay {
  day: string;
  variant: string;
  views: number;
  selects: number;
  adds: number;
  orders: number;
  revenue: number;
}

export interface StatTotals {
  views: number;
  selects: number;
  adds: number;
  orders: number;
  revenue: number;
}

export interface BundleStatsData {
  daily: StatDay[];
  totals?: Partial<StatTotals>;
}

export const ZERO: StatTotals = { views: 0, selects: 0, adds: 0, orders: 0, revenue: 0 };

const add = (a: StatTotals, b: Partial<StatTotals>): StatTotals => ({
  views: a.views + (b.views || 0),
  selects: a.selects + (b.selects || 0),
  adds: a.adds + (b.adds || 0),
  orders: a.orders + (b.orders || 0),
  revenue: a.revenue + (b.revenue || 0),
});

export const sum = (days: Partial<StatTotals>[]): StatTotals => days.reduce<StatTotals>((total, day) => add(total, day), { ...ZERO });

/** One row per day of the range (missing days = 0), all variants added up. */
export function byDay(days: StatDay[], range: number, today = new Date()): (StatTotals & { day: string })[] {
  const map = new Map<string, StatTotals>();
  for (const day of days) map.set(day.day, add(map.get(day.day) ?? ZERO, day));
  const out: (StatTotals & { day: string })[] = [];
  for (let i = range - 1; i >= 0; i--) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const key = date.toISOString().slice(0, 10);
    out.push({ day: key, ...(map.get(key) ?? ZERO) });
  }
  return out;
}

export function byVariant(days: StatDay[]): Record<string, StatTotals> {
  const out: Record<string, StatTotals> = {};
  for (const day of days) {
    const key = day.variant || "main";
    out[key] = add(out[key] ?? ZERO, day);
  }
  return out;
}

/** Normal CDF (Abramowitz–Stegun). */
function phi(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/** How sure we are that b's order rate differs from a's (two-proportion z-test, 0–1). */
export function sureness(a: StatTotals, b: StatTotals): number {
  if (!a.views || !b.views) return 0;
  const p1 = a.orders / a.views;
  const p2 = b.orders / b.views;
  const pooled = (a.orders + b.orders) / (a.views + b.views);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.views + 1 / b.views));
  if (!se) return 0;
  return Math.abs(2 * phi(Math.abs((p2 - p1) / se)) - 1);
}

export const MIN_VIEWS = 300;
export const MIN_ORDERS = 20;

export type Verdict = { tone: "success" | "critical" | "info" | "neutral"; label: string; text: string };

/** Plain words for variant b against the main offer a. */
export function verdict(a: StatTotals, b: StatTotals, name: string): Verdict {
  if (a.views < MIN_VIEWS || b.views < MIN_VIEWS || a.orders + b.orders < MIN_ORDERS)
    return {
      tone: "info",
      label: "Too early",
      text: `Not enough data yet: we wait for ${MIN_VIEWS} views per offer and ${MIN_ORDERS} orders before calling it.`,
    };
  const rpvA = a.revenue / a.views;
  const rpvB = b.revenue / b.views;
  const lift = rpvA ? (rpvB - rpvA) / rpvA : 0;
  const sure = sureness(a, b);
  // The certainty is about orders, so revenue has to point the same way before we call it.
  const orderLift = b.orders / b.views - a.orders / a.views;
  const surePct = sureLabel(sure);
  const pct = `${Math.abs(lift * 100).toFixed(1)}%`;
  if (sure >= SURE_ENOUGH && lift > 0 && orderLift > 0) return { tone: "success", label: "Winning", text: `${name} earns ${pct} more per visitor, and we're ${surePct} sure it's real.` };
  if (sure >= SURE_ENOUGH && lift < 0 && orderLift < 0) return { tone: "critical", label: "Losing", text: `${name} earns ${pct} less per visitor (${surePct} sure).` };
  if (sure >= SURE_ENOUGH && lift * orderLift < 0)
    return {
      tone: "neutral",
      label: "Mixed result",
      text: `${name} gets ${orderLift > 0 ? "more orders but less" : "fewer orders but more"} revenue per visitor (${pct}). Keep it running, or decide which one matters more to you.`,
    };
  return { tone: "neutral", label: "No clear difference", text: `${name} is ${lift >= 0 ? "up" : "down"} ${pct} per visitor, but that could still be chance (${surePct} sure). Keep it running.` };
}
