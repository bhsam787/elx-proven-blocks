import { useEffect, useMemo, useState } from "react";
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
import { Icon } from "../components/Icon";
import { MetricExplainer, SORT_EVENT } from "../components/MetricExplainer";
import { Pager } from "../components/Pager";
import { ElxBotStage, type ElxBotLine } from "../components/ElxBot";
import {
  GLOSSARY,
  Kpi,
  RANGES,
  Sparkline,
  Tip,
  TrendChart,
  change,
  compareStore,
  healthOf,
  insightsOf,
  metricsOf,
  money,
  num,
  percent,
  timesLabel,
  type Insight,
  type StoreCompare,
} from "../components/analytics-ui";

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
  // Without real numbers the page shows labelled example data, unless the
  // merchant switched it off (?example=0).
  const example = params.get("example") === "1" || (!hasData && params.get("example") !== "0");
  return {
    range,
    hasData,
    failed,
    example,
    widgetCount: infos.length,
    pixel: summary?.pixel ?? "active",
    summary: example ? sampleAnalyticsSummary(range, infos) : summary,
  };
};

/* ---------- Bot ---------- */

function botLines(summary: AnalyticsSummary, days: number, compare: StoreCompare, top?: WidgetStats): ElxBotLine[] {
  const { totals, previous, currency } = summary;
  if (totals.views === 0)
    return [
      { text: "No numbers yet. As soon as shoppers see your sections, I'll tell you how they're doing.", pose: "think" },
      { text: "Tip: add a section to your theme, then come back in a day or two.", pose: "point" },
    ];
  const lines: ElxBotLine[] = [
    { text: `In the last ${days} days, shoppers saw your ELX sections ${num(totals.views)} times.`, pose: "wave" },
  ];
  if (totals.orders > 0)
    lines.push({
      text: `Those shoppers placed ${num(totals.orders)} orders worth ${money(totals.revenue, currency)}.`,
      pose: "celebrate",
    });
  if (compare.times !== null && compare.times > 1.05)
    lines.push({ text: `They bought ${timesLabel(compare.times)} as often as shoppers who didn't see one!`, pose: "cheer" });
  const delta = change(totals.revenue, previous.revenue);
  if (delta !== null && delta > 0.005)
    lines.push({ text: `That's ${percent(delta)} more revenue than the ${days} days before.`, pose: "dance" });
  if (top && top.totals.revenue > 0)
    lines.push({ text: `${top.name} is your top earner: ${money(top.totals.revenue, currency)}.`, pose: "point" });
  lines.push({ text: "Want proof a section causes it? Run an A/B test and I'll keep score.", pose: "think" });
  return lines;
}

/* ---------- Page ---------- */

export default function Analytics() {
  const { range, hasData, failed, example, summary, pixel, widgetCount } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const loading = navigation.state === "loading" && navigation.location?.pathname === "/app/analytics";
  const days = RANGES.find((item) => item.id === range)?.days ?? 30;

  const href = (next: Record<string, string | null>) => {
    const search = new URLSearchParams(params);
    Object.entries(next).forEach(([key, value]) => (value === null ? search.delete(key) : search.set(key, value)));
    const query = search.toString();
    return `/app/analytics${query ? `?${query}` : ""}`;
  };

  return (
    <s-page heading="Analytics" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/ab-tests">
        A/B tests
      </s-button>
      <div className={`pv-stack pv-home pv-an${loading ? " is-loading" : ""}`} aria-busy={loading}>
        <div className="pv-an-bar">
          <div>
            <span className="pv-an-eyebrow">
              <Icon name="trend" size={13} /> Your results
            </span>
            <h2 className="pv-an-bar__title">How your ELX sections perform</h2>
          </div>
          <div className="pv-an-bar__tools">
            {!hasData && (
              <Link
                to={href({ example: example ? "0" : null })}
                className={`pv-an-example${example ? " is-on" : ""}`}
                role="switch"
                aria-checked={example}
                preventScrollReset
              >
                <i aria-hidden="true" /> Example data
              </Link>
            )}
            <nav className="pv-an-range" aria-label="Period">
              {RANGES.map((item) => (
                <Link
                  key={item.id}
                  to={href({ range: item.id === "30d" ? null : item.id })}
                  className={item.id === range ? "is-on" : undefined}
                  aria-current={item.id === range ? "true" : undefined}
                  preventScrollReset
                >
                  {item.label}
                </Link>
              ))}
              {loading && <s-spinner size="base" accessibilityLabel="Loading" />}
            </nav>
          </div>
        </div>

        {failed && (
          <s-banner tone="critical" heading="Your numbers couldn't load">
            Something went wrong on our side. Reload the page in a minute; your data is safe.
          </s-banner>
        )}
        {example && (
          <s-banner tone="info" heading="Example data">
            You&apos;re looking at example data. Real numbers appear as soon as shoppers see your sections.
          </s-banner>
        )}
        {!example && pixel !== "active" && !failed && (
          <s-banner tone="warning" heading={pixel === "missing" ? "Tracking isn't set up yet" : "Tracking stopped working"}>
            {pixel === "missing"
              ? "Open the app once more to finish setup. Until then we can't count views or orders."
              : "We couldn't receive data from your store recently. Open the app once more to repair it. Still stuck? Write to us from the Help page."}
          </s-banner>
        )}

        {summary && (!failed || example) ? (
          <Dashboard summary={summary} days={days} example={example} widgetCount={widgetCount} />
        ) : (
          !failed && <EmptyState />
        )}

        <MetricExplainer />
      </div>
    </s-page>
  );
}

function EmptyState() {
  return (
    <section className="pv-an-empty">
      <ElxBotStage pose="think">No numbers yet. Add a section to your theme and I&apos;ll start counting.</ElxBotStage>
      <div>
        <h3>Your results will show here</h3>
        <p>
          Once shoppers see your ELX sections, you&apos;ll see how many saw them, how many clicked and the orders
          they placed.
        </p>
        <Link to="/app/widgets" className="pv-pill pv-pill--primary">
          Open my sections <Icon name="arrow" size={15} />
        </Link>
      </div>
    </section>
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
    () => [...summary.widgets].sort((a, b) => b.totals.revenue - a.totals.revenue || b.totals.views - a.totals.views),
    [summary.widgets],
  );
  const used = totals.views ? Math.min(1, totals.interactions / totals.views) : 0;
  const insights = insightsOf(summary.widgets, compare, totals, previous.revenue, currency, days);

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
                  Shoppers who saw your sections spent <span>{money(totals.revenue, currency)}</span>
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
                They bought <b>{timesLabel(compare.times)}</b> as often as shoppers who didn&apos;t see an ELX section.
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
            hint={totals.views ? `${percent(used, 1)} of shoppers who saw one` : "Clicks, taps and opens"}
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

      <SeenVsNot compare={compare} previous={prevCompare} currency={currency} example={example} />

      <s-section>
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">Day by day</span>
            <h3 className="pv-an-h3">Revenue and orders from shoppers who saw your sections</h3>
          </div>
        </div>
        <TrendChart series={summary.series} markers={summary.markers} currency={currency} rangeDays={days} />
      </s-section>

      <SectionTable widgets={sorted} currency={currency} unseenConv={compare.unseenConv} widgetCount={widgetCount} days={days} />

      <Link to="/app/ab-tests" className="pv-an-cta">
        <span className="pv-an-cta__icon">
          <Icon name="flask" size={20} />
        </span>
        <span>
          <b>Want proof? Run an A/B test.</b>
          <small>
            These numbers compare shoppers who saw a section with shoppers who didn&apos;t. A test hides a section from
            some shoppers at random, so you know the section itself made the difference.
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
}: {
  label: string;
  tip: string;
  seen: number | null;
  unseen: number | null;
  format: (n: number) => string;
  previous: number | null;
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
          <span className={`pv-an-pair__lift ${lift > 0 ? "is-up" : "is-down"}`}>
            {lift > 0 ? "+" : "−"}
            {percent(Math.abs(lift))} with ELX
          </span>
        )}
      </div>
      <div className="pv-an-pair__row">
        <span className="pv-an-pair__who">Saw ELX</span>
        <span className="pv-an-pair__track">
          <i className="is-seen" style={{ width: `${(seen / top) * 100}%` }} />
        </span>
        <b>{format(seen)}</b>
      </div>
      <div className="pv-an-pair__row">
        <span className="pv-an-pair__who">Didn&apos;t</span>
        <span className="pv-an-pair__track">
          <i style={{ width: `${(unseen / top) * 100}%` }} />
        </span>
        <b className="is-muted">{format(unseen)}</b>
      </div>
      {prevDelta !== null && Math.abs(prevDelta) >= 0.005 && (
        <small className="pv-an-pair__prev">
          {prevDelta > 0 ? "▲" : "▼"} {percent(Math.abs(prevDelta))} vs previous period (saw ELX)
        </small>
      )}
    </div>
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
            Your whole store, split in two: shoppers who saw at least one ELX section, and shoppers who didn&apos;t.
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
          {example
            ? "Not enough visitors yet."
            : "Counting visitors started with this update. This comparison fills in after a day or two of shoppers."}
        </p>
      )}
      <p className="pv-an-fine">
        <Icon name="search" size={12} /> Shoppers who see a section may already be keener to buy, so this shows a link,
        not proof. An <Link to="/app/ab-tests">A/B test</Link> gives proof.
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
          sort === "revenue" ? row.widget.totals.revenue : sort === "viewers" ? row.m.viewers : (row.m[sort] ?? -1);
        return value(b) - value(a) || b.widget.totals.views - a.widget.totals.views;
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
          <p className="pv-an-sub">Tracked automatically, no test needed. Click a section for its full story.</p>
        </div>
        <label className="pv-an-sort">
          <span>Sort by</span>
          <select value={sort} onChange={(event) => {
              setSort(event.target.value as SortKey);
              setTablePage(1);
            }}>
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
          <Link to={widgetCount === 0 ? "/app/library" : "/app/widgets"} className="pv-pill pv-pill--secondary">
            {widgetCount === 0 ? "Browse sections" : "Open my sections"}
          </Link>
        </div>
      ) : (
        <div className="pv-ap" role="table" aria-label={`Results by section, last ${days} days`}>
          <div className="pv-ap__row pv-ap__row--head" role="row">
            <span role="columnheader">Section</span>
            {COLUMNS.map((column) => (
              <span role="columnheader" key={column.key} aria-sort={sort === column.key ? "descending" : undefined}>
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
              to={`/app/analytics/${widget.id}`}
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
                  <span className={`pv-ap__health is-${health.tone}`} title={health.tip}>
                    <Icon name={health.icon} size={11} /> {health.label}
                  </span>
                </span>
              </span>
              <span role="cell" data-label="Saw it">
                {num(m.viewers)}
              </span>
              <span role="cell" data-label="Used it">
                {m.used === null ? <span className="pv-ap__dash">—</span> : percent(m.used, 1)}
                {m.used !== null && <small>{num(widget.totals.interactions)}</small>}
              </span>
              <span role="cell" data-label="Bought">
                {m.conversion === null ? <span className="pv-ap__dash">—</span> : percent(m.conversion, 1)}
                <small>
                  {num(widget.totals.orders)} {widget.totals.orders === 1 ? "order" : "orders"}
                </small>
              </span>
              <span role="cell" data-label="Revenue" className="pv-an-row__rev">
                <b>{money(widget.totals.revenue, currency)}</b>
                {widget.totals.revenue > 0 && (
                  <span className="pv-an-row__bar" aria-hidden="true">
                    <i style={{ width: `${(widget.totals.revenue / maxRevenue) * 100}%` }} />
                  </span>
                )}
              </span>
              <span role="cell" data-label="Per visitor">
                {m.rpv === null ? <span className="pv-ap__dash">—</span> : money(m.rpv, currency, true)}
                {m.aov !== null && <small>{money(m.aov, currency)} avg order</small>}
              </span>
              <span role="cell" data-label="vs no ELX">
                {m.times === null ? (
                  <span className="pv-ap__dash">—</span>
                ) : (
                  <span className={`pv-ap__times ${m.times >= 1.05 ? "is-up" : m.times < 0.95 ? "is-down" : ""}`}>
                    {timesLabel(m.times)}
                  </span>
                )}
              </span>
              <span role="cell" data-label="Trend" className="pv-ap__spark">
                {widget.series.some((point) => point.revenue > 0) ? (
                  <Sparkline series={widget.series} label={`${widget.name}: daily revenue trend`} />
                ) : (
                  <span className="pv-ap__dash" title="No revenue yet">—</span>
                )}
              </span>
            </Link>
          ))}
          {seenRows.length === 0 && (
            <p className="pv-ap__empty">No shopper has seen a section in this period yet.</p>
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
                document.getElementById("pv-an-table-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
          )}
          {unseen.length > 0 && (
            <details className="pv-ap-unseen">
              <summary>
                <Icon name="eye" size={14} />
                <span>
                  <b>{unseen.length} not seen yet</b> · no shopper saw {unseen.length === 1 ? "it" : "them"} in this
                  period. Check they're on your theme with the right section ID.
                </span>
              </summary>
              <div className="pv-ap-unseen__list">
                {unseen.map(({ widget }) => (
                  <Link key={widget.id} to={`/app/analytics/${widget.id}`} className="pv-ap-unseen__item">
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
  if (isRouteErrorResponse(error) || error instanceof Response) return boundary.error(error);
  return (
    <s-page heading="Analytics">
      <s-banner tone="critical" heading="Your numbers couldn't load">
        Something went wrong while building this page. Reload in a minute; your data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
