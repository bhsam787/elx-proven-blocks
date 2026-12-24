/** Analytics → Bundles: how each bundle sells (always on, no test needed). */
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { BundleAnalyticsData, BundleNumbers } from "../services/bundle-analytics.server";
import type { DailyPoint } from "../services/analytics.server";
import { KIND_INFO } from "../bundles/lib";
import { DEVICES, type DeviceFilter } from "../utils/device";
import { sum, type StatTotals } from "../bundles/stats";
import { ElxBotStage, type ElxBotLine } from "./ElxBot";
import { Icon } from "./Icon";
import { Pager } from "./PagerClassic";
import { Kpi, Sparkline, Tip, TrendChart, change, money, num, percent } from "./analytics-ui-classic";

export const BUNDLE_TIPS = {
  views: "Shoppers who had the bundle on their screen. Counted once per shopper a day.",
  selects: "Shoppers who picked a pack or an item in the bundle.",
  adds: "Shoppers who added the bundle to their cart.",
  orders: "Orders with the bundle in them.",
  revenue: "What shoppers paid for the bundle's items. Other items in the same order aren't counted.",
  perVisitor: "Bundle revenue divided by the shoppers who saw it. Good for comparing bundles.",
  perOrder: "What shoppers paid for the bundle in one order, on average.",
};
export const BUNDLE_STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: "Live", tone: "good" },
  paused: { label: "Paused", tone: "warn" },
  scheduled: { label: "Scheduled", tone: "wait" },
  draft: { label: "Draft", tone: "wait" },
};

/** A share of the shoppers who saw it; none when it can't be a share (older days could count one shopper twice). */
export const share = (part: number, whole: number) => (whole > 0 && part <= whole ? part / whole : null);
const Dash = () => <span className="pv-ap__dash">—</span>;

export function BundleKpis({ totals, previous, currency, days, card }: { totals: StatTotals; previous: StatTotals; currency: string; days: number; card?: boolean }) {
  const added = share(totals.adds, totals.views);
  const ordered = share(totals.orders, totals.views);
  return (
    <dl className={`pv-an-kpis${card ? " pv-an-kpis--card" : ""}`}>
      <Kpi label="Bundle revenue" hint={totals.orders ? `${money(totals.revenue / 100 / totals.orders, currency)} per order` : "Paid for bundle items"} tip={BUNDLE_TIPS.revenue} value={totals.revenue / 100} previous={previous.revenue / 100} format={(n) => money(n, currency)} days={days} accent icon="trend" />
      <Kpi label="Orders" hint={ordered !== null && totals.orders ? `${percent(ordered, 1)} of shoppers who saw it` : "With a bundle in them"} tip={BUNDLE_TIPS.orders} value={totals.orders} previous={previous.orders} format={num} days={days} icon="cart" />
      <Kpi label="Shoppers who saw it" hint="Once per shopper a day" tip={BUNDLE_TIPS.views} value={totals.views} previous={previous.views} format={num} days={days} icon="eye" />
      <Kpi label="Added to cart" hint={added !== null && totals.adds ? `${percent(added, 1)} of shoppers who saw it` : "Shoppers who added it"} tip={BUNDLE_TIPS.adds} value={totals.adds} previous={previous.adds} format={num} days={days} icon="bolt" />
    </dl>
  );
}

function botLines(bundles: BundleNumbers[], totals: StatTotals, previous: StatTotals, currency: string, days: number): ElxBotLine[] {
  if (!totals.views)
    return [
      { text: "No bundle numbers yet. As soon as shoppers see one, I'll start counting.", pose: "think" },
      { text: "Tip: publish a bundle and add the ELX Bundle block to your product page.", pose: "point" },
    ];
  const lines: ElxBotLine[] = [{ text: `Shoppers saw your bundles ${num(totals.views)} times in the last ${days} days.`, pose: "wave" }];
  if (bundles[0]?.totals.revenue) lines.push({ text: `${bundles[0].name} is your top bundle: ${money(bundles[0].totals.revenue / 100, currency)}.`, pose: "celebrate" });
  const delta = change(totals.revenue, previous.revenue);
  if (delta !== null && delta > 0.005) lines.push({ text: `That's ${percent(delta)} more bundle revenue than the ${days} days before.`, pose: "dance" });
  lines.push({ text: "Not sure about an offer? Test two versions and I'll keep score.", pose: "think" });
  return lines;
}

export function BundlesDashboard({
  data,
  days,
  range,
  device,
  devices,
}: {
  data: BundleAnalyticsData;
  days: number;
  range: string;
  device: DeviceFilter;
  /** The "By device" card. */
  devices: ReactNode;
}) {
  const { bundles, currency } = data;
  const totals = useMemo(() => sum(bundles.map((bundle) => bundle.totals)), [bundles]);
  const previous = useMemo(() => sum(bundles.map((bundle) => bundle.previous)), [bundles]);
  const series = useMemo(
    () =>
      (bundles[0]?.series ?? []).map(
        (point, index): DailyPoint => ({
          day: point.day,
          views: bundles.reduce((all, bundle) => all + bundle.series[index].views, 0),
          orders: bundles.reduce((all, bundle) => all + bundle.series[index].orders, 0),
          revenue: bundles.reduce((all, bundle) => all + bundle.series[index].revenue, 0),
        }),
      ),
    [bundles],
  );
  if (!bundles.length)
    return (
      <section className="pv-an-empty">
        <ElxBotStage pose="think">No bundles yet. Make one and I&apos;ll count every view, add and order.</ElxBotStage>
        <div>
          <h3>Your bundle results will show here</h3>
          <p>Quantity packs, sets, buy X get Y and boxes: see which offer shoppers pick and what it earns.</p>
          <s-button variant="primary" href="/app/bundles" icon="arrow-right">
            Create a bundle
          </s-button>
        </div>
      </section>
    );
  const live = bundles.filter((bundle) => bundle.status === "active").length;
  return (
    <>
      <section className="pv-an-hero" aria-labelledby="pv-an-bundles-title">
        <div className="pv-an-hero__main">
          <div className="pv-an-hero__copy">
            <span className="pv-hero2__hello">
              <i aria-hidden="true" />
              Last {days} days{device === "all" ? "" : ` · ${DEVICES.find((one) => one.id === device)?.label} only`}
            </span>
            <h2 id="pv-an-bundles-title" className="pv-an-hero__title">
              {totals.revenue > 0 ? (
                <>
                  Your bundles sold <span>{money(totals.revenue / 100, currency)}</span>
                </>
              ) : totals.views > 0 ? (
                <>
                  Shoppers see your bundles. <span>First order next</span>
                </>
              ) : (
                <>
                  Waiting for your <span>first shoppers</span>
                </>
              )}
            </h2>
            <p className="pv-an-hero__lead">
              {live} of {bundles.length} {bundles.length === 1 ? "bundle" : "bundles"} live.{" "}
              {totals.views
                ? `${num(totals.adds)} ${totals.adds === 1 ? "shopper" : "shoppers"} added one to the cart, ${num(totals.orders)} ${totals.orders === 1 ? "order has" : "orders have"} a bundle in ${totals.orders === 1 ? "it" : "them"}.`
                : "No shopper has seen a bundle in this period yet."}
            </p>
          </div>
          <div className="pv-an-hero__stage">
            <ElxBotStage lines={botLines(bundles, totals, previous, currency, days)} />
          </div>
        </div>
        <BundleKpis totals={totals} previous={previous} currency={currency} days={days} />
      </section>

      <s-section>
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">Day by day</span>
            <h3 className="pv-an-h3">Revenue and orders from your bundles</h3>
          </div>
        </div>
        <TrendChart series={series} markers={[]} currency={currency} rangeDays={days} subject="orders with a bundle" />
      </s-section>

      {devices}

      <BundleTable bundles={bundles} currency={currency} days={days} range={range} device={device} />

      <Link to="/app/analytics?view=tests" className="pv-an-cta" preventScrollReset>
        <span className="pv-an-cta__icon">
          <Icon name="flask" size={20} />
        </span>
        <span>
          <b>Which offer earns more? See your A/B test results.</b>
          <small>Show two versions of a bundle to different shoppers and keep the one that earns more per visitor.</small>
        </span>
        <Icon name="arrow" size={18} />
      </Link>
    </>
  );
}

type SortKey = "views" | "added" | "ordered" | "revenue" | "perVisitor" | "perOrder";
const COLUMNS: { key: SortKey; label: string; tip: string }[] = [
  { key: "views", label: "Saw it", tip: BUNDLE_TIPS.views },
  { key: "added", label: "Added", tip: BUNDLE_TIPS.adds },
  { key: "ordered", label: "Ordered", tip: BUNDLE_TIPS.orders },
  { key: "revenue", label: "Revenue", tip: BUNDLE_TIPS.revenue },
  { key: "perVisitor", label: "Per visitor", tip: BUNDLE_TIPS.perVisitor },
  { key: "perOrder", label: "Per order", tip: BUNDLE_TIPS.perOrder },
];
const PER_PAGE = 10;

function BundleTable({ bundles, currency, days, range, device }: { bundles: BundleNumbers[]; currency: string; days: number; range: string; device: DeviceFilter }) {
  const [sort, setSort] = useState<SortKey>("revenue");
  const [page, setPage] = useState(1);
  const sortBy = (key: SortKey) => {
    setSort(key);
    setPage(1);
  };
  const query = new URLSearchParams({ ...(range === "30d" ? {} : { range }), ...(device === "all" ? {} : { device }) }).toString();
  const to = (id: string) => `/app/analytics/bundle/${id}${query ? `?${query}` : ""}`;
  const rows = bundles
    .map((bundle) => {
      const t = bundle.totals;
      const values: Record<SortKey, number | null> = {
        views: t.views,
        added: share(t.adds, t.views),
        ordered: share(t.orders, t.views),
        revenue: t.revenue / 100,
        perVisitor: t.views ? t.revenue / 100 / t.views : null,
        perOrder: t.orders ? t.revenue / 100 / t.orders : null,
      };
      return { bundle, values };
    })
    .sort((a, b) => (b.values[sort] ?? -1) - (a.values[sort] ?? -1) || b.bundle.totals.views - a.bundle.totals.views);
  // An order can come in days after the view, so any number counts as seen.
  const used = ({ bundle: { totals: t } }: (typeof rows)[number]) => t.views + t.adds + t.orders > 0;
  const seen = rows.filter(used);
  const unseen = rows.filter((row) => !used(row));
  const pages = Math.max(1, Math.ceil(seen.length / PER_PAGE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PER_PAGE;
  const shown = seen.slice(start, start + PER_PAGE);
  const top = Math.max(1, ...bundles.map((bundle) => bundle.totals.revenue / 100));
  return (
    <section className="pv-an-table" aria-labelledby="pv-an-btable-title">
      <div className="pv-an-card-head">
        <div>
          <span className="pv-an-eyebrow">
            <Icon name="gift" size={13} /> By bundle
          </span>
          <h3 id="pv-an-btable-title" className="pv-an-h3">
            How each bundle sells
          </h3>
          <p className="pv-an-sub">Tracked automatically. Click a bundle for its full story.</p>
        </div>
        <label className="pv-an-sort">
          <span>Sort by</span>
          <select value={sort} onChange={(event) => sortBy(event.target.value as SortKey)}>
            {COLUMNS.map((column) => (
              <option key={column.key} value={column.key}>
                {column.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="pv-ap" role="table" aria-label={`Results by bundle, last ${days} days`}>
        <div className="pv-ap__row pv-ap__row--head" role="row">
          <span role="columnheader">Bundle</span>
          {COLUMNS.map((column) => (
            <span role="columnheader" key={column.key} aria-sort={sort === column.key ? "descending" : undefined}>
              <button type="button" className={`pv-ap__sort${sort === column.key ? " is-on" : ""}`} onClick={() => sortBy(column.key)}>
                {column.label}
                {sort === column.key && <span aria-hidden="true"> ↓</span>}
              </button>
              <Tip text={column.tip} label={column.label} />
            </span>
          ))}
          <span role="columnheader">Trend</span>
        </div>
        {shown.map(({ bundle, values }) => {
          const status = BUNDLE_STATUS[bundle.status] ?? BUNDLE_STATUS.draft;
          const t = bundle.totals;
          return (
            <Link key={bundle.id} to={to(bundle.id)} className="pv-ap__row" role="row" aria-label={`${bundle.name}: see details`}>
              <span role="cell" className="pv-ap__name">
                <span className="pv-an-row__icon">
                  <Icon name="gift" size={17} />
                </span>
                <span>
                  <b>{bundle.name}</b>
                  <span className={`pv-ap__health is-${status.tone}`}>
                    {status.label} · {KIND_INFO[bundle.kind]?.short ?? bundle.kind}
                  </span>
                </span>
              </span>
              <span role="cell" data-label="Saw it">
                {num(t.views)}
              </span>
              <span role="cell" data-label="Added">
                {values.added === null ? <Dash /> : percent(values.added, 1)}
                <small>{num(t.adds)}</small>
              </span>
              <span role="cell" data-label="Ordered">
                {values.ordered === null ? <Dash /> : percent(values.ordered, 1)}
                <small>
                  {num(t.orders)} {t.orders === 1 ? "order" : "orders"}
                </small>
              </span>
              <span role="cell" data-label="Revenue" className="pv-an-row__rev">
                <b>{money(t.revenue / 100, currency)}</b>
                {t.revenue > 0 && (
                  <span className="pv-an-row__bar" aria-hidden="true">
                    <i style={{ width: `${(t.revenue / 100 / top) * 100}%` }} />
                  </span>
                )}
              </span>
              <span role="cell" data-label="Per visitor">
                {values.perVisitor === null ? <Dash /> : money(values.perVisitor, currency, true)}
              </span>
              <span role="cell" data-label="Per order">
                {values.perOrder === null ? <Dash /> : money(values.perOrder, currency)}
              </span>
              <span role="cell" data-label="Trend" className="pv-ap__spark">
                {t.revenue > 0 ? <Sparkline series={bundle.series} label={`${bundle.name}: daily revenue trend`} /> : <Dash />}
              </span>
            </Link>
          );
        })}
        {!seen.length && <p className="pv-ap__empty">No shopper has seen a bundle in this period yet.</p>}
        {pages > 1 && <Pager page={current} pages={pages} total={seen.length} start={start} shown={shown.length} onPage={setPage} noun="bundles" />}
        {unseen.length > 0 && (
          <details className="pv-ap-unseen">
            <summary>
              <Icon name="eye" size={14} />
              <span>
                <b>{unseen.length} not seen yet</b> · no shopper saw {unseen.length === 1 ? "it" : "them"} in this period. Check that {unseen.length === 1 ? "it's" : "they're"}{" "}
                published and the ELX Bundle block is on your product page.
              </span>
            </summary>
            <div className="pv-ap-unseen__list">
              {unseen.map(({ bundle }) => (
                <Link key={bundle.id} to={to(bundle.id)} className="pv-ap-unseen__item">
                  <Icon name="gift" size={14} /> {bundle.name} · {(BUNDLE_STATUS[bundle.status] ?? BUNDLE_STATUS.draft).label}
                </Link>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

export function BundleFunnel({ totals }: { totals: StatTotals }) {
  const steps = [
    { label: "Saw it", value: totals.views, icon: "eye", tip: BUNDLE_TIPS.views },
    { label: "Picked an option", value: totals.selects, icon: "bolt", tip: BUNDLE_TIPS.selects },
    { label: "Added to cart", value: totals.adds, icon: "cart", tip: BUNDLE_TIPS.adds },
    { label: "Ordered", value: totals.orders, icon: "check-circle", tip: BUNDLE_TIPS.orders },
  ];
  const most = Math.max(1, ...steps.map((step) => step.value));
  // Before Dec 22 one shopper could be counted several times for adding, but not for seeing it.
  const uneven = totals.views < most;
  return (
    <section className="pv-an-funnel" aria-labelledby="pv-an-bfunnel-title">
      <span className="pv-an-eyebrow">
        <Icon name="layers" size={13} /> Shopper journey
      </span>
      <h3 id="pv-an-bfunnel-title" className="pv-an-h3">
        From seeing it to buying
      </h3>
      <ol>
        {steps.map((step, index) => {
          const part = share(step.value, totals.views);
          return (
            <li key={step.label}>
              <span className="pv-an-funnel__label">
                <Icon name={step.icon} size={14} /> {step.label} <Tip text={step.tip} label={step.label} />
              </span>
              <span className="pv-an-funnel__track">
                <i style={{ width: `${step.value ? Math.max(1.5, (step.value / most) * 100) : 0}%` }} />
              </span>
              <span className="pv-an-funnel__value">
                <b>{num(step.value)}</b>
                {index > 0 && !uneven && part !== null && <small>{percent(part, 1)}</small>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="pv-an-fine">
        {uneven
          ? "Some older days counted the same shopper more than once, so percentages are left out here."
          : "Shoppers can add the pack that is already picked, so “Added to cart” can be higher than “Picked an option”."}
      </p>
    </section>
  );
}
