/** Analytics: how the bundle did (7 / 30 / 90 days), funnel and daily chart. */
import { Kpi, KpiGrid, TrendChart } from "../components/analytics-ui";
import { Segmented } from "../widgets/SettingsForm";
import { byDay, sum, type StatDay } from "./stats";

export function AnalyticsTab({ days, onDays, stats, loading, currency, format, published }: {
  days: number;
  onDays: (days: number) => void;
  stats: StatDay[] | null;
  loading: boolean;
  currency: string;
  format: (minor: number) => string;
  published: boolean;
}) {
  const totals = sum(stats ?? []);
  const series = byDay(stats ?? [], days).map((day) => ({ day: day.day, views: day.views, orders: day.orders, revenue: day.revenue / 100 }));
  const count = (value: number) => Math.round(value).toLocaleString("en-US");
  // Days counted before adds were per visitor can pass 100% (one visitor adding twice): no rate then.
  const rate = (part: number, whole: number) => (whole && part <= whole ? `${((part / whole) * 100).toFixed(1)}%` : "–");
  return (
    <>
      <s-section heading="Performance">
        <s-stack gap="base">
          <Segmented
            label="Range"
            value={String(days)}
            onValue={(value) => onDays(Number(value))}
            options={[
              { value: "7", label: "7 days" },
              { value: "30", label: "30 days" },
              { value: "90", label: "90 days" },
            ]}
          />
          {!published && <s-banner tone="info">Numbers start once the bundle is published and shoppers see it.</s-banner>}
          {loading && !stats ? (
            <s-text color="subdued">Loading…</s-text>
          ) : (
            <>
              <KpiGrid columns={3}>
                <Kpi label="Views" hint="Shoppers who saw the bundle" value={totals.views} format={count} days={days} />
                <Kpi label="Selections" hint="Picked a tier or item" value={totals.selects} format={count} days={days} />
                <Kpi label="Added to cart" hint={totals.views && totals.adds <= totals.views ? `${rate(totals.adds, totals.views)} of views` : "Visitors who added it"} value={totals.adds} format={count} days={days} />
                <Kpi label="Orders" hint="With the bundle in them" value={totals.orders} format={count} days={days} />
                <Kpi label="Bundle revenue" hint="From orders with the bundle" value={totals.revenue} format={(value) => format(value)} days={days} />
                <Kpi label="Conversion" hint="Orders ÷ views" value={totals.views ? totals.orders / totals.views : 0} format={(value) => `${(value * 100).toFixed(1)}%`} days={days} />
              </KpiGrid>
              <TrendChart series={series} markers={[]} currency={currency} rangeDays={days} subject="orders with this bundle" />
            </>
          )}
        </s-stack>
      </s-section>
      <s-section heading="Funnel">
        <div className="pvb-funnel">
          {[
            { label: "Saw it", value: totals.views },
            { label: "Picked an option", value: totals.selects },
            { label: "Added to cart", value: totals.adds },
            { label: "Ordered", value: totals.orders },
          ].map((step) => (
            <div key={step.label} className="pvb-funnel__step">
              <span className="pvb-funnel__bar" style={{ width: `${totals.views ? Math.min(100, Math.max(2, (step.value / totals.views) * 100)) : 2}%` }} />
              <span className="pvb-funnel__label">{step.label}</span>
              <span className="pvb-funnel__value">
                {count(step.value)} <s-text color="subdued">{rate(step.value, totals.views)}</s-text>
              </span>
            </div>
          ))}
        </div>
        <s-text color="subdued">Revenue counts orders that contain this bundle. For proof that the bundle itself made the difference, run an A/B test with a holdout.</s-text>
      </s-section>
    </>
  );
}
