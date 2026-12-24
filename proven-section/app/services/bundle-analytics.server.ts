import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { DailyPoint } from "./analytics.server";
import type { BundleKind } from "../../packages/bundle-core/src/types";
import { byDay, sum, type StatTotals } from "../bundles/stats";
import { previewPool } from "../bundles/products.server";
import { bundleStats, listBundles } from "./bundles.server";

export interface BundleNumbers {
  id: string;
  code: string;
  name: string;
  kind: BundleKind;
  status: string;
  /** This period and the one before it; revenue in minor units. */
  totals: StatTotals;
  previous: StatTotals;
  /** One point per day; revenue in major units, for the charts. */
  series: DailyPoint[];
}
export interface BundleAnalyticsData {
  bundles: BundleNumbers[];
  currency: string;
}

/** Every bundle's numbers for the last `days` days (Analytics → Bundles). */
export async function bundleAnalytics(admin: AdminApiContext, shop: string, shopId: string, days: number, onlyId?: string): Promise<BundleAnalyticsData> {
  const [rows, stats, { currency }] = await Promise.all([
    listBundles(shopId),
    bundleStats(shopId, { bundleIds: onlyId ? [onlyId] : undefined, days: days * 2 }),
    previewPool(admin, shop),
  ]);
  const bundles = rows
    .filter((row) => !onlyId || row.id === onlyId)
    .map(({ id, code, name, kind, status }): BundleNumbers => {
      const all = byDay(stats[id]?.daily ?? [], days * 2);
      const now = all.slice(-days);
      return {
        id,
        code,
        name,
        kind,
        status,
        totals: sum(now),
        previous: sum(all.slice(0, -days)),
        series: now.map((day) => ({ day: day.day, views: day.views, orders: day.orders, revenue: day.revenue / 100 })),
      };
    })
    .sort((a, b) => b.totals.revenue - a.totals.revenue || b.totals.views - a.totals.views);
  return { bundles, currency };
}
