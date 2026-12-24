import { money, num } from "../utils/numbers";

/** The last 30 days, in a few numbers (home page). Null: nothing to show yet. */
export interface HomeResults {
  revenue: number;
  orders: number;
  views: number;
  currency: string;
}

/** Home: "Your results", last 30 days (Polaris metrics card), with a link to the analytics page. */
export function ResultsCard({ results }: { results: HomeResults | null }) {
  return (
    <s-section heading="Your results" subheading="Last 30 days">
      <s-button slot="secondary-actions" href="/app/analytics">
        {results ? "Open analytics" : "See an example"}
      </s-button>
      {results ? (
        <s-grid gridTemplateColumns="@container (inline-size <= 400px) 1fr, 1fr auto 1fr auto 1fr" gap="small">
          {[
            { label: "Revenue from orders with ELX sections", value: money(results.revenue, results.currency) },
            { label: "Orders", value: num(results.orders) },
            { label: "Section views", value: num(results.views) },
          ].map((metric, index) => (
            <Metric key={metric.label} {...metric} divider={index > 0} />
          ))}
        </s-grid>
      ) : (
        <s-paragraph color="subdued">
          As soon as shoppers see your sections, you&apos;ll see their views, orders and revenue here.
        </s-paragraph>
      )}
    </s-section>
  );
}

function Metric({ label, value, divider }: { label: string; value: string; divider: boolean }) {
  return (
    <>
      {divider && <s-divider direction="block" />}
      <s-clickable href="/app/analytics" paddingBlock="small-400" paddingInline="small-100" borderRadius="base">
        <s-grid gap="small-300">
          <s-heading>{label}</s-heading>
          <s-text>{value}</s-text>
        </s-grid>
      </s-clickable>
    </>
  );
}
