import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  isRouteErrorResponse,
  useLoaderData,
  useNavigate,
  useNavigation,
  useRouteError,
  useSearchParams,
} from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import {
  getAnalyticsSummary,
  isRange,
  sampleAnalyticsSummary,
  type AnalyticsSummary,
  type Range,
  type WidgetStats,
} from "../services/analytics.server";
import { findSection } from "../sections/catalog";
import { MetricExplainer, SORT_EVENT } from "../components/MetricExplainer";
import { Pager } from "../components/Pager";
import { ElxBotStage, type ElxBotLine } from "../components/ElxBot";
import {
  GLOSSARY,
  HEALTH_TONE,
  Kpi,
  KpiGrid,
  RANGES,
  Sparkline,
  Tip,
  TestTrendChart,
  TrendChart,
  VERDICT_TONE,
  change,
  dayLabel,
  compareStore,
  healthOf,
  statusOf,
  verdictOf,
  MIN_VISITORS,
  insightsOf,
  metricsOf,
  money,
  num,
  percent,
  timesLabel,
  useFieldEvent,
  type Insight,
  type StoreCompare,
} from "../components/analytics-ui";
import { ALL } from "../components/useFieldValue";

/**
 * Always-on section performance: no test needed. Every placed section is
 * counted by the web pixel. Comparisons are "shoppers who saw it vs didn't",
 * never proof of cause; that's what the A/B tests page is for.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const params = new URL(request.url).searchParams;
  const raw = params.get("range");
  const range: Range = isRange(raw) ? raw : "30d";
  const view: "performance" | "tests" =
    params.get("view") === "tests" ? "tests" : "performance";
  const infos = shop.widgets.map((widget) => {
    const section = findSection(widget.type);
    return {
      id: widget.id,
      code: widget.code,
      name: widget.name,
      type: widget.type,
      sectionName: section?.name ?? widget.type,
      icon: section?.icon ?? "layers",
    };
  });
  let summary: AnalyticsSummary | null = null;
  let failed = false;
  try {
    summary = await getAnalyticsSummary(shop.id, range);
  } catch (error) {
    console.error(`Analytics failed for ${session.shop}`, error);
    failed = true;
  }
  const hasData = !!summary?.hasData;
  // Labelled example data is on by default (for now); ?example=0 shows the real numbers.
  const example = params.get("example") !== "0";
  return {
    range,
    view,
    hasData,
    failed,
    example,
    widgetCount: infos.length,
    pixel: summary?.pixel ?? "active",
    summary: example ? sampleAnalyticsSummary(range, infos) : summary,
  };
};

/* ---------- Bot ---------- */

function botLines(
  summary: AnalyticsSummary,
  days: number,
  compare: StoreCompare,
  top?: WidgetStats,
): ElxBotLine[] {
  const { totals, previous, currency } = summary;
  if (totals.views === 0)
    return [
      {
        text: "No numbers yet. As soon as shoppers see your sections, I'll tell you how they're doing.",
        pose: "think",
      },
      {
        text: "Tip: add a section to your theme, then come back in a day or two.",
        pose: "point",
      },
    ];
  const lines: ElxBotLine[] = [
    {
      text: `In the last ${days} days, shoppers saw your ELX sections ${num(totals.views)} times.`,
      pose: "wave",
    },
  ];
  if (totals.orders > 0)
    lines.push({
      text: `Those shoppers placed ${num(totals.orders)} orders worth ${money(totals.revenue, currency)}.`,
      pose: "celebrate",
    });
  if (compare.times !== null && compare.times > 1.05)
    lines.push({
      text: `They bought ${timesLabel(compare.times)} as often as shoppers who didn't see one!`,
      pose: "cheer",
    });
  const delta = change(totals.revenue, previous.revenue);
  if (delta !== null && delta > 0.005)
    lines.push({
      text: `That's ${percent(delta)} more revenue than the ${days} days before.`,
      pose: "dance",
    });
  if (top && top.totals.revenue > 0)
    lines.push({
      text: `${top.name} is your top earner: ${money(top.totals.revenue, currency)}.`,
      pose: "point",
    });
  lines.push({
    text: "Want proof a section causes it? Run an A/B test and I'll keep score.",
    pose: "think",
  });
  return lines;
}

/* ---------- Page ---------- */

export default function Analytics() {
  const { range, view, failed, example, summary, pixel, widgetCount } =
    useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const loading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/app/analytics";
  const days = RANGES.find((item) => item.id === range)?.days ?? 30;

  const href = (next: Record<string, string | null>) => {
    const search = new URLSearchParams(params);
    Object.entries(next).forEach(([key, value]) =>
      value === null ? search.delete(key) : search.set(key, value),
    );
    const query = search.toString();
    return `/app/analytics${query ? `?${query}` : ""}`;
  };
  const go = (next: Record<string, string | null>) =>
    navigate(href(next), { preventScrollReset: true });

  return (
    <s-page heading="Analytics" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/ab-tests">
        A/B tests
      </s-button>
      <div
        className={`pv-pa${loading ? " is-loading" : ""}`}
        aria-busy={loading}
      >
        <Toolbar
          view={view}
          summary={summary}
          example={example}
          range={range}
          loading={loading}
          go={go}
        />

        {failed && (
          <s-banner tone="critical" heading="Your numbers couldn't load">
            Something went wrong on our side. Reload the page in a minute; your
            data is safe.
          </s-banner>
        )}
        {example && (
          <s-banner tone="info" heading="Example data">
            You&apos;re looking at example data. Real numbers appear as soon as
            shoppers see your sections. Switch &quot;Example data&quot; off to
            see your own.
          </s-banner>
        )}
        {!example && pixel !== "active" && !failed && (
          <s-banner
            tone="warning"
            heading={
              pixel === "missing"
                ? "Tracking isn't set up yet"
                : "Tracking stopped working"
            }
          >
            {pixel === "missing"
              ? "Open the app once more to finish setup. Until then we can't count views or orders."
              : "We couldn't receive data from your store recently. Open the app once more to repair it. Still stuck? Write to us from the Help page."}
          </s-banner>
        )}

        {summary && (!failed || example) ? (
          view === "tests" ? (
            <TestsDashboard summary={summary} days={days} example={example} />
          ) : (
            <Dashboard
              summary={summary}
              days={days}
              example={example}
              widgetCount={widgetCount}
            />
          )
        ) : (
          !failed && <EmptyState />
        )}

        {view === "performance" && <MetricExplainer />}
      </div>
    </s-page>
  );
}

/** View switch (performance | tests), "Example data" and the period. */
function Toolbar({
  view,
  summary,
  example,
  range,
  loading,
  go,
}: {
  view: "performance" | "tests";
  summary: AnalyticsSummary | null;
  example: boolean;
  range: Range;
  loading: boolean;
  go: (next: Record<string, string | null>) => void;
}) {
  const running = summary?.widgets.filter((w) => w.test.status !== "off") ?? [];
  const winners = running.filter((w) => statusOf(w.test) === "winning").length;
  const switchRef = useFieldEvent<HTMLElementTagNameMap["s-switch"]>(
    "change",
    (element) => go({ example: element.checked ? "1" : "0" }),
    (element) => {
      if (element.checked !== example) element.checked = example;
    },
  );
  const rangeRef = useFieldEvent<HTMLElementTagNameMap["s-select"]>(
    "change",
    (element) => go({ range: element.value === "30d" ? null : element.value }),
    (element) => {
      if (element.value !== range) element.value = range;
    },
  );
  return (
    <s-section accessibilityLabel="Analytics view and period">
      <s-query-container><s-grid
        gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr auto"
        gap="base"
        alignItems="center"
      >
        <s-stack gap="small-200">
          <div className="pv-pa-mx__tabs" role="group" aria-label="Analytics view">
            <s-press-button
              icon="chart-line"
              pressed={view === "performance"}
              onClick={() => go({ view: null })}
            >
              Section performance
            </s-press-button>
            <s-press-button
              icon="split"
              pressed={view === "tests"}
              onClick={() => go({ view: "tests" })}
            >
              A/B test results
            </s-press-button>
          </div>
          <s-text color="subdued">
            {view === "tests"
              ? running.length
                ? `${running.length} running · ${winners} ${winners === 1 ? "winner" : "winners"}`
                : "Proof a section causes sales"
              : "Always on · no test needed"}
          </s-text>
        </s-stack>
        <s-stack direction="inline" gap="base" alignItems="center">
          <s-switch ref={switchRef} label="Example data" checked={example} />
          <s-box inlineSize="150px">
            <s-select
              ref={rangeRef}
              label="Period"
              labelAccessibilityVisibility="exclusive"
              icon="calendar"
              value={range}
            >
              {RANGES.map((item) => (
                <s-option key={item.id} value={item.id}>
                  {`Last ${item.label}`}
                </s-option>
              ))}
            </s-select>
          </s-box>
          {loading && <s-spinner size="base" accessibilityLabel="Loading" />}
        </s-stack>
      </s-grid></s-query-container>
    </s-section>
  );
}

function EmptyState() {
  return (
    <s-section accessibilityLabel="No numbers yet">
      <s-stack gap="base" alignItems="center" padding="large">
        <s-icon type="chart-line" color="subdued" />
        <s-heading>Your results will show here</s-heading>
        <s-paragraph color="subdued">
          Once shoppers see your ELX sections, you&apos;ll see how many saw
          them, how many clicked and the orders they placed.
        </s-paragraph>
        <s-button variant="primary" href="/app/widgets" icon="arrow-right">
          Open my sections
        </s-button>
      </s-stack>
    </s-section>
  );
}

function Dashboard({
  summary,
  days,
  example,
  widgetCount,
}: {
  summary: AnalyticsSummary;
  days: number;
  example: boolean;
  widgetCount: number;
}) {
  const { totals, previous, currency, store, previousStore } = summary;
  const compare = compareStore(store);
  const prevCompare = compareStore(previousStore);
  const sorted = useMemo(
    () =>
      [...summary.widgets].sort(
        (a, b) =>
          b.totals.revenue - a.totals.revenue ||
          b.totals.views - a.totals.views,
      ),
    [summary.widgets],
  );
  const used = totals.views
    ? Math.min(1, totals.interactions / totals.views)
    : 0;
  const insights = insightsOf(
    summary.widgets,
    compare,
    totals,
    previous.revenue,
    currency,
    days,
  );
  const [params] = useSearchParams();
  const testsQuery = new URLSearchParams({
    ...Object.fromEntries(params),
    view: "tests",
  }).toString();

  return (
    <>
      <section className="pv-an-hero" aria-labelledby="pv-an-hero-title">
        <div className="pv-an-hero__main">
          <div className="pv-an-hero__copy">
            <span className="pv-hero2__hello">
              <i aria-hidden="true" />
              {example ? "Example · " : ""}Last {days} days
            </span>
            <h2 id="pv-an-hero-title" className="pv-an-hero__title">
              {totals.orders > 0 ? (
                <>
                  Shoppers who saw your sections spent{" "}
                  <span>{money(totals.revenue, currency)}</span>
                </>
              ) : totals.views === 0 ? (
                <>
                  Waiting for your <span>first shoppers</span>
                </>
              ) : (
                <>
                  Your sections are <span>live</span> and counting
                </>
              )}
            </h2>
            <p className="pv-an-hero__lead">
              {totals.views === 0
                ? "No shopper has seen your ELX sections in this period yet."
                : `${num(totals.views)} section views, ${num(totals.orders)} ${totals.orders === 1 ? "order" : "orders"} from those shoppers. No test needed: every section you place is tracked automatically.`}
            </p>
            {compare.times !== null && compare.times > 1.05 && (
              <p className="pv-an-hero__share">
                They bought <b>{timesLabel(compare.times)}</b> as often as
                shoppers who didn&apos;t see an ELX section.
              </p>
            )}
          </div>
          <div className="pv-an-hero__stage">
            <ElxBotStage lines={botLines(summary, days, compare, sorted[0])} />
          </div>
        </div>
      </section>

      <s-section heading="Your results" accessibilityLabel={`Your results, last ${days} days`}>
        <KpiGrid>
          <Kpi
            label="Revenue with ELX sections"
            hint={
              compare.revenueShare !== null && totals.revenue > 0
                ? `${percent(compare.revenueShare)} of your store's revenue`
                : "Orders where the shopper saw a section"
            }
            tip={GLOSSARY.revenue}
            value={totals.revenue}
            previous={previous.revenue}
            format={(n) => money(n, currency)}
            days={days}
          />
          <Kpi
            label="Orders"
            hint="Placed after seeing a section"
            tip={GLOSSARY.orders}
            value={totals.orders}
            previous={previous.orders}
            format={num}
            days={days}
          />
          <Kpi
            label="Shoppers who saw them"
            hint="Section views, once per shopper a day"
            tip={GLOSSARY.saw}
            value={totals.views}
            previous={previous.views}
            format={num}
            days={days}
          />
          <Kpi
            label="Used a section"
            hint={
              totals.views
                ? `${percent(used, 1)} of shoppers who saw one`
                : "Clicks, taps and opens"
            }
            tip={GLOSSARY.used}
            value={totals.interactions}
            previous={previous.interactions}
            format={num}
            days={days}
          />
        </KpiGrid>
      </s-section>

      {insights.length > 0 && <Insights items={insights} />}

      <SeenVsNot
        compare={compare}
        previous={prevCompare}
        currency={currency}
        example={example}
      />

      <s-section heading="Revenue and orders from shoppers who saw your sections">
        <s-stack gap="base">
          <s-text color="subdued">Day by day</s-text>
          <TrendChart
            series={summary.series}
            markers={summary.markers}
            currency={currency}
            rangeDays={days}
          />
        </s-stack>
      </s-section>

      <SectionTable
        widgets={sorted}
        currency={currency}
        unseenConv={compare.unseenConv}
        widgetCount={widgetCount}
        days={days}
      />

      <Callout
        heading="Want proof? See your A/B test results."
        text="These numbers compare shoppers who saw a section with shoppers who didn't. A test hides a section from some shoppers at random, so you know the section itself made the difference."
        href={`/app/analytics?${testsQuery}`}
        cta="See A/B test results"
      />
    </>
  );
}

/** A plain Polaris callout card: icon, heading, text and one button. */
function Callout({
  heading,
  text,
  href,
  cta,
}: {
  heading: string;
  text: string;
  href: string;
  cta: string;
}) {
  return (
    <s-section accessibilityLabel={heading}>
      <s-query-container><s-grid
        gridTemplateColumns="@container (inline-size <= 560px) 1fr, auto 1fr auto"
        gap="base"
        alignItems="center"
      >
        <s-icon type="split" />
        <s-stack gap="small-100">
          <s-heading>{heading}</s-heading>
          <s-text color="subdued">{text}</s-text>
        </s-stack>
        <s-button href={href} icon="arrow-right">
          {cta}
        </s-button>
      </s-grid></s-query-container>
    </s-section>
  );
}

/* ---------- A/B test results (same layout as the performance view) ---------- */

type TestRowData = {
  widget: WidgetStats;
  status: ReturnType<typeof statusOf>;
  verdict: ReturnType<typeof verdictOf>;
};

const TEST_ORDER = {
  winning: 0,
  losing: 1,
  no_difference: 2,
  too_early: 3,
  off: 4,
} as const;

function testBotLines(
  rows: TestRowData[],
  untested: WidgetStats[],
  extraOrders: number,
): ElxBotLine[] {
  const winners = rows.filter((r) => r.status === "winning");
  const losers = rows.filter((r) => r.status === "losing");
  const early = rows.filter((r) => r.status === "too_early");
  if (rows.length === 0)
    return [
      {
        text: "No tests yet. Switch one on and I'll tell you if the section really brings orders.",
        pose: "think",
      },
      {
        text: "Tip: start with your busiest section, it gives an answer fastest.",
        pose: "point",
      },
    ];
  const lines: ElxBotLine[] = [
    {
      text: `You have ${rows.length} ${rows.length === 1 ? "test" : "tests"} running. I'm keeping score.`,
      pose: "wave",
    },
  ];
  if (winners[0])
    lines.push({
      text: `${winners[0].widget.name} is a proven winner: +${percent(winners[0].widget.test.lift ?? 0)} more orders!`,
      pose: "celebrate",
    });
  if (extraOrders >= 1)
    lines.push({
      text: `Your winners brought about ${num(extraOrders)} extra orders so far.`,
      pose: "dance",
    });
  if (losers[0])
    lines.push({
      text: `${losers[0].widget.name} isn't helping. Try another style or turn it off.`,
      pose: "think",
    });
  if (early[0])
    lines.push({
      text: `${early[0].widget.name} needs a few more visitors before I can tell.`,
      pose: "point",
    });
  if (untested[0])
    lines.push({
      text: `Next up? ${untested[0].name} is ready for a test.`,
      pose: "point",
    });
  return lines;
}

function testInsights(rows: TestRowData[], untested: WidgetStats[]): Insight[] {
  const items: Insight[] = rows.map(({ widget, status, verdict }) => {
    const href = `/app/ab-tests?focus=${widget.id}`;
    if (status === "winning")
      return {
        tone: "win",
        icon: "reward",
        title: `${widget.name} is winning`,
        text: verdict.text,
        href,
        cta: "See test",
      };
    if (status === "losing")
      return {
        tone: "warn",
        icon: "alert-triangle",
        title: `${widget.name} isn't helping`,
        text: verdict.text,
        href,
        cta: "See test",
      };
    if (status === "no_difference")
      return {
        tone: "info",
        icon: "team",
        title: `${widget.name}: no clear difference`,
        text: verdict.text,
        href,
        cta: "See test",
      };
    return {
      tone: "info",
      icon: "clock",
      title: `${widget.name}: too early`,
      text: verdict.text,
      href,
      cta: "See test",
    };
  });
  for (const widget of untested) {
    if (items.length >= 4) break;
    items.push({
      tone: "good",
      icon: "split",
      title: `Ready to test: ${widget.name}`,
      text:
        widget.totals.views > 0
          ? `${num(widget.totals.views)} shopper views lately, enough to start a test.`
          : "Add it to your theme first, then switch its test on.",
      href: `/app/ab-tests?focus=${widget.id}`,
      cta: "Test it",
    });
  }
  return items.slice(0, 4);
}

function TestsDashboard({
  summary,
  days,
  example,
}: {
  summary: AnalyticsSummary;
  days: number;
  example: boolean;
}) {
  const { currency, totals } = summary;
  const rows: TestRowData[] = summary.widgets
    .filter((w) => w.test.status !== "off")
    .map((widget) => ({
      widget,
      status: statusOf(widget.test),
      verdict: verdictOf(widget.test),
    }))
    .sort((a, b) => TEST_ORDER[a.status] - TEST_ORDER[b.status]);
  const untested = summary.widgets
    .filter((w) => w.test.status === "off")
    .sort((a, b) => b.totals.views - a.totals.views);
  const decided = rows.filter(
    (r) =>
      r.status === "winning" ||
      r.status === "losing" ||
      r.status === "no_difference",
  );
  const winners = rows.filter((r) => r.status === "winning");
  const early = rows.filter((r) => r.status === "too_early");
  const avgLift = winners.length
    ? winners.reduce((sum, r) => sum + (r.widget.test.lift ?? 0), 0) /
      winners.length
    : 0;
  const extraOrders = winners.reduce(
    (sum, { widget: { test } }) =>
      sum +
      Math.max(
        0,
        (test.showConversion - test.holdConversion) * test.showVisitors,
      ),
    0,
  );
  const aov = totals.orders ? totals.revenue / totals.orders : 0;
  const best = winners[0]?.widget;
  const [trendTest, setTrendTest] = useState<string>("");
  const [showUntested, setShowUntested] = useState(false);
  const pickRef = useFieldEvent<HTMLElementTagNameMap["s-select"]>(
    "change",
    (element) => setTrendTest(element.value === ALL ? "" : element.value),
    (element) => {
      const wanted = trendTest || ALL;
      if (element.value !== wanted) element.value = wanted;
    },
  );

  return (
    <>
      <section className="pv-an-hero" aria-labelledby="pv-an-tests-title">
        <div className="pv-an-hero__main">
          <div className="pv-an-hero__copy">
            <span className="pv-hero2__hello">
              <i aria-hidden="true" />
              {example ? "Example · " : ""}A/B tests on your store
            </span>
            <h2 id="pv-an-tests-title" className="pv-an-hero__title">
              {winners.length > 0 ? (
                <>
                  {winners.length}{" "}
                  {winners.length === 1 ? "section is" : "sections are"} proven
                  to bring <span>+{percent(avgLift)} more orders</span>
                </>
              ) : rows.length > 0 ? (
                <>
                  Your tests are <span>running</span>
                </>
              ) : (
                <>
                  Prove what works, <span>on your own store</span>
                </>
              )}
            </h2>
            <p className="pv-an-hero__lead">
              {rows.length
                ? `${rows.length} ${rows.length === 1 ? "test" : "tests"} running, ${untested.length} ${untested.length === 1 ? "section" : "sections"} not tested yet. `
                : ""}
              Each test hides a section from a random group of shoppers, so any
              difference in orders is caused by the section itself.
            </p>
            {best && (
              <p className="pv-an-hero__share">
                With <b>{best.name}</b> showing, shoppers bought{" "}
                <b>+{percent(best.test.lift ?? 0)}</b> more often,{" "}
                {percent(best.test.confidence ?? 0)} sure.
              </p>
            )}
          </div>
          <div className="pv-an-hero__stage">
            <ElxBotStage lines={testBotLines(rows, untested, extraOrders)} />
          </div>
        </div>
      </section>

      <s-section heading="Your test results" accessibilityLabel="Your test results">
        <KpiGrid>
          <Kpi
            label="Extra revenue from winners"
            hint={
              aov
                ? `Extra orders × your ${money(aov, currency)} average order`
                : "Caused by your winning sections"
            }
            tip="Orders the winning sections caused (shown group vs hidden group), valued at your average order. An estimate."
            value={extraOrders * aov}
            format={(n) => money(n, currency)}
            days={days}
          />
          <Kpi
            label="Extra orders"
            hint="Caused by the winners so far"
            tip="How many more orders the shown group placed than the hidden group would have, for winning tests."
            value={extraOrders}
            format={num}
            days={days}
          />
          <Kpi
            label="Average lift"
            hint={
              winners.length
                ? "More orders when a winner shows"
                : "Shows up with your first winner"
            }
            tip="How much more often shoppers bought when a winning section showed, averaged over your winners."
            value={avgLift}
            format={(n) => (n > 0 ? `+${percent(n)}` : "0%")}
            days={days}
          />
          <Kpi
            label="Tests running"
            hint={`${winners.length} winning · ${early.length} too early`}
            tip="Sections with an A/B test switched on right now."
            value={rows.length}
            format={num}
            days={days}
          />
        </KpiGrid>
      </s-section>

      {rows.length + untested.length > 0 && (
        <Insights items={testInsights(rows, untested)} />
      )}

      <s-section heading="How often each group bought">
        <s-stack gap="base">
          <s-paragraph color="subdued">
            Shoppers are split at random. The only difference between the two
            groups is the section.
          </s-paragraph>
          {decided.length ? (
            <s-query-container><s-grid
              gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr 1fr 1fr"
              gap="base"
            >
              {decided.map(({ widget, status }) => (
                <PairBar
                  key={widget.id}
                  label={widget.name}
                  tip={`${num(widget.test.showVisitors)} shoppers saw it, ${num(widget.test.holdVisitors)} didn't.`}
                  seen={widget.test.showConversion}
                  unseen={widget.test.holdConversion}
                  format={(n) => percent(n, 1)}
                  previous={null}
                  who={["Shown", "Hidden"]}
                  suffix="when shown"
                  flat={status === "no_difference"}
                />
              ))}
            </s-grid></s-query-container>
          ) : (
            <s-box padding="base" background="subdued" borderRadius="base">
              <s-text color="subdued">
                {rows.length
                  ? "Your tests need a little more data. Results show here as soon as a test has an answer."
                  : "Start a test and the two groups appear here."}
              </s-text>
            </s-box>
          )}
          <s-text color="subdued">
            We call a winner only when we&apos;re at least 95% sure, and only
            after each group has {MIN_VISITORS}+ visitors. Early numbers jump
            around, so too-early tests aren&apos;t shown here.
          </s-text>
        </s-stack>
      </s-section>

      <s-section heading="How often each group bought, since the test started">
        <s-stack gap="base">
          <s-query-container><s-grid
            gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr auto"
            gap="base"
            alignItems="center"
          >
            <s-text color="subdued">
              Running totals: the lines settle as more shoppers come in. A gap
              that stays open is a real difference.
            </s-text>
            {rows.length > 1 && (
              <s-box inlineSize="220px">
                <s-select
                  ref={pickRef}
                  label="Which test"
                  labelAccessibilityVisibility="exclusive"
                  value={trendTest}
                >
                  <s-option value={ALL}>All tests</s-option>
                  {rows.map(({ widget }) => (
                    <s-option key={widget.code} value={widget.code}>
                      {widget.name}
                    </s-option>
                  ))}
                </s-select>
              </s-box>
            )}
          </s-grid></s-query-container>
          <TestTrendChart
            days={summary.series.map((point) => point.day)}
            tests={rows
              .filter(
                ({ widget }) => trendTest === "" || widget.code === trendTest,
              )
              .map(({ widget }) => ({
                code: widget.code,
                name: widget.name,
                test: widget.test,
              }))}
          />
        </s-stack>
      </s-section>

      <s-section heading="How each test is doing">
        <s-stack gap="base">
          <s-paragraph color="subdued">
            Click a test to manage it: change the split or switch it off.
          </s-paragraph>
          {rows.length === 0 ? (
            <s-stack gap="small-200" alignItems="start">
              <s-text color="subdued">
                No tests yet. Pick a section and switch its test on.
              </s-text>
              <s-button href="/app/ab-tests">Start a test</s-button>
            </s-stack>
          ) : (
            <s-table variant="auto">
              <s-table-header-row>
                <s-table-header listSlot="primary">Section</s-table-header>
                <s-table-header format="numeric">Shown</s-table-header>
                <s-table-header format="numeric">Hidden</s-table-header>
                <s-table-header format="numeric">Bought, shown</s-table-header>
                <s-table-header format="numeric">Bought, hidden</s-table-header>
                <s-table-header format="numeric">Lift</s-table-header>
                <s-table-header format="numeric">Sure</s-table-header>
                <s-table-header>Running</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {rows.map(({ widget, status, verdict }) => {
                  const test = widget.test;
                  const hasAnswer = status !== "too_early";
                  const ran = test.startedAt
                    ? Math.max(
                        1,
                        Math.round(
                          (Date.now() - new Date(test.startedAt).getTime()) /
                            864e5,
                        ),
                      )
                    : null;
                  return (
                    <s-table-row
                      key={widget.id}
                      clickDelegate={`pv-pa-test-${widget.id}`}
                    >
                      <s-table-cell>
                        <s-stack gap="small-100" alignItems="start">
                          <s-link
                            id={`pv-pa-test-${widget.id}`}
                            href={`/app/ab-tests?focus=${widget.id}`}
                            accessibilityLabel={`${widget.name}: manage test`}
                          >
                            {widget.name}
                          </s-link>
                          <span className="pv-pa-badgewrap" title={verdict.text}>
                            <s-badge tone={VERDICT_TONE[verdict.tone]}>
                              {verdict.label}
                            </s-badge>
                          </span>
                        </s-stack>
                      </s-table-cell>
                      <s-table-cell>
                        <Cell
                          main={num(test.showVisitors)}
                          sub={`${test.split}% group`}
                        />
                      </s-table-cell>
                      <s-table-cell>
                        <Cell
                          main={num(test.holdVisitors)}
                          sub={`${100 - test.split}% group`}
                        />
                      </s-table-cell>
                      <s-table-cell>
                        {hasAnswer ? percent(test.showConversion, 1) : "—"}
                      </s-table-cell>
                      <s-table-cell>
                        {hasAnswer ? percent(test.holdConversion, 1) : "—"}
                      </s-table-cell>
                      <s-table-cell>
                        {hasAnswer && test.lift !== null ? (
                          <s-text
                            tone={
                              status === "winning"
                                ? "success"
                                : status === "losing"
                                  ? "critical"
                                  : "neutral"
                            }
                          >
                            {`${test.lift >= 0 ? "+" : "−"}${percent(Math.abs(test.lift))}`}
                          </s-text>
                        ) : (
                          "—"
                        )}
                      </s-table-cell>
                      <s-table-cell>
                        {hasAnswer && test.confidence !== null
                          ? percent(
                              status === "losing"
                                ? 1 - test.confidence
                                : test.confidence,
                            )
                          : "—"}
                      </s-table-cell>
                      <s-table-cell>
                        <Cell
                          start
                          main={ran ? `${ran} ${ran === 1 ? "day" : "days"}` : "—"}
                          sub={
                            test.startedAt
                              ? `since ${dayLabel(test.startedAt)}`
                              : undefined
                          }
                        />
                      </s-table-cell>
                    </s-table-row>
                  );
                })}
              </s-table-body>
            </s-table>
          )}
          {untested.length > 0 && (
            <UnseenList
              open={showUntested}
              onToggle={() => setShowUntested(!showUntested)}
              title={`${untested.length} not tested yet`}
              text={`Switch a test on to find out whether ${untested.length === 1 ? "it brings" : "they bring"} you more orders.`}
              items={untested.map((widget) => ({
                id: widget.id,
                name: widget.name,
                href: `/app/ab-tests?focus=${widget.id}`,
              }))}
            />
          )}
        </s-stack>
      </s-section>

      <Callout
        heading="Manage your tests"
        text="Start or stop a test, or change how many shoppers see the section. 50% gives an answer fastest."
        href="/app/ab-tests"
        cta="Manage tests"
      />
    </>
  );
}

/** A table value with a small subdued line under it. */
function Cell({ main, sub, start = false }: { main: ReactNode; sub?: ReactNode; start?: boolean }) {
  return (
    <s-stack gap="none" alignItems={start ? "start" : "end"}>
      <s-text>{main}</s-text>
      {sub !== undefined && sub !== null && <s-text color="subdued">{sub}</s-text>}
    </s-stack>
  );
}

/** "N not seen yet": a collapsed list of links under a table. */
function UnseenList({
  open,
  onToggle,
  title,
  text,
  items,
}: {
  open: boolean;
  onToggle: () => void;
  title: string;
  text: string;
  items: { id: string; name: string; href: string }[];
}) {
  return (
    <s-box padding="base" background="subdued" borderRadius="base">
      <s-stack gap="small-200">
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-button
            variant="tertiary"
            icon={open ? "chevron-up" : "chevron-down"}
            onClick={onToggle}
            accessibilityLabel={`${open ? "Hide" : "Show"}: ${title}`}
          >
            {title}
          </s-button>
          <s-text color="subdued">{text}</s-text>
        </s-stack>
        {open && (
          <s-stack direction="inline" gap="small-200">
            {items.map((item) => (
              <s-clickable-chip key={item.id} href={item.href}>
                {item.name}
              </s-clickable-chip>
            ))}
          </s-stack>
        )}
      </s-stack>
    </s-box>
  );
}

/* ---------- Insights ---------- */

const INSIGHT_TONE: Record<Insight["tone"], "success" | "warning" | "info"> = {
  win: "success",
  good: "success",
  warn: "warning",
  info: "info",
};

function Insights({ items }: { items: Insight[] }) {
  return (
    <s-section heading="Insights">
      <s-query-container><s-grid
        gridTemplateColumns="@container (inline-size <= 640px) 1fr 1fr, 1fr 1fr 1fr 1fr"
        gap="base"
      >
        {items.map((item) => (
          <s-box
            key={item.title}
            border="base"
            borderRadius="base"
            padding="base"
          >
            <s-stack gap="small-200" alignItems="start">
              <s-icon type={item.icon} tone={INSIGHT_TONE[item.tone]} />
              <s-heading>{item.title}</s-heading>
              <s-text color="subdued">{item.text}</s-text>
              {item.href && <s-link href={item.href}>{item.cta}</s-link>}
            </s-stack>
          </s-box>
        ))}
      </s-grid></s-query-container>
    </s-section>
  );
}

/* ---------- Saw it vs didn't ---------- */

function PairBar({
  label,
  tip,
  seen,
  unseen,
  format,
  previous,
  who = ["Saw ELX", "Didn’t"],
  suffix = "with ELX",
  flat = false,
}: {
  label: string;
  tip: string;
  seen: number | null;
  unseen: number | null;
  format: (n: number) => string;
  previous: number | null;
  /** Row labels: the group that saw the section, then the other one. */
  who?: [string, string];
  suffix?: string;
  /** No real difference (an A/B test without a clear answer): a neutral badge, not green or red. */
  flat?: boolean;
}) {
  if (seen === null || unseen === null) return null;
  const top = Math.max(seen, unseen, 1e-9);
  const lift = unseen > 0 ? seen / unseen - 1 : null;
  const prevDelta = previous ? seen / previous - 1 : null;
  return (
    <s-box border="base" borderRadius="base" padding="base">
      <s-stack gap="small-200">
        <s-grid gridTemplateColumns="minmax(0, 1fr) auto" gap="small-200" alignItems="center">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-text type="strong">{label}</s-text>
            <Tip text={tip} label={label} />
          </s-stack>
          {lift !== null && Math.abs(lift) >= 0.01 ? (
            <s-badge tone={flat ? "neutral" : lift > 0 ? "success" : "critical"}>
              {`${lift > 0 ? "+" : "−"}${percent(Math.abs(lift))} ${suffix}`}
            </s-badge>
          ) : (
            <span />
          )}
        </s-grid>
        <div className="pv-pa-pair">
          <s-text color="subdued">{who[0]}</s-text>
          <span className="pv-pa-pair__track">
            <i className="is-main" style={{ width: `${(seen / top) * 100}%` }} />
          </span>
          <s-text type="strong">{format(seen)}</s-text>
          <s-text color="subdued">{who[1]}</s-text>
          <span className="pv-pa-pair__track">
            <i style={{ width: `${(unseen / top) * 100}%` }} />
          </span>
          <s-text color="subdued">{format(unseen)}</s-text>
        </div>
        {prevDelta !== null && Math.abs(prevDelta) >= 0.005 && (
          <s-text color="subdued">
            {`${prevDelta > 0 ? "▲" : "▼"} ${percent(Math.abs(prevDelta))} vs previous period (saw ELX)`}
          </s-text>
        )}
      </s-stack>
    </s-box>
  );
}

function SeenVsNot({
  compare,
  previous,
  currency,
  example,
}: {
  compare: StoreCompare;
  previous: StoreCompare;
  currency: string;
  example: boolean;
}) {
  return (
    <s-section
      heading={
        compare.times !== null && compare.times > 1.05
          ? `Shoppers who saw ELX bought ${timesLabel(compare.times)} as often`
          : "How shoppers who saw ELX compare"
      }
    >
      <s-stack gap="base">
        <s-paragraph color="subdued">
          Your whole store, split in two: shoppers who saw at least one ELX
          section, and shoppers who didn&apos;t.
        </s-paragraph>
        {compare.ready ? (
          <s-query-container><s-grid
            gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr 1fr 1fr"
            gap="base"
          >
            <PairBar
              label="Bought something"
              tip={GLOSSARY.conversion}
              seen={compare.seenConv}
              unseen={compare.unseenConv}
              format={(n) => percent(n, 1)}
              previous={previous.seenConv}
            />
            <PairBar
              label="Average order"
              tip={GLOSSARY.aov}
              seen={compare.seenAov}
              unseen={compare.unseenAov}
              format={(n) => money(n, currency)}
              previous={previous.seenAov}
            />
            <PairBar
              label="Revenue per visitor"
              tip={GLOSSARY.rpv}
              seen={compare.seenRpv}
              unseen={compare.unseenRpv}
              format={(n) => money(n, currency, true)}
              previous={previous.seenRpv}
            />
          </s-grid></s-query-container>
        ) : (
          <s-box padding="base" background="subdued" borderRadius="base">
            <s-text color="subdued">
              {example
                ? "Not enough visitors yet."
                : "Counting visitors started with this update. This comparison fills in after a day or two of shoppers."}
            </s-text>
          </s-box>
        )}
        <s-text color="subdued">
          Shoppers who see a section may already be keener to buy, so this
          shows a link, not proof. An <s-link href="/app/ab-tests">A/B test</s-link>{" "}
          gives proof.
        </s-text>
      </s-stack>
    </s-section>
  );
}

/* ---------- Section table ---------- */

type SortKey = "revenue" | "viewers" | "used" | "conversion" | "rpv" | "times";

const COLUMNS: { key: SortKey; label: string; tip: string }[] = [
  { key: "viewers", label: "Saw it", tip: GLOSSARY.saw },
  { key: "used", label: "Used it", tip: GLOSSARY.used },
  { key: "conversion", label: "Bought", tip: GLOSSARY.conversion },
  { key: "revenue", label: "Revenue", tip: GLOSSARY.revenue },
  { key: "rpv", label: "Per visitor", tip: GLOSSARY.rpv },
  { key: "times", label: "vs no ELX", tip: GLOSSARY.vsNot },
];

function SectionTable({
  widgets,
  currency,
  unseenConv,
  widgetCount,
  days,
}: {
  widgets: WidgetStats[];
  currency: string;
  unseenConv: number | null;
  widgetCount: number;
  days: number;
}) {
  const [sort, setSort] = useState<SortKey>("revenue");
  const [tablePage, setTablePage] = useState(1);
  const [showUnseen, setShowUnseen] = useState(false);
  // Keep "Example data" off on the detail page when it's off here.
  const [params] = useSearchParams();
  const detailQuery = params.get("example") === "0" ? "?example=0" : "";
  const sortBy = (key: SortKey) => {
    setSort(key);
    setTablePage(1);
  };
  const sortRef = useFieldEvent<HTMLElementTagNameMap["s-select"]>(
    "change",
    (element) => sortBy(element.value as SortKey),
    (element) => {
      if (element.value !== sort) element.value = sort;
    },
  );
  useEffect(() => {
    const onSort = (event: Event) => {
      const key = (event as CustomEvent).detail as SortKey;
      if (COLUMNS.some((column) => column.key === key)) {
        setSort(key);
        setTablePage(1);
      }
    };
    window.addEventListener(SORT_EVENT, onSort);
    return () => window.removeEventListener(SORT_EVENT, onSort);
  }, []);
  const rows = useMemo(() => {
    const topId = widgets.find((w) => w.totals.revenue > 0)?.id;
    return widgets
      .map((widget) => {
        const m = metricsOf(widget, unseenConv);
        return { widget, m, health: healthOf(widget, m, widget.id === topId) };
      })
      .sort((a, b) => {
        const value = (row: typeof a) =>
          sort === "revenue"
            ? row.widget.totals.revenue
            : sort === "viewers"
              ? row.m.viewers
              : (row.m[sort] ?? -1);
        return (
          value(b) - value(a) || b.widget.totals.views - a.widget.totals.views
        );
      });
  }, [widgets, unseenConv, sort]);
  const seenRows = rows.filter((row) => row.m.viewers > 0);
  const unseen = rows.filter((row) => row.m.viewers === 0);
  const tablePages = Math.max(1, Math.ceil(seenRows.length / 10));
  const safeTablePage = Math.min(tablePage, tablePages);
  const tableStart = (safeTablePage - 1) * 10;
  const shown = seenRows.slice(tableStart, tableStart + 10);

  return (
    <div id="pv-an-table-title" className="pv-pa-anchor">
      <s-section heading="How each section performs">
        <s-stack gap="base">
          <s-query-container><s-grid
            gridTemplateColumns="@container (inline-size <= 560px) 1fr, 1fr auto"
            gap="base"
            alignItems="center"
          >
            <s-text color="subdued">
              Tracked automatically, no test needed. Click a section for its
              full story.
            </s-text>
            <s-box inlineSize="200px">
              <s-select
                ref={sortRef}
                label="Sort by"
                labelAccessibilityVisibility="exclusive"
                icon="sort"
                value={sort}
              >
                {COLUMNS.map((column) => (
                  <s-option key={column.key} value={column.key}>
                    {`Sort by: ${column.label}`}
                  </s-option>
                ))}
              </s-select>
            </s-box>
          </s-grid></s-query-container>
          {widgets.length === 0 ? (
            <s-stack gap="small-200" alignItems="start">
              <s-text color="subdued">
                {widgetCount === 0
                  ? "You haven't created a section yet."
                  : "None of your sections has been seen by a shopper in this period."}
              </s-text>
              <s-button
                href={widgetCount === 0 ? "/app/library" : "/app/widgets"}
              >
                {widgetCount === 0 ? "Browse sections" : "Open my sections"}
              </s-button>
            </s-stack>
          ) : (
            <>
              <span className="pv-pa-sr">Results by section, last {days} days</span>
              {seenRows.length > 0 ? (
                <s-table variant="auto">
                  <s-table-header-row>
                    <s-table-header listSlot="primary">Section</s-table-header>
                    {COLUMNS.map((column) => (
                      <s-table-header key={column.key} format="numeric">
                        <span className="pv-pa-th">
                          <s-clickable
                            onClick={() => sortBy(column.key)}
                            accessibilityLabel={`Sort by ${column.label}: ${column.tip}`}
                          >
                            <s-text type={sort === column.key ? "strong" : "generic"}>
                              {`${column.label}${sort === column.key ? " ↓" : ""}`}
                            </s-text>
                          </s-clickable>
                        </span>
                      </s-table-header>
                    ))}
                    <s-table-header>Trend</s-table-header>
                  </s-table-header-row>
                  <s-table-body>
                    {shown.map(({ widget, m, health }) => (
                      <s-table-row
                        key={widget.id}
                        clickDelegate={`pv-pa-row-${widget.id}`}
                      >
                        <s-table-cell>
                          <s-stack gap="small-100" alignItems="start">
                            <s-link
                              id={`pv-pa-row-${widget.id}`}
                              href={`/app/analytics/${widget.id}${detailQuery}`}
                              accessibilityLabel={`${widget.name}: see details`}
                            >
                              {widget.name}
                            </s-link>
                            <span className="pv-pa-badgewrap" title={health.tip}>
                              <s-badge tone={HEALTH_TONE[health.tone]} icon={health.icon}>
                                {health.label}
                              </s-badge>
                            </span>
                          </s-stack>
                        </s-table-cell>
                        <s-table-cell>{num(m.viewers)}</s-table-cell>
                        <s-table-cell>
                          <Cell
                            main={m.used === null ? "—" : percent(m.used, 1)}
                            sub={
                              m.used !== null
                                ? num(widget.totals.interactions)
                                : undefined
                            }
                          />
                        </s-table-cell>
                        <s-table-cell>
                          <Cell
                            main={
                              m.conversion === null
                                ? "—"
                                : percent(m.conversion, 1)
                            }
                            sub={`${num(widget.totals.orders)} ${widget.totals.orders === 1 ? "order" : "orders"}`}
                          />
                        </s-table-cell>
                        <s-table-cell>
                          <s-text type="strong">
                            {money(widget.totals.revenue, currency)}
                          </s-text>
                        </s-table-cell>
                        <s-table-cell>
                          <Cell
                            main={m.rpv === null ? "—" : money(m.rpv, currency, true)}
                            sub={
                              m.aov !== null
                                ? `${money(m.aov, currency)} avg order`
                                : undefined
                            }
                          />
                        </s-table-cell>
                        <s-table-cell>
                          {m.times === null ? (
                            "—"
                          ) : (
                            <s-badge
                              tone={
                                m.times >= 1.05
                                  ? "success"
                                  : m.times < 0.95
                                    ? "critical"
                                    : "neutral"
                              }
                            >
                              {timesLabel(m.times)}
                            </s-badge>
                          )}
                        </s-table-cell>
                        <s-table-cell>
                          {widget.series.some((point) => point.revenue > 0) ? (
                            <Sparkline
                              series={widget.series}
                              label={`${widget.name}: daily revenue trend`}
                            />
                          ) : (
                            <span title="No revenue yet">—</span>
                          )}
                        </s-table-cell>
                      </s-table-row>
                    ))}
                  </s-table-body>
                </s-table>
              ) : (
                <s-box padding="base" background="subdued" borderRadius="base">
                  <s-text color="subdued">
                    No shopper has seen a section in this period yet.
                  </s-text>
                </s-box>
              )}
              {tablePages > 1 && (
                <Pager
                  page={safeTablePage}
                  pages={tablePages}
                  total={seenRows.length}
                  start={tableStart}
                  shown={shown.length}
                  onPage={(n) => {
                    setTablePage(n);
                    document
                      .getElementById("pv-an-table-title")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                />
              )}
              {unseen.length > 0 && (
                <UnseenList
                  open={showUnseen}
                  onToggle={() => setShowUnseen(!showUnseen)}
                  title={`${unseen.length} not seen yet`}
                  text={`No shopper saw ${unseen.length === 1 ? "it" : "them"} in this period. Check they're on your theme with the right section ID.`}
                  items={unseen.map(({ widget }) => ({
                    id: widget.id,
                    name: widget.name,
                    href: `/app/analytics/${widget.id}${detailQuery}`,
                  }))}
                />
              )}
            </>
          )}
        </s-stack>
      </s-section>
    </div>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) || error instanceof Response)
    return boundary.error(error);
  return (
    <s-page heading="Analytics">
      <s-banner tone="critical" heading="Your numbers couldn't load">
        Something went wrong while building this page. Reload in a minute; your
        data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
