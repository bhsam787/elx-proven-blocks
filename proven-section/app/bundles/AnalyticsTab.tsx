/** Analytics tab of the bundle editor: the last 30 days at a glance; the full numbers live in Analytics. */
import { Kpi, KpiGrid } from "../components/analytics-ui";
import { sum, type StatDay } from "./stats";

export const GLANCE_DAYS = 30;

export function AnalyticsTab({ bundleId, stats, failed, format, published }: {
  bundleId: string;
  stats: StatDay[] | null;
  failed: boolean;
  format: (minor: number) => string;
  published: boolean;
}) {
  const totals = sum(stats ?? []);
  const count = (value: number) => Math.round(value).toLocaleString("en-US");
  return (
    <s-section heading={`Last ${GLANCE_DAYS} days`}>
      <s-stack gap="base">
        {!published && <s-banner tone="info">Numbers start once the bundle is published and shoppers see it.</s-banner>}
        {failed ? (
          <s-banner tone="critical">The numbers couldn&apos;t load. Try again in a moment.</s-banner>
        ) : !stats ? (
          <s-text color="subdued">Loading…</s-text>
        ) : (
          <KpiGrid columns={4}>
            <Kpi label="Views" hint="Shoppers who saw it" value={totals.views} format={count} days={GLANCE_DAYS} />
            <Kpi label="Added to cart" hint="Shoppers who added it" value={totals.adds} format={count} days={GLANCE_DAYS} />
            <Kpi label="Orders" hint="With the bundle in them" value={totals.orders} format={count} days={GLANCE_DAYS} />
            <Kpi label="Revenue" hint="Paid for the bundle" value={totals.revenue} format={format} days={GLANCE_DAYS} />
          </KpiGrid>
        )}
        <s-paragraph color="subdued">The shopper journey, daily chart and other periods are in Analytics, next to your other bundles.</s-paragraph>
        <s-stack direction="inline">
          <s-button icon="chart-line" href={`/app/analytics/bundle/${bundleId}`}>
            See full analytics
          </s-button>
        </s-stack>
      </s-stack>
    </s-section>
  );
}
