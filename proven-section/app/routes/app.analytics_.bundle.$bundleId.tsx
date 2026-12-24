import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, Link, useLoaderData, useNavigation, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { isRange } from "../services/analytics.server";
import { bundleDevices } from "../services/device-stats.server";
import { DEVICES, deviceFilterOf } from "../utils/device";
import { DeviceCard, DevicePicker } from "../components/DeviceReport";
import { bundleAnalytics } from "../services/bundle-analytics.server";
import { bundleTests, liveReach } from "../services/bundles.server";
import { bundleBlockPlacement } from "../services/theme-placement.server";
import { productPageUrl } from "../bundles/products.server";
import { blockDeepLink } from "../bundles/links";
import { sum } from "../bundles/stats";
import { KIND_INFO } from "../bundles/lib";
import { summarize } from "../bundles/testResults";
import { BundleFunnel, BundleKpis } from "../components/BundleAnalytics";
import { Icon } from "../components/Icon";
import { NextSteps } from "../components/NextSteps";
import { bundleHealth, ENOUGH_SHOPPERS } from "../utils/bundleHealth";
import { RANGES, TrendChart, money, num } from "../components/analytics-ui-classic";

/** Old-main look: scopes p-analytics-classic.css (s-page types have no className). */
const CLASSIC = { className: "pv-an-classic" } as Record<never, never>;

/** One bundle's full story: numbers, shopper journey, day by day. */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const search = new URL(request.url).searchParams;
  const raw = search.get("range");
  const device = deviceFilterOf(search.get("device"));
  const range = isRange(raw) ? raw : "30d";
  const days = RANGES.find((item) => item.id === range)?.days ?? 30;
  const id = params.bundleId ?? "";
  const [{ bundles, currency }, tests, reach, placement, devices] = await Promise.all([
    // All bundles: this one is compared with the others.
    bundleAnalytics(admin, session.shop, shop.id, days, device),
    bundleTests(shop.id, id).catch(() => []),
    liveReach(admin, shop.id).catch(() => []),
    bundleBlockPlacement(admin),
    bundleDevices(shop.id, days, id).catch(() => null),
  ]);
  const bundle = bundles.find((one) => one.id === id);
  if (!bundle) throw new Response("Bundle not found", { status: 404 });
  const pages = placement.placed ? (reach.find((one) => one.id === id)?.pages ?? []) : [];
  // On a product two bundles share, only the newest shows: prefer a page that shows this one.
  const before = new Set(reach.slice(0, Math.max(0, reach.findIndex((one) => one.id === id))).flatMap((one) => one.pages));
  const own = pages.filter((page) => !before.has(page));
  return {
    range,
    device,
    devices,
    days,
    currency,
    bundle,
    others: sum(bundles.filter((one) => one.id !== id).map((one) => one.totals)),
    test: tests[0] ?? null,
    placed: placement.placed,
    blockUrl: blockDeepLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
    viewUrl: bundle.status === "active" ? await productPageUrl(admin, session.shop, own, placement.file).catch(() => null) : null,
  };
};

export default function BundleAnalyticsDetail() {
  const { range, device, devices, days, currency, bundle, others, test, placed, blockUrl, viewUrl } = useLoaderData<typeof loader>();
  const loading = useNavigation().state === "loading";
  const result = test && summarize(test);
  const { totals } = bundle;
  const health = bundleHealth(
    { id: bundle.id, status: bundle.status, totals, previous: bundle.previous, days, placed, blockUrl, testing: Boolean(test && !test.winner && test.status !== "ended") },
    (minor) => money(minor / 100, currency),
  );
  const perShopper = totals.views ? totals.revenue / 100 / totals.views : 0;
  const perOther = others.views ? others.revenue / 100 / others.views : 0;
  const comparable = Math.min(totals.views, others.views) >= ENOUGH_SHOPPERS;
  const scale = Math.max(perShopper, perOther) || 1;
  const href = (next: Record<string, string | null>) => {
    const query = new URLSearchParams();
    const now = { range: range === "30d" ? null : range, device: device === "all" ? null : device, ...next };
    for (const [key, value] of Object.entries(now)) if (value) query.set(key, value);
    return `/app/analytics/bundle/${bundle.id}${query.size ? `?${query}` : ""}`;
  };
  return (
    <s-page {...CLASSIC} heading={bundle.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/analytics?view=bundles">
        Analytics
      </s-link>
      {test && (
        <s-button slot="secondary-actions" href={`/app/ab-tests/bundle/${bundle.id}`}>
          A/B test
        </s-button>
      )}
      <s-button slot="secondary-actions" href={`/app/bundles/${bundle.id}`}>
        Edit bundle
      </s-button>
      <div className={`pv-stack pv-home pv-an pv-abd${loading ? " is-loading" : ""}`} aria-busy={loading}>
        <div className="pv-an-bar">
          <div className="pv-an-detail__title">
            <span className="pv-an-row__icon pv-an-row__icon--lg">
              <Icon name="gift" size={22} />
            </span>
            <div>
              <span className="pv-an-eyebrow">
                Bundle · {KIND_INFO[bundle.kind]?.label ?? "Offer"} · <code>{bundle.code}</code>
              </span>
              <h2 className="pv-an-bar__title">{bundle.name}</h2>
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

        <section className={`pv-abd__verdict is-${health.tone}`}>
          <span className={`pv-an-verdict is-${health.tone}`}>{health.label}</span>
          <p>{health.text}</p>
          <small>
            Last {days} days{device === "all" ? "" : ` · ${DEVICES.find((one) => one.id === device)?.label} only`} · {num(totals.views)} {totals.views === 1 ? "shopper" : "shoppers"} saw it
          </small>
          {viewUrl && (
            <div className="pv-ab-preview">
              <s-button variant="secondary" icon="view" href={viewUrl} target="_blank">
                See it on your store
              </s-button>
            </div>
          )}
        </section>

        {/* What to do next follows from all shoppers, not from one device. */}
        {device === "all" && <NextSteps plan={health.plan} fields={{}} />}

        <BundleKpis totals={totals} previous={bundle.previous} currency={currency} days={days} card />

        {devices && <DeviceCard report={devices} device={device} href={href} currency={currency} used="Added" from={bundle.series[0]?.day} />}

        <div className={comparable ? "pv-abd__pair" : undefined}>
          <BundleFunnel totals={totals} />
          {comparable && (
            <s-section>
              <div className="pv-an-card-head">
                <div>
                  <span className="pv-an-eyebrow">
                    <Icon name="layers" size={13} /> Next to your other bundles
                  </span>
                  <h3>What each shopper who saw it was worth</h3>
                </div>
              </div>
              <div className="pv-an-compare" aria-label="Bundle revenue per shopper who saw it">
                <span>This bundle</span>
                <span className="pv-an-compare__bar">
                  <i className="is-show" style={{ width: `${(perShopper / scale) * 100}%` }} />
                </span>
                <b>{money(perShopper, currency, true)}</b>
                <span>Your others</span>
                <span className="pv-an-compare__bar">
                  <i style={{ width: `${(perOther / scale) * 100}%` }} />
                </span>
                <b>{money(perOther, currency, true)}</b>
                <small>
                  {num(totals.views)} vs {num(others.views)} shoppers · {num(totals.orders)} vs {num(others.orders)} orders
                </small>
              </div>
              <p className="pv-abd__note">Your bundles are on different products, so take this as a hint. An A/B test compares two offers fairly.</p>
            </s-section>
          )}
        </div>

        <s-section>
          <div className="pv-an-card-head">
            <div>
              <span className="pv-an-eyebrow">
                <Icon name="trend" size={13} /> Day by day
              </span>
              <h3>Revenue and orders of this bundle</h3>
            </div>
          </div>
          <TrendChart series={bundle.series} markers={[]} currency={currency} rangeDays={days} subject="orders of this bundle" />
        </s-section>

        <Link to={test ? `/app/ab-tests/bundle/${bundle.id}` : `/app/bundles/${bundle.id}?tab=test`} className={`pv-an-cta${result ? ` is-${result.tone}` : ""}`}>
          <span className="pv-an-cta__icon">
            <Icon name="flask" size={20} />
          </span>
          <span>
            <b>{result ? `A/B test: ${result.label}` : "Would another offer earn more?"}</b>
            <small>{result ? result.text : "Show a second version to some shoppers and see which one earns more per visitor."}</small>
          </span>
          <Icon name="arrow" size={18} />
        </Link>
      </div>
    </s-page>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404)
    return (
      <s-page {...CLASSIC} heading="Bundle not found">
        <s-banner tone="warning" heading="This bundle doesn't exist anymore">
          It may have been deleted. <Link to="/app/analytics?view=bundles">Back to Analytics</Link>
        </s-banner>
      </s-page>
    );
  return boundary.error(error);
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
