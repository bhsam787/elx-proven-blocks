/** Small helpers the Analytics and A/B test pages share. */
import type { Range, WidgetStats } from "../services/analytics.server";

/**
 * A link to `path` that keeps only our own settings (`keep`) from the current address, changed by `next`
 * (null = leave out). Shopify's parameters (id_token, hmac, session…) stay out of our links.
 */
export function linkKeeping(path: string, params: URLSearchParams, keep: string[], next: Record<string, string | null> = {}) {
  const query = new URLSearchParams();
  for (const key of new Set([...keep, ...Object.keys(next)])) {
    const value = key in next ? next[key] : params.get(key);
    if (value !== null) query.set(key, value);
  }
  return `${path}${query.size ? `?${query}` : ""}`;
}

/** The sections without the day-by-day numbers a page doesn't show: with 90 days they are most of the page's data. */
export const withoutDays = (widgets: WidgetStats[], keep: { series?: boolean; test?: boolean } = {}): WidgetStats[] =>
  widgets.map((widget) => ({
    ...widget,
    // A trend line is only drawn for sections with revenue.
    series: keep.series && widget.totals.revenue > 0 ? widget.series : [],
    test: { ...widget.test, daily: keep.test ? widget.test.daily : [] },
  }));

const utcDay = (time: number) => Math.floor(time / 864e5);

/** The shortest period that has every day of a test (days are counted in UTC, the start day included). */
export function rangeOfTest(startedAt: Date, now = Date.now()): Range {
  const days = utcDay(now) - utcDay(startedAt.getTime()) + 1;
  return days <= 7 ? "7d" : days <= 30 ? "30d" : "90d";
}

/** "3 days running": at least 1. */
export const daysRunning = (startedAt: string) => Math.max(1, Math.round((Date.now() - new Date(startedAt).getTime()) / 864e5));
