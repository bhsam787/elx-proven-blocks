import { useEffect, useMemo, useState, type ReactNode } from "react";
import { scrollToEl } from "../utils/scroll";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  isRouteErrorResponse,
  Link,
  useLoaderData,
  useNavigation,
  useRouteError,
  useSearchParams,
} from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { runsPixel } from "../services/app-instance.server";
import { activePlan } from "../services/plan-state.server";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import {
  getAnalyticsSummary,
  rangeFor,
  type AnalyticsSummary,
  type Range,
  type WidgetStats,
} from "../services/analytics.server";
import { bundleDevices, sectionDevices } from "../services/device-stats.server";
import { DEVICES, NO_DEVICES, deviceFilterOf, type DeviceFilter, type DeviceReport } from "../utils/device";
import { DeviceCard, DevicePicker, RangePicker } from "../components/DeviceReport";
import { SURE_ENOUGH, sureLabel, sureOf } from "../services/analytics-stats";
import { bundleTestsWithMoney } from "../services/bundle-tests.server";
import { bundleAnalytics } from "../services/bundle-analytics.server";
import { BundleTests } from "../components/BundleTests";
import { BundlesDashboard } from "../components/BundleAnalytics";
import { summarize, type BundleTestInfo } from "../bundles/testResults";
import { findSection } from "../sections/catalog";
import { Icon } from "../components/Icon";
import { MetricExplainer, SORT_EVENT } from "../components/MetricExplainerClassic";
import { Pager } from "../components/PagerClassic";
import { ElxBotStage, type ElxBotLine } from "../components/ElxBot";
import {
  GLOSSARY,
  Kpi,
  RANGES,
  Sparkline,
  Tip,
  TestTrendChart,
  TrendChart,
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
  type Insight,
  type StoreCompare,
} from "../components/analytics-ui-classic";

/** Old-main look: scopes p-analytics-classic.css (s-page types have no className). */
const CLASSIC = { className: "pv-an-classic" } as Record<never, never>;

/**
 * Always-on section performance: no test needed. Every placed section is
 * counted by the web pixel. Comparisons are "shoppers who saw it vs didn't",
 * never proof of cause; that's what the A/B tests page is for.
 */
type View = "performance" | "bundles" | "tests";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const { limits } = await activePlan(shop.id);
  const params = new URL(request.url).searchParams;
  const range: Range = rangeFor(params.get("range"), limits.analyticsDays);
  const asked = params.get("view");
  const view: View =
    asked === "tests" || asked === "bundles" ? asked : "performance";
  // Test results always cover the whole test: a winner picked on one device is often luck.
  const device: DeviceFilter = view === "tests" || !limits.deviceReport ? "all" : deviceFilterOf(params.get("device"));
  const days = RANGES.find((item) => item.id === range)?.days ?? 30;
  const devicesReady: Promise<DeviceReport | null> =
    view === "tests"
      ? Promise.resolve(null)
      : !limits.deviceReport
        ? Promise.resolve(NO_DEVICES)
        : (view === "bundles" ? bundleDevices(shop.id, days) : sectionDevices(shop.id, days)).catch((error) => {
          console.error(`Device numbers failed for ${session.shop}`, error);
          return null;
        });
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
  const bundlesReady = bundleTestsWithMoney(admin, session.shop, shop.id);
  const bundleNumbersReady =
    view === "bundles"
      ? bundleAnalytics(
          admin,
          session.shop,
          shop.id,
          days,
          device,
        ).catch((error) => {
          console.error(`Bundle analytics failed for ${session.shop}`, error);
          return null;
        })
      : null;
  try {
    summary = await getAnalyticsSummary(shop.id, range, device);
  } catch (error) {
    console.error(`Analytics failed for ${session.shop}`, error);
    failed = true;
  }
  const hasData = !!summary?.hasData;
  return {
    range,
    view,
    hasData,
    failed,
    widgetCount: infos.length,
    pixel: summary?.pixel ?? "active",
    // A second dev app never tracks (the main app does), so "set it up" would be wrong there.
    tracksHere: runsPixel(),
    summary,
    bundles: await bundlesReady,
    bundleNumbers: await bundleNumbersReady,
    device,
    devices: await devicesReady,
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
  const {
    range,
    view,
    summary,
    pixel,
    tracksHere,
    widgetCount,
    bundles,
    bundleNumbers,
    device,
    devices,
    ...data
  } = useLoaderData<typeof loader>();
  // Each view fails on its own numbers only.
  const failed = view === "bundles" ? !bundleNumbers : data.failed;
  const navigation = useNavigation();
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

  return (
    <s-page {...CLASSIC} heading="Analytics" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/ab-tests">
        A/B tests
      </s-button>
      <div
        className={`pv-stack pv-home pv-an${loading ? " is-loading" : ""}`}
        aria-busy={loading}
      >
        <div className="pv-an-bar">
          <div>
            <span className="pv-an-eyebrow">
              <Icon name="trend" size={13} /> Your results
            </span>
            <h2 className="pv-an-bar__title">
              {view === "bundles"
                ? "How your bundles sell"
                : view === "tests"
                  ? "What your A/B tests proved"
                  : "How your ELX sections perform"}
            </h2>
          </div>
          <div className="pv-an-bar__tools">
            {view !== "tests" && <DevicePicker device={device} href={href} />}
            <RangePicker range={range} href={href} />
          </div>
        </div>

        <ViewTabs view={view} summary={summary} bundleTests={bundles.tests} href={href} />

        {failed && (
          <s-banner tone="critical" heading="Your numbers couldn't load">
            Something went wrong on our side. Reload the page in a minute; your
            data is safe.
          </s-banner>
        )}
        {!tracksHere && !failed && (
          <s-banner tone="info" heading="Dev app: tracking is off here">
            Only the main app, ELX - Proven Section, counts views and orders on this store, so nothing is counted twice. Merchants never see this note.
          </s-banner>
        )}
        {tracksHere && pixel !== "active" && !failed && (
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

        {view === "bundles" ? (
          bundleNumbers && (
            <BundlesDashboard
              data={bundleNumbers}
              days={days}
              range={range}
              device={device}
              devices={
                devices && (
                  <DeviceCard
                    report={devices}
                    device={device}
                    href={href}
                    currency={bundleNumbers.currency}
                    used="Added"
                    from={bundleNumbers.bundles[0]?.series[0]?.day}
                  />
                )
              }
            />
          )
        ) : summary && !failed ? (
          view === "tests" ? (
            <TestsDashboard summary={summary} days={days} bundles={bundles} />
          ) : (
            <Dashboard
              summary={summary}
              days={days}
              widgetCount={widgetCount}
              device={device}
              devices={
                devices && (
                  <DeviceCard report={devices} device={device} href={href} currency={summary.currency} used="Used it" from={summary.from} />
                )
              }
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

/** " · Phones only" after the period while a device is picked. */
const deviceNote = (device: DeviceFilter) => (device === "all" ? "" : ` · ${DEVICES.find((one) => one.id === device)?.label} only`);

/** Separate views: always-on section and bundle numbers, and what the A/B tests proved. */
function ViewTabs({
  view,
  summary,
  bundleTests,
  href,
}: {
  view: View;
  summary: AnalyticsSummary | null;
  bundleTests: BundleTestInfo[];
  href: (next: Record<string, string | null>) => string;
}) {
  const running = (summary?.widgets ?? []).filter((w) => w.test.status !== "off");
  const bundlesOn = bundleTests.filter((test) => test.status === "running");
  const count = running.length + bundlesOn.length;
  const winners =
    running.filter((w) => statusOf(w.test) === "winning").length +
    bundlesOn.filter((test) => summarize(test).tone === "win").length;
  const tabs = [
    {
      id: "performance" as const,
      icon: "trend",
      label: "Section performance",
      sub: "Always on · no test needed",
    },
    {
      id: "bundles" as const,
      icon: "gift",
      label: "Bundles",
      sub: "Views, adds, orders and revenue",
    },
    {
      id: "tests" as const,
      icon: "flask",
      label: "A/B test results",
      sub: count
        ? `${count} running · ${winners} ${winners === 1 ? "winner" : "winners"}`
        : "Sections and bundles",
    },
  ];
  return (
    <nav className="pv-an-tabs" aria-label="Analytics view">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to={href({ view: tab.id === "performance" ? null : tab.id })}
          className={`pv-an-tab${view === tab.id ? " is-on" : ""}`}
          aria-current={view === tab.id ? "page" : undefined}
          preventScrollReset
        >
          <span className="pv-an-tab__icon">
            <Icon name={tab.icon} size={18} />
          </span>
          <span>
            <b>{tab.label}</b>
            <small>{tab.sub}</small>
          </span>
        </Link>
      ))}
    </nav>
  );
}

function EmptyState() {
  return (
    <section className="pv-an-empty">
      <ElxBotStage pose="think">
        No numbers yet. Add a section to your theme and I&apos;ll start
        counting.
      </ElxBotStage>
      <div>
        <h3>Your results will show here</h3>
        <p>
          Once shoppers see your ELX sections, you&apos;ll see how many saw
          them, how many clicked and the orders they placed.
        </p>
        <s-button variant="primary" href="/app/widgets" icon="arrow-right">
          Open my sections
        </s-button>
      </div>
    </section>
  );
}

function Dashboard({
  summary,
  days,
  widgetCount,
  device,
  devices,
}: {
  summary: AnalyticsSummary;
  days: number;
  widgetCount: number;
  device: DeviceFilter;
  devices: ReactNode;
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
              Last {days} days{deviceNote(device)}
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
        <dl className="pv-an-kpis">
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
            accent
            icon="trend"
          />
          <Kpi
            label="Orders"
            hint="Placed after seeing a section"
            tip={GLOSSARY.orders}
            value={totals.orders}
            previous={previous.orders}
            format={num}
            days={days}
            icon="cart"
          />
          <Kpi
            label="Shoppers who saw them"
            hint="Section views, once per shopper a day"
            tip={GLOSSARY.saw}
            value={totals.views}
            previous={previous.views}
            format={num}
            days={days}
            icon="eye"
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
            icon="bolt"
          />
        </dl>
      </section>

      {insights.length > 0 && <Insights items={insights} />}

      {devices}

      <SeenVsNot
        compare={compare}
        previous={prevCompare}
        currency={currency}
      />

      <s-section>
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">Day by day</span>
            <h3 className="pv-an-h3">
              Revenue and orders from shoppers who saw your sections
            </h3>
          </div>
        </div>
        <TrendChart
          series={summary.series}
          markers={summary.markers}
          currency={currency}
          rangeDays={days}
        />
      </s-section>

      <SectionTable
        widgets={sorted}
        currency={currency}
        unseenConv={compare.unseenConv}
        widgetCount={widgetCount}
        days={days}
      />

      <Link
        to={`/app/analytics?${testsQuery}`}
        className="pv-an-cta"
        preventScrollReset
      >
        <span className="pv-an-cta__icon">
          <Icon name="flask" size={20} />
        </span>
        <span>
          <b>Want proof? See your A/B test results.</b>
          <small>
            These numbers compare shoppers who saw a section with shoppers who
            didn&apos;t. A test hides a section from some shoppers at random, so
            you know the section itself made the difference.
          </small>
        </span>
        <Icon name="arrow" size={18} />
      </Link>
    </>
  );
}

/* ---------- A/B test results (same layout as the performance view) ---------- */

type TestRowData = {
  widget: WidgetStats;
  status: ReturnType<typeof statusOf>;
  verdict: ReturnType<typeof verdictOf>;
};

const HEALTH_OF_TONE: Record<string, string> = {
  win: "win",
  lose: "warn",
  wait: "wait",
  even: "wait",
  off: "",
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
  bundlesOn: number,
): ElxBotLine[] {
  const winners = rows.filter((r) => r.status === "winning");
  const losers = rows.filter((r) => r.status === "losing");
  const early = rows.filter((r) => r.status === "too_early");
  if (rows.length === 0 && bundlesOn > 0)
    return [
      {
        text: `You have ${bundlesOn} bundle ${bundlesOn === 1 ? "test" : "tests"} running. I'm keeping score below.`,
        pose: "wave",
      },
      {
        text: "Your sections can be tested too. Start with the busiest one.",
        pose: "point",
      },
    ];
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
      text: `You have ${rows.length + bundlesOn} ${rows.length + bundlesOn === 1 ? "test" : "tests"} running. I'm keeping score.`,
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
    const href = `/app/ab-tests/${widget.id}`;
    if (status === "winning")
      return {
        tone: "win",
        icon: "trophy",
        title: `${widget.name} is winning`,
        text: verdict.text,
        href,
        cta: "What to do next",
      };
    if (status === "losing")
      return {
        tone: "warn",
        icon: "trend",
        title: `${widget.name} isn't helping`,
        text: verdict.text,
        href,
        cta: "What to do next",
      };
    if (status === "no_difference")
      return {
        tone: "info",
        icon: "users",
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
      icon: "flask",
      title: `Ready to test: ${widget.name}`,
      text:
        widget.totals.views > 0
          ? `${num(widget.totals.views)} shopper views lately, enough to start a test.`
          : "Add it to your theme first, then switch its test on.",
      href: `/app/ab-tests/${widget.id}`,
      cta: "Test it",
    });
  }
  return items.slice(0, 4);
}

function TestsDashboard({
  summary,
  days,
  bundles,
}: {
  summary: AnalyticsSummary;
  days: number;
  bundles: { tests: BundleTestInfo[]; moneyFormat: string; currency: string };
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
  const bundlesOn = bundles.tests.filter((test) => test.status === "running").length;
  const [trendTest, setTrendTest] = useState<string | null>(null);

  return (
    <>
      <section className="pv-an-hero" aria-labelledby="pv-an-tests-title">
        <div className="pv-an-hero__main">
          <div className="pv-an-hero__copy">
            <span className="pv-hero2__hello">
              <i aria-hidden="true" />
              A/B tests on your store
            </span>
            <h2 id="pv-an-tests-title" className="pv-an-hero__title">
              {winners.length > 0 ? (
                <>
                  {winners.length}{" "}
                  {winners.length === 1 ? "section is" : "sections are"} proven
                  to bring <span>+{percent(avgLift)} more orders</span>
                </>
              ) : rows.length + bundlesOn > 0 ? (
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
                ? `${rows.length} section ${rows.length === 1 ? "test" : "tests"} running, ${untested.length} ${untested.length === 1 ? "section" : "sections"} not tested yet. `
                : ""}
              A section test hides a section from a random group of shoppers, so any
              difference in orders is caused by the section itself.
            </p>
            {best && (
              <p className="pv-an-hero__share">
                With <b>{best.name}</b> showing, shoppers bought{" "}
                <b>+{percent(best.test.lift ?? 0)}</b> more often,{" "}
                {sureLabel(sureOf(best.test.confidence))} sure.
              </p>
            )}
          </div>
          <div className="pv-an-hero__stage">
            <ElxBotStage lines={testBotLines(rows, untested, extraOrders, bundlesOn)} />
          </div>
        </div>
        <dl className="pv-an-kpis">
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
            accent
            icon="trend"
          />
          <Kpi
            label="Extra orders"
            hint="Caused by the winners so far"
            tip="How many more orders the shown group placed than the hidden group would have, for winning tests."
            value={extraOrders}
            format={num}
            days={days}
            icon="cart"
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
            icon="award"
          />
          <Kpi
            label="Tests running"
            hint={
              bundlesOn
                ? `${rows.length} ${rows.length === 1 ? "section" : "sections"} · ${bundlesOn} ${bundlesOn === 1 ? "bundle" : "bundles"}`
                : `${winners.length} winning · ${early.length} too early`
            }
            tip="Sections and bundles with an A/B test switched on right now."
            value={rows.length + bundlesOn}
            format={num}
            days={days}
            icon="flask"
          />
        </dl>
      </section>

      {rows.length + untested.length > 0 && (
        <Insights items={testInsights(rows, untested)} />
      )}

      <BundleTests data={bundles} />

      <section className="pv-an-vs" aria-labelledby="pv-an-tvs-title">
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">
              <Icon name="users" size={13} /> Shown vs hidden
            </span>
            <h3 id="pv-an-tvs-title" className="pv-an-h3">
              How often each group bought
            </h3>
            <p className="pv-an-sub">
              Shoppers are split at random. The only difference between the two
              groups is the section.
            </p>
          </div>
        </div>
        {decided.length ? (
          <div className="pv-an-pairs">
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
          </div>
        ) : (
          <p className="pv-an-none pv-an-none--soft">
            {rows.length
              ? "Your tests need a little more data. Results show here as soon as a test has an answer."
              : "Start a test and the two groups appear here."}
          </p>
        )}
        <p className="pv-an-fine">
          <Icon name="check-circle" size={12} /> We call a winner only when
          we&apos;re at least {SURE_ENOUGH * 100}% sure, and only after each group has{" "}
          {MIN_VISITORS}+ visitors. Early numbers jump around, so too-early
          tests aren&apos;t shown here.
        </p>
      </section>

      <s-section>
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">Day by day</span>
            <h3 className="pv-an-h3">
              How often each group bought, since the test started
            </h3>
            <p className="pv-an-sub">
              Running totals: the lines settle as more shoppers come in. A gap
              that stays open is a real difference.
            </p>
          </div>
          {rows.length > 1 && (
            <div className="pv-seg pv-an-tpick" role="group" aria-label="Which test">
              <button type="button" className={trendTest === null ? "is-on" : ""} onClick={() => setTrendTest(null)}>
                All tests
              </button>
              {rows.map(({ widget }) => (
                <button
                  key={widget.code}
                  type="button"
                  className={trendTest === widget.code ? "is-on" : ""}
                  onClick={() => setTrendTest(widget.code)}
                >
                  {widget.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <TestTrendChart
          days={summary.series.map((point) => point.day)}
          tests={rows
            .filter(({ widget }) => trendTest === null || widget.code === trendTest)
            .map(({ widget }) => ({ code: widget.code, name: widget.name, test: widget.test }))}
        />
      </s-section>

      <section className="pv-an-table" aria-labelledby="pv-an-ttable-title">
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">
              <Icon name="flask" size={13} /> By test
            </span>
            <h3 id="pv-an-ttable-title" className="pv-an-h3">
              How each test is doing
            </h3>
            <p className="pv-an-sub">
              Click a test to see its details, also by device, or to switch it off.
            </p>
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="pv-an-none">
            <p>No section tests yet. Pick a section and switch its test on.</p>
            <s-button href="/app/ab-tests">Start a test</s-button>
          </div>
        ) : (
          <div className="pv-ap" role="table" aria-label="Results by test">
            <div className="pv-ap__row pv-ap__row--head" role="row">
              <span role="columnheader">Section</span>
              <span role="columnheader">Shown</span>
              <span role="columnheader">Hidden</span>
              <span role="columnheader">Bought, shown</span>
              <span role="columnheader">Bought, hidden</span>
              <span role="columnheader">Lift</span>
              <span role="columnheader">Sure</span>
              <span role="columnheader">Running</span>
            </div>
            {rows.map(({ widget, status, verdict }) => {
              const test = widget.test;
              const hasAnswer = status !== "too_early";
              const ran = test.startedAt
                ? Math.max(
                    1,
                    Math.round(
                      (Date.now() - new Date(test.startedAt).getTime()) / 864e5,
                    ),
                  )
                : null;
              return (
                <Link
                  key={widget.id}
                  to={`/app/ab-tests/${widget.id}`}
                  className="pv-ap__row"
                  role="row"
                  aria-label={`${widget.name}: test details`}
                >
                  <span role="cell" className="pv-ap__name">
                    <span className="pv-an-row__icon">
                      <Icon name={widget.icon} size={17} />
                    </span>
                    <span>
                      <b>{widget.name}</b>
                      <span
                        className={`pv-ap__health is-${HEALTH_OF_TONE[verdict.tone]}`}
                        title={verdict.text}
                      >
                        {verdict.label}
                      </span>
                    </span>
                  </span>
                  <span role="cell" data-label="Shown">
                    {num(test.showVisitors)}
                    <small>{test.split}% group</small>
                  </span>
                  <span role="cell" data-label="Hidden">
                    {num(test.holdVisitors)}
                    <small>{100 - test.split}% group</small>
                  </span>
                  <span role="cell" data-label="Bought, shown">
                    {hasAnswer ? (
                      percent(test.showConversion, 1)
                    ) : (
                      <span className="pv-ap__dash">—</span>
                    )}
                  </span>
                  <span role="cell" data-label="Bought, hidden">
                    {hasAnswer ? (
                      percent(test.holdConversion, 1)
                    ) : (
                      <span className="pv-ap__dash">—</span>
                    )}
                  </span>
                  <span role="cell" data-label="Lift">
                    {hasAnswer && test.lift !== null ? (
                      <span
                        className={`pv-ap__times ${status === "winning" ? "is-up" : status === "losing" ? "is-down" : ""}`}
                      >
                        {test.lift >= 0 ? "+" : "−"}
                        {percent(Math.abs(test.lift))}
                      </span>
                    ) : (
                      <span className="pv-ap__dash">—</span>
                    )}
                  </span>
                  <span role="cell" data-label="Sure">
                    {hasAnswer && test.confidence !== null ? (
                      sureLabel(sureOf(test.confidence))
                    ) : (
                      <span className="pv-ap__dash">—</span>
                    )}
                  </span>
                  <span role="cell" data-label="Running">
                    {ran ? `${ran} ${ran === 1 ? "day" : "days"}` : "—"}
                    {test.startedAt && (
                      <small>since {dayLabel(test.startedAt)}</small>
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <Link to="/app/ab-tests" className="pv-an-cta">
        <span className="pv-an-cta__icon">
          <Icon name="flask" size={20} />
        </span>
        <span>
          <b>Manage your tests</b>
          <small>
            Start or stop a test, or change how many shoppers see the section.
            50% gives an answer fastest.
          </small>
        </span>
        <Icon name="arrow" size={18} />
      </Link>
    </>
  );
}

/* ---------- Insights ---------- */

function Insights({ items }: { items: Insight[] }) {
  return (
    <section className="pv-an-insights" aria-label="Insights">
      {items.map((item) => (
        <article key={item.title} className={`pv-an-insight is-${item.tone}`}>
          <span className="pv-an-insight__icon">
            <Icon name={item.icon} size={16} />
          </span>
          <div>
            <b>{item.title}</b>
            <p>{item.text}</p>
            {item.href && (
              <Link to={item.href} className="pv-an-insight__link">
                {item.cta} <Icon name="arrow" size={13} />
              </Link>
            )}
          </div>
        </article>
      ))}
    </section>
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
  who = ["Saw ELX", "Didn\u2019t"],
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
  /** No real difference (an A/B test without a clear answer): a grey pill, not green or red. */
  flat?: boolean;
}) {
  if (seen === null || unseen === null) return null;
  const top = Math.max(seen, unseen, 1e-9);
  const lift = unseen > 0 ? seen / unseen - 1 : null;
  const prevDelta = previous ? seen / previous - 1 : null;
  return (
    <div className="pv-an-pair">
      <div className="pv-an-pair__head">
        <span>
          {label} <Tip text={tip} label={label} />
        </span>
        {lift !== null && Math.abs(lift) >= 0.01 && (
          <span
            className={`pv-an-pair__lift ${flat ? "is-flat" : lift > 0 ? "is-up" : "is-down"}`}
          >
            {lift > 0 ? "+" : "−"}
            {percent(Math.abs(lift))} {suffix}
          </span>
        )}
      </div>
      <div className="pv-an-pair__row">
        <span className="pv-an-pair__who">{who[0]}</span>
        <span className="pv-an-pair__track">
          <i className="is-seen" style={{ width: `${(seen / top) * 100}%` }} />
        </span>
        <b>{format(seen)}</b>
      </div>
      <div className="pv-an-pair__row">
        <span className="pv-an-pair__who">{who[1]}</span>
        <span className="pv-an-pair__track">
          <i style={{ width: `${(unseen / top) * 100}%` }} />
        </span>
        <b className="is-muted">{format(unseen)}</b>
      </div>
      {prevDelta !== null && Math.abs(prevDelta) >= 0.005 && (
        <small className="pv-an-pair__prev">
          {prevDelta > 0 ? "▲" : "▼"} {percent(Math.abs(prevDelta))} vs previous
          period (saw ELX)
        </small>
      )}
    </div>
  );
}

function SeenVsNot({
  compare,
  previous,
  currency,
}: {
  compare: StoreCompare;
  previous: StoreCompare;
  currency: string;
}) {
  return (
    <section className="pv-an-vs" aria-labelledby="pv-an-vs-title">
      <div className="pv-an-card-head">
        <div>
          <span className="pv-an-eyebrow">
            <Icon name="users" size={13} /> Saw a section vs didn&apos;t
          </span>
          <h3 id="pv-an-vs-title" className="pv-an-h3">
            {compare.times !== null && compare.times > 1.05
              ? `Shoppers who saw ELX bought ${timesLabel(compare.times)} as often`
              : "How shoppers who saw ELX compare"}
          </h3>
          <p className="pv-an-sub">
            Your whole store, split in two: shoppers who saw at least one ELX
            section, and shoppers who didn&apos;t.
          </p>
        </div>
      </div>
      {compare.ready ? (
        <div className="pv-an-pairs">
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
        </div>
      ) : (
        <p className="pv-an-none pv-an-none--soft">
          Counting visitors started with this update. This comparison fills in
          after a day or two of shoppers.
        </p>
      )}
      <p className="pv-an-fine">
        <Icon name="search" size={12} /> Shoppers who see a section may already
        be keener to buy, so this shows a link, not proof. An{" "}
        <Link to="/app/ab-tests">A/B test</Link> gives proof.
      </p>
    </section>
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
  // This page shows real numbers, so the detail page opens on them too.
  const [params] = useSearchParams();
  // The section's page opens with the same period and device.
  const detailQuery = `?${new URLSearchParams({
    example: "0",
    ...Object.fromEntries([...params].filter(([key]) => key === "range" || key === "device")),
  })}`;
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
  const maxRevenue = Math.max(1, ...widgets.map((w) => w.totals.revenue));

  return (
    <section className="pv-an-table" aria-labelledby="pv-an-table-title">
      <div className="pv-an-card-head">
        <div>
          <span className="pv-an-eyebrow">
            <Icon name="trophy" size={13} /> By section
          </span>
          <h3 id="pv-an-table-title" className="pv-an-h3">
            How each section performs
          </h3>
          <p className="pv-an-sub">
            Tracked automatically, no test needed. Click a section for its full
            story.
          </p>
        </div>
        <label className="pv-an-sort">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SortKey);
              setTablePage(1);
            }}
          >
            {COLUMNS.map((column) => (
              <option key={column.key} value={column.key}>
                {column.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {widgets.length === 0 ? (
        <div className="pv-an-none">
          <p>
            {widgetCount === 0
              ? "You haven't created a section yet."
              : "None of your sections has been seen by a shopper in this period."}
          </p>
          <s-button href={widgetCount === 0 ? "/app/library" : "/app/widgets"}>
            {widgetCount === 0 ? "Browse sections" : "Open my sections"}
          </s-button>
        </div>
      ) : (
        <div
          className="pv-ap"
          role="table"
          aria-label={`Results by section, last ${days} days`}
        >
          <div className="pv-ap__row pv-ap__row--head" role="row">
            <span role="columnheader">Section</span>
            {COLUMNS.map((column) => (
              <span
                role="columnheader"
                key={column.key}
                aria-sort={sort === column.key ? "descending" : undefined}
              >
                <button
                  type="button"
                  className={`pv-ap__sort${sort === column.key ? " is-on" : ""}`}
                  onClick={() => {
                    setSort(column.key);
                    setTablePage(1);
                  }}
                >
                  {column.label}
                  {sort === column.key && <span aria-hidden="true"> ↓</span>}
                </button>
                <Tip text={column.tip} label={column.label} />
              </span>
            ))}
            <span role="columnheader">Trend</span>
          </div>
          {shown.map(({ widget, m, health }) => (
            <Link
              key={widget.id}
              to={`/app/analytics/${widget.id}${detailQuery}`}
              className="pv-ap__row"
              role="row"
              aria-label={`${widget.name}: see details`}
            >
              <span role="cell" className="pv-ap__name">
                <span className="pv-an-row__icon">
                  <Icon name={widget.icon} size={17} />
                </span>
                <span>
                  <b>{widget.name}</b>
                  <span
                    className={`pv-ap__health is-${health.tone}`}
                    title={health.tip}
                  >
                    <Icon name={health.icon} size={11} /> {health.label}
                  </span>
                </span>
              </span>
              <span role="cell" data-label="Saw it">
                {num(m.viewers)}
              </span>
              <span role="cell" data-label="Used it">
                {m.used === null ? (
                  <span className="pv-ap__dash">—</span>
                ) : (
                  percent(m.used, 1)
                )}
                {m.used !== null && (
                  <small>{num(widget.totals.interactions)}</small>
                )}
              </span>
              <span role="cell" data-label="Bought">
                {m.conversion === null ? (
                  <span className="pv-ap__dash">—</span>
                ) : (
                  percent(m.conversion, 1)
                )}
                <small>
                  {num(widget.totals.orders)}{" "}
                  {widget.totals.orders === 1 ? "order" : "orders"}
                </small>
              </span>
              <span role="cell" data-label="Revenue" className="pv-an-row__rev">
                <b>{money(widget.totals.revenue, currency)}</b>
                {widget.totals.revenue > 0 && (
                  <span className="pv-an-row__bar" aria-hidden="true">
                    <i
                      style={{
                        width: `${(widget.totals.revenue / maxRevenue) * 100}%`,
                      }}
                    />
                  </span>
                )}
              </span>
              <span role="cell" data-label="Per visitor">
                {m.rpv === null ? (
                  <span className="pv-ap__dash">—</span>
                ) : (
                  money(m.rpv, currency, true)
                )}
                {m.aov !== null && (
                  <small>{money(m.aov, currency)} avg order</small>
                )}
              </span>
              <span role="cell" data-label="vs no ELX">
                {m.times === null ? (
                  <span className="pv-ap__dash">—</span>
                ) : (
                  <span
                    className={`pv-ap__times ${m.times >= 1.05 ? "is-up" : m.times < 0.95 ? "is-down" : ""}`}
                  >
                    {timesLabel(m.times)}
                  </span>
                )}
              </span>
              <span role="cell" data-label="Trend" className="pv-ap__spark">
                {widget.series.some((point) => point.revenue > 0) ? (
                  <Sparkline
                    series={widget.series}
                    label={`${widget.name}: daily revenue trend`}
                  />
                ) : (
                  <span className="pv-ap__dash" title="No revenue yet">
                    —
                  </span>
                )}
              </span>
            </Link>
          ))}
          {seenRows.length === 0 && (
            <p className="pv-ap__empty">
              No shopper has seen a section in this period yet.
            </p>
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
                scrollToEl(document.getElementById("pv-an-table-title"));
              }}
            />
          )}
          {unseen.length > 0 && (
            <details className="pv-ap-unseen">
              <summary>
                <Icon name="eye" size={14} />
                <span>
                  <b>{unseen.length} not seen yet</b> · no shopper saw{" "}
                  {unseen.length === 1 ? "it" : "them"} in this period. Check
                  they&apos;re on your theme with the right section ID.
                </span>
              </summary>
              <div className="pv-ap-unseen__list">
                {unseen.map(({ widget }) => (
                  <Link
                    key={widget.id}
                    to={`/app/analytics/${widget.id}${detailQuery}`}
                    className="pv-ap-unseen__item"
                  >
                    <Icon name={widget.icon} size={14} /> {widget.name}
                  </Link>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) || error instanceof Response)
    return boundary.error(error);
  return (
    <s-page {...CLASSIC} heading="Analytics">
      <s-banner tone="critical" heading="Your numbers couldn't load">
        Something went wrong while building this page. Reload in a minute; your
        data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
