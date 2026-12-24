import type { ReactNode } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, Link, useLoaderData, useNavigation, useRouteError, useSearchParams } from "react-router";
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
import { sampleDeviceReport } from "../services/analytics.server";
import { sectionDevices } from "../services/device-stats.server";
import { deviceFilterOf, type DeviceReport } from "../utils/device";
import { DeviceCard, DevicePicker } from "../components/DeviceReport";
import { findSection } from "../sections/catalog";
import { Icon } from "../components/Icon";
import {
  GLOSSARY,
  Kpi,
  RANGES,
  Tip,
  TrendChart,
  compareStore,
  dayLabel,
  healthOf,
  metricsOf,
  money,
  num,
  percent,
  timesLabel,
  verdictOf,
} from "../components/analytics-ui-classic";

/** Old-main look: scopes p-analytics-classic.css (s-page types have no className). */
const CLASSIC = { className: "pv-an-classic" } as Record<never, never>;

/** One section's full story: funnel, daily chart, before vs after. */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const widget = shop.widgets.find((w) => w.id === params.widgetId);
  if (!widget) throw new Response("Section not found", { status: 404 });
  const search = new URL(request.url).searchParams;
  const raw = search.get("range");
  const range: Range = isRange(raw) ? raw : "30d";
  const device = deviceFilterOf(search.get("device"));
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
    summary = await getAnalyticsSummary(shop.id, range, device);
  } catch (error) {
    console.error(`Section analytics failed for ${session.shop}`, error);
  }
  // Example data is on by default (for now); ?example=0 shows the real numbers.
  const example = search.get("example") !== "0";
  let beforeAfter: BeforeAfter | null = null;
  if (example) {
    summary = sampleAnalyticsSummary(range, [info], device);
    beforeAfter = sampleBeforeAfter(widget.code, summary.widgets[0]?.firstSeen);
  } else if (summary) {
    beforeAfter = await getBeforeAfter(shop.id, widget.code, device).catch(() => null);
  }
  const stats = summary?.widgets.find((w) => w.id === widget.id) ?? null;
  const devices: DeviceReport | null = example
    ? sampleDeviceReport(range, [info])
    : await sectionDevices(shop.id, RANGES.find((item) => item.id === range)?.days ?? 30, widget.code).catch(() => null);
  return {
    range,
    example,
    info,
    stats,
    summary,
    beforeAfter,
    device,
    devices,
    isTop: !!stats && stats.totals.revenue > 0 && !!summary && summary.widgets.every((w) => w.totals.revenue <= stats.totals.revenue),
  };
};

export default function SectionAnalytics() {
  const { range, example, info, stats, summary, beforeAfter, isTop, device, devices } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const loading = navigation.state === "loading";
  const days = RANGES.find((item) => item.id === range)?.days ?? 30;
  const href = (next: Record<string, string | null>) => {
    const search = new URLSearchParams(params);
    Object.entries(next).forEach(([key, value]) => (value === null ? search.delete(key) : search.set(key, value)));
    const query = search.toString();
    return `/app/analytics/${info.id}${query ? `?${query}` : ""}`;
  };

  return (
    <s-page {...CLASSIC} heading={info.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/analytics">
        Analytics
      </s-link>
      <s-button slot="primary-action" variant="primary" href={`/app/widgets/${info.id}`}>
        Edit section
      </s-button>
      <div className={`pv-stack pv-home pv-an${loading ? " is-loading" : ""}`} aria-busy={loading}>
        <div className="pv-an-bar">
          <div className="pv-an-detail__title">
            <span className="pv-an-row__icon pv-an-row__icon--lg">
              <Icon name={info.icon} size={22} />
            </span>
            <div>
              <span className="pv-an-eyebrow">
                {info.sectionName} · <code>{info.code}</code>
              </span>
              <h2 className="pv-an-bar__title">{info.name}</h2>
            </div>
          </div>
          <div className="pv-an-bar__tools">
          <DevicePicker device={device} href={href} />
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
          </nav>
          </div>
        </div>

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
            devices={
              devices && (
                <DeviceCard report={devices} device={device} href={href} currency={summary.currency} used="Used it" from={summary.from} />
              )
            }
          />
        )}
      </div>
    </s-page>
  );
}

function Detail({
  stats,
  summary,
  beforeAfter,
  days,
  isTop,
  example,
  devices,
}: {
  stats: WidgetStats;
  summary: AnalyticsSummary;
  beforeAfter: BeforeAfter | null;
  days: number;
  isTop: boolean;
  example: boolean;
  devices: ReactNode;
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
      <section className={`pv-an-health is-${health.tone}`}>
        <span className="pv-an-health__icon">
          <Icon name={health.icon} size={18} />
        </span>
        <div>
          <b>{health.label}</b>
          <p>{health.tip}</p>
        </div>
        {stats.firstSeen && <small>Live since {dayLabel(stats.firstSeen)}</small>}
      </section>

      <dl className="pv-an-kpis pv-an-kpis--card">
        <Kpi label="Shoppers who saw it" hint="Once per shopper a day" tip={GLOSSARY.saw} value={t.views} previous={p.views} format={num} days={days} icon="eye" />
        <Kpi
          label="Revenue"
          hint={`${num(t.orders)} ${t.orders === 1 ? "order" : "orders"} from those shoppers`}
          tip={GLOSSARY.revenue}
          value={t.revenue}
          previous={p.revenue}
          format={(n) => money(n, currency)}
          days={days}
          accent
          icon="trend"
        />
        <Kpi
          label="Bought something"
          hint={m.times !== null ? `${timesLabel(m.times)} as often as shoppers without ELX` : "Share of viewers who ordered"}
          tip={GLOSSARY.conversion}
          value={(m.conversion ?? 0) * 100}
          previous={p.views ? (p.orders / p.views) * 100 : 0}
          format={(n) => `${n.toFixed(1)}%`}
          days={days}
          icon="cart"
        />
        <Kpi
          label="Revenue per visitor"
          hint={m.aov !== null ? `${money(m.aov, currency)} average order` : "Money per shopper who saw it"}
          tip={GLOSSARY.rpv}
          value={m.rpv ?? 0}
          previous={p.views ? p.revenue / p.views : 0}
          format={(n) => money(n, currency, true)}
          days={days}
          icon="bolt"
        />
      </dl>

      {devices}

      <div className="pv-an-split">
        <Funnel stats={stats} />
        <BeforeAfterCard data={beforeAfter} currency={currency} example={example} />
      </div>

      <s-section>
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">Day by day</span>
            <h3 className="pv-an-h3">Revenue and orders from shoppers who saw {stats.name}</h3>
          </div>
        </div>
        <TrendChart
          series={stats.series}
          markers={[]}
          currency={currency}
          rangeDays={days}
          subject={`orders where the shopper saw ${stats.name}`}
        />
      </s-section>

      <Link to={`/app/ab-tests/${stats.id}`} className={`pv-an-cta${testing ? ` is-${verdict.tone}` : ""}`}>
        <span className="pv-an-cta__icon">
          <Icon name="flask" size={20} />
        </span>
        <span>
          {testing ? (
            <>
              <b>
                A/B test: {verdict.label}
              </b>
              <small>{verdict.text}</small>
            </>
          ) : (
            <>
              <b>Want proof? Run an A/B test on {stats.name}.</b>
              <small>
                The numbers above compare shoppers who saw it with shoppers who didn&apos;t. A test hides it from some
                shoppers at random, so you know the section itself made the difference.
              </small>
            </>
          )}
        </span>
        <Icon name="arrow" size={18} />
      </Link>
    </>
  );
}

function Funnel({ stats }: { stats: WidgetStats }) {
  const t = stats.totals;
  const steps = [
    { label: "Saw it", value: t.views, icon: "eye", tip: GLOSSARY.saw },
    { label: "Used it", value: t.interactions, icon: "bolt", tip: GLOSSARY.used },
    { label: "Added to cart", value: t.addToCarts, icon: "cart", tip: GLOSSARY.addToCarts },
    { label: "Ordered", value: t.orders, icon: "check-circle", tip: GLOSSARY.orders },
  ];
  const top = Math.max(1, t.views);
  return (
    <section className="pv-an-funnel" aria-labelledby="pv-an-funnel-title">
      <span className="pv-an-eyebrow">
        <Icon name="layers" size={13} /> Shopper journey
      </span>
      <h3 id="pv-an-funnel-title" className="pv-an-h3">
        From seeing it to buying
      </h3>
      <ol>
        {steps.map((step, index) => {
          const share = step.value / top;
          return (
            <li key={step.label}>
              <span className="pv-an-funnel__label">
                <Icon name={step.icon} size={14} /> {step.label} <Tip text={step.tip} label={step.label} />
              </span>
              <span className="pv-an-funnel__track">
                <i style={{ width: `${Math.max(step.value ? 1.5 : 0, share * 100)}%` }} />
              </span>
              <span className="pv-an-funnel__value">
                <b>{num(step.value)}</b>
                {index > 0 && <small>{t.views ? percent(share, 1) : "—"}</small>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="pv-an-fine">
        Some sections have nothing to click or add, so &quot;Used it&quot; and &quot;Added to cart&quot; can be zero.
        Orders count shoppers who bought within 7 days.
      </p>
    </section>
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
    <section className="pv-an-ba" aria-labelledby="pv-an-ba-title">
      <span className="pv-an-eyebrow">
        <Icon name="clock" size={13} /> Before vs after
      </span>
      <h3 id="pv-an-ba-title" className="pv-an-h3">
        Your whole store, before and since it went live
      </h3>
      {ready && data ? (
        <>
          <p className="pv-an-sub">
            {data.beforeDays} days before {data.firstSeen ? dayLabel(data.firstSeen) : "launch"} vs {data.afterDays}{" "}
            days since.
          </p>
          <div className="pv-an-ba__rows">
            {rows.map((row) => {
              const delta = row.before ? row.after / row.before - 1 : null;
              const top = Math.max(row.before, row.after, 1e-9);
              return (
                <div key={row.label} className="pv-an-ba__row">
                  <div className="pv-an-pair__head">
                    <span>
                      {row.label} <Tip text={row.tip} label={row.label} />
                    </span>
                    {delta !== null && Math.abs(delta) >= 0.005 && (
                      <span className={`pv-an-pair__lift ${delta > 0 ? "is-up" : "is-down"}`}>
                        {delta > 0 ? "+" : "−"}
                        {percent(Math.abs(delta))}
                      </span>
                    )}
                  </div>
                  <div className="pv-an-pair__row">
                    <span className="pv-an-pair__who">Before</span>
                    <span className="pv-an-pair__track">
                      <i style={{ width: `${(row.before / top) * 100}%` }} />
                    </span>
                    <b className="is-muted">{row.format(row.before)}</b>
                  </div>
                  <div className="pv-an-pair__row">
                    <span className="pv-an-pair__who">Since</span>
                    <span className="pv-an-pair__track">
                      <i className="is-seen" style={{ width: `${(row.after / top) * 100}%` }} />
                    </span>
                    <b>{row.format(row.after)}</b>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="pv-an-fine">
            Seasons, sales and ads move these numbers too, so treat this as a hint. An A/B test gives proof.
          </p>
        </>
      ) : (
        <div className="pv-an-none pv-an-none--soft">
          <Icon name="clock" size={22} />
          <p>
            {example
              ? "Not enough history yet."
              : !data?.firstSeen
                ? "This section hasn't been seen by a shopper yet."
                : `Not enough history yet: we need at least 7 days of visitor counts before and after it went live (now ${data.beforeDays} before, ${data.afterDays} after).`}
          </p>
        </div>
      )}
    </section>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404)
    return (
      <s-page {...CLASSIC} heading="Section not found">
        <s-banner tone="warning" heading="This section doesn't exist anymore">
          It may have been deleted. <Link to="/app/analytics">Back to Analytics</Link>
        </s-banner>
      </s-page>
    );
  if (isRouteErrorResponse(error) || error instanceof Response) return boundary.error(error);
  return (
    <s-page {...CLASSIC} heading="Section analytics">
      <s-banner tone="critical" heading="These numbers couldn't load">
        Something went wrong while building this page. Reload in a minute; your data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
