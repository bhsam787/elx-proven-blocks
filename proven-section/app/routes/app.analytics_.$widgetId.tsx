import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, useLoaderData, useNavigate, useNavigation, useRouteError, useSearchParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import {
  getAnalyticsSummary,
  getBeforeAfter,
  isRange,
  sampleAnalyticsSummary,
  sampleBeforeAfter,
  type AnalyticsSummary,
  type BeforeAfter,
  type Range,
  type WidgetStats,
} from "../services/analytics.server";
import { findSection } from "../sections/catalog";
import {
  GLOSSARY,
  Kpi,
  KpiGrid,
  RANGES,
  Tip,
  TrendChart,
  VERDICT_TONE,
  useFieldEvent,
  type Health,
  compareStore,
  dayLabel,
  healthOf,
  metricsOf,
  money,
  num,
  percent,
  timesLabel,
  verdictOf,
} from "../components/analytics-ui";

/** One section's full story: funnel, daily chart, before vs after. */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const widget = shop.widgets.find((w) => w.id === params.widgetId);
  if (!widget) throw new Response("Section not found", { status: 404 });
  const search = new URL(request.url).searchParams;
  const raw = search.get("range");
  const range: Range = isRange(raw) ? raw : "30d";
  const section = findSection(widget.type);
  const info = {
    id: widget.id,
    code: widget.code,
    name: widget.name,
    type: widget.type,
    sectionName: section?.name ?? widget.type,
    icon: section?.icon ?? "layers",
  };

  let summary: AnalyticsSummary | null = null;
  try {
    summary = await getAnalyticsSummary(shop.id, range);
  } catch (error) {
    console.error(`Section analytics failed for ${session.shop}`, error);
  }
  // Example data is on by default (for now); ?example=0 shows the real numbers.
  const example = search.get("example") !== "0";
  let beforeAfter: BeforeAfter | null = null;
  if (example) {
    summary = sampleAnalyticsSummary(range, [info]);
    beforeAfter = sampleBeforeAfter(widget.code, summary.widgets[0]?.firstSeen);
  } else if (summary) {
    beforeAfter = await getBeforeAfter(shop.id, widget.code).catch(() => null);
  }
  const stats = summary?.widgets.find((w) => w.id === widget.id) ?? null;
  return {
    range,
    example,
    info,
    stats,
    summary,
    beforeAfter,
    isTop: !!stats && stats.totals.revenue > 0 && !!summary && summary.widgets.every((w) => w.totals.revenue <= stats.totals.revenue),
  };
};

export default function SectionAnalytics() {
  const { range, example, info, stats, summary, beforeAfter, isTop } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const loading = navigation.state === "loading";
  const days = RANGES.find((item) => item.id === range)?.days ?? 30;
  const href = (next: Record<string, string | null>) => {
    const search = new URLSearchParams(params);
    Object.entries(next).forEach(([key, value]) => (value === null ? search.delete(key) : search.set(key, value)));
    const query = search.toString();
    return `/app/analytics/${info.id}${query ? `?${query}` : ""}`;
  };
  const rangeRef = useFieldEvent<HTMLElementTagNameMap["s-select"]>(
    "change",
    (element) => navigate(href({ range: element.value === "30d" ? null : element.value }), { preventScrollReset: true }),
    (element) => {
      if (element.value !== range) element.value = range;
    },
  );

  return (
    <s-page heading={info.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/analytics">
        Analytics
      </s-link>
      <s-button slot="primary-action" variant="primary" href={`/app/widgets/${info.id}`}>
        Edit section
      </s-button>
      <div className={`pv-pa${loading ? " is-loading" : ""}`} aria-busy={loading}>
        <s-section accessibilityLabel="Section and period">
          <s-grid gridTemplateColumns="minmax(0, 1fr) auto" gap="base" alignItems="center">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text color="subdued">{info.sectionName}</s-text>
              <s-badge>{info.code}</s-badge>
            </s-stack>
            <s-stack direction="inline" gap="base" alignItems="center">
              {loading && <s-spinner size="base" accessibilityLabel="Loading" />}
              <s-box inlineSize="150px">
                <s-select ref={rangeRef} label="Period" labelAccessibilityVisibility="exclusive" icon="calendar" value={range}>
                  {RANGES.map((item) => (
                    <s-option key={item.id} value={item.id}>
                      {`Last ${item.label}`}
                    </s-option>
                  ))}
                </s-select>
              </s-box>
            </s-stack>
          </s-grid>
        </s-section>

        {example && (
          <s-banner tone="info" heading="Example data">
            You&apos;re looking at example data. Real numbers appear as soon as shoppers see this section.
          </s-banner>
        )}

        {!stats || !summary ? (
          <s-banner tone="critical" heading="These numbers couldn't load">
            Reload the page in a minute; your data is safe.
          </s-banner>
        ) : (
          <Detail
            stats={stats}
            summary={summary}
            beforeAfter={beforeAfter}
            days={days}
            isTop={isTop}
            example={example}
          />
        )}
      </div>
    </s-page>
  );
}

const HEALTH_BANNER: Record<Health["tone"], "success" | "info" | "warning"> = {
  win: "success",
  good: "success",
  wait: "info",
  warn: "warning",
  off: "info",
};

function Detail({
  stats,
  summary,
  beforeAfter,
  days,
  isTop,
  example,
}: {
  stats: WidgetStats;
  summary: AnalyticsSummary;
  beforeAfter: BeforeAfter | null;
  days: number;
  isTop: boolean;
  example: boolean;
}) {
  const { currency } = summary;
  const compare = compareStore(summary.store);
  const m = metricsOf(stats, compare.unseenConv);
  const health = healthOf(stats, m, isTop);
  const t = stats.totals;
  const p = stats.previous;
  const verdict = verdictOf(stats.test);
  const testing = stats.test.status !== "off";

  return (
    <>
      <s-banner tone={HEALTH_BANNER[health.tone]} heading={health.label}>
        {health.tip}
        {stats.firstSeen ? ` Live since ${dayLabel(stats.firstSeen)}.` : ""}
      </s-banner>

      <s-section heading="Results" accessibilityLabel={`Results, last ${days} days`}>
        <KpiGrid>
          <Kpi label="Shoppers who saw it" hint="Once per shopper a day" tip={GLOSSARY.saw} value={t.views} previous={p.views} format={num} days={days} />
          <Kpi
            label="Revenue"
            hint={`${num(t.orders)} ${t.orders === 1 ? "order" : "orders"} from those shoppers`}
            tip={GLOSSARY.revenue}
            value={t.revenue}
            previous={p.revenue}
            format={(n) => money(n, currency)}
            days={days}
          />
          <Kpi
            label="Bought something"
            hint={m.times !== null ? `${timesLabel(m.times)} as often as shoppers without ELX` : "Share of viewers who ordered"}
            tip={GLOSSARY.conversion}
            value={(m.conversion ?? 0) * 100}
            previous={p.views ? (p.orders / p.views) * 100 : 0}
            format={(n) => `${n.toFixed(1)}%`}
            days={days}
          />
          <Kpi
            label="Revenue per visitor"
            hint={m.aov !== null ? `${money(m.aov, currency)} average order` : "Money per shopper who saw it"}
            tip={GLOSSARY.rpv}
            value={m.rpv ?? 0}
            previous={p.views ? p.revenue / p.views : 0}
            format={(n) => money(n, currency, true)}
            days={days}
          />
        </KpiGrid>
      </s-section>

      <s-query-container><s-grid gridTemplateColumns="@container (inline-size <= 760px) 1fr, 1fr 1fr" gap="base">
        <Funnel stats={stats} />
        <BeforeAfterCard data={beforeAfter} currency={currency} example={example} />
      </s-grid></s-query-container>

      <s-section heading={`Revenue and orders from shoppers who saw ${stats.name}`}>
        <s-stack gap="base">
          <s-text color="subdued">Day by day</s-text>
          <TrendChart
            series={stats.series}
            markers={[]}
            currency={currency}
            rangeDays={days}
            subject={`orders where the shopper saw ${stats.name}`}
          />
        </s-stack>
      </s-section>

      <s-section accessibilityLabel="A/B test">
        <s-query-container><s-grid
          gridTemplateColumns="@container (inline-size <= 560px) 1fr, auto 1fr auto"
          gap="base"
          alignItems="center"
        >
          <s-icon type="split" />
          <s-stack gap="small-100">
            {testing ? (
              <>
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-heading>A/B test</s-heading>
                  <s-badge tone={VERDICT_TONE[verdict.tone]}>{verdict.label}</s-badge>
                </s-stack>
                <s-text color="subdued">{verdict.text}</s-text>
              </>
            ) : (
              <>
                <s-heading>Want proof? Run an A/B test on {stats.name}.</s-heading>
                <s-text color="subdued">
                  The numbers above compare shoppers who saw it with shoppers who didn&apos;t. A test hides it from some
                  shoppers at random, so you know the section itself made the difference.
                </s-text>
              </>
            )}
          </s-stack>
          <s-button href={`/app/ab-tests?focus=${stats.id}`} icon="arrow-right">
            {testing ? "Manage test" : "Start a test"}
          </s-button>
        </s-grid></s-query-container>
      </s-section>
    </>
  );
}

function Funnel({ stats }: { stats: WidgetStats }) {
  const t = stats.totals;
  const steps = [
    { label: "Saw it", value: t.views, tip: GLOSSARY.saw },
    { label: "Used it", value: t.interactions, tip: GLOSSARY.used },
    { label: "Added to cart", value: t.addToCarts, tip: GLOSSARY.addToCarts },
    { label: "Ordered", value: t.orders, tip: GLOSSARY.orders },
  ];
  const top = Math.max(1, t.views);
  return (
    <s-section heading="From seeing it to buying">
      <s-stack gap="base">
        <s-text color="subdued">Shopper journey</s-text>
        <ol className="pv-pa-funnel">
          {steps.map((step, index) => {
            const share = step.value / top;
            return (
              <li key={step.label}>
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-text>{step.label}</s-text>
                  <Tip text={step.tip} label={step.label} />
                </s-stack>
                <span className="pv-pa-pair__track">
                  <i className="is-main" style={{ width: `${Math.max(step.value ? 1.5 : 0, share * 100)}%` }} />
                </span>
                <s-stack gap="none" alignItems="end">
                  <s-text type="strong">{num(step.value)}</s-text>
                  {index > 0 && <s-text color="subdued">{t.views ? percent(share, 1) : "—"}</s-text>}
                </s-stack>
              </li>
            );
          })}
        </ol>
        <s-text color="subdued">
          Some sections have nothing to click or add, so &quot;Used it&quot; and &quot;Added to cart&quot; can be zero.
          Orders count shoppers who bought within 7 days.
        </s-text>
      </s-stack>
    </s-section>
  );
}

function BeforeAfterCard({ data, currency, example }: { data: BeforeAfter | null; currency: string; example: boolean }) {
  const ready = data?.status === "ready";
  const conv = (side: BeforeAfter["before"]) => (side.visitors ? side.orders / side.visitors : 0);
  const rpv = (side: BeforeAfter["before"]) => (side.visitors ? side.revenue / side.visitors : 0);
  const rows =
    ready && data
      ? [
          { label: "Bought something", tip: GLOSSARY.conversion, before: conv(data.before), after: conv(data.after), format: (n: number) => percent(n, 2) },
          { label: "Revenue per visitor", tip: GLOSSARY.rpv, before: rpv(data.before), after: rpv(data.after), format: (n: number) => money(n, currency, true) },
        ]
      : [];
  return (
    <s-section heading="Your whole store, before and since it went live">
      <s-stack gap="base">
        {ready && data ? (
          <>
            <s-text color="subdued">
              {`Before vs after: ${data.beforeDays} days before ${data.firstSeen ? dayLabel(data.firstSeen) : "launch"} vs ${data.afterDays} days since.`}
            </s-text>
            {rows.map((row) => {
              const delta = row.before ? row.after / row.before - 1 : null;
              const top = Math.max(row.before, row.after, 1e-9);
              return (
                <s-box key={row.label} border="base" borderRadius="base" padding="base">
                  <s-stack gap="small-200">
                    <s-grid gridTemplateColumns="minmax(0, 1fr) auto" gap="small-200" alignItems="center">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-text type="strong">{row.label}</s-text>
                        <Tip text={row.tip} label={row.label} />
                      </s-stack>
                      {delta !== null && Math.abs(delta) >= 0.005 ? (
                        <s-badge tone={delta > 0 ? "success" : "critical"}>
                          {`${delta > 0 ? "+" : "−"}${percent(Math.abs(delta))}`}
                        </s-badge>
                      ) : (
                        <span />
                      )}
                    </s-grid>
                    <div className="pv-pa-pair">
                      <s-text color="subdued">Before</s-text>
                      <span className="pv-pa-pair__track">
                        <i style={{ width: `${(row.before / top) * 100}%` }} />
                      </span>
                      <s-text color="subdued">{row.format(row.before)}</s-text>
                      <s-text color="subdued">Since</s-text>
                      <span className="pv-pa-pair__track">
                        <i className="is-main" style={{ width: `${(row.after / top) * 100}%` }} />
                      </span>
                      <s-text type="strong">{row.format(row.after)}</s-text>
                    </div>
                  </s-stack>
                </s-box>
              );
            })}
            <s-text color="subdued">
              Seasons, sales and ads move these numbers too, so treat this as a hint. An A/B test gives proof.
            </s-text>
          </>
        ) : (
          <s-box padding="base" background="subdued" borderRadius="base">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-icon type="clock" color="subdued" />
              <s-text color="subdued">
                {example
                  ? "Not enough history yet."
                  : !data?.firstSeen
                    ? "This section hasn't been seen by a shopper yet."
                    : `Not enough history yet: we need at least 7 days of visitor counts before and after it went live (now ${data.beforeDays} before, ${data.afterDays} after).`}
              </s-text>
            </s-stack>
          </s-box>
        )}
      </s-stack>
    </s-section>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404)
    return (
      <s-page heading="Section not found">
        <s-banner tone="warning" heading="This section doesn't exist anymore">
          It may have been deleted. <s-link href="/app/analytics">Back to Analytics</s-link>
        </s-banner>
      </s-page>
    );
  if (isRouteErrorResponse(error) || error instanceof Response) return boundary.error(error);
  return (
    <s-page heading="Section analytics">
      <s-banner tone="critical" heading="These numbers couldn't load">
        Something went wrong while building this page. Reload in a minute; your data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
