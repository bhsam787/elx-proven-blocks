import { useEffect } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, Link, useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { getAnalyticsSummary, type Range } from "../services/analytics.server";
import { SURE_ENOUGH, sureLabel, sureOf } from "../services/analytics-stats";
import { abPreviews, NO_PREVIEW } from "../services/ab-preview.server";
import { findSection } from "../sections/catalog";
import { Icon } from "../components/Icon";
import { AbPreviewLinks } from "../components/AbPreviewLinks";
import { NextSteps } from "../components/NextSteps";
import { sectionPlan } from "../utils/nextSteps";
import {
  Kpi,
  MIN_ORDERS,
  MIN_VISITORS,
  TestTrendChart,
  dayLabel,
  num,
  percent,
  statusOf,
  verdictOf,
} from "../components/analytics-ui-classic";
import type { action as listAction } from "./app.ab-tests";

/** Old-main look: scopes p-analytics-classic.css (s-page types have no className). */
const CLASSIC = { className: "pv-an-classic" } as Record<never, never>;

/** One A/B test: verdict, both groups, day by day, live preview links and the on/off switch. */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const widget = shop.widgets.find((w) => w.id === params.widgetId);
  if (!widget) throw new Response("Section not found", { status: 404 });
  const section = findSection(widget.type);
  // A chart range that covers the whole test (results are counted since it started anyway).
  const age = widget.testStartedAt ? (Date.now() - widget.testStartedAt.getTime()) / 864e5 : 0;
  const range: Range = age <= 7 ? "7d" : age <= 30 ? "30d" : "90d";
  const [summary, previews] = await Promise.all([
    getAnalyticsSummary(shop.id, range).catch((error) => {
      console.error(`A/B test page failed for ${session.shop}`, error);
      return null;
    }),
    widget.testMode ? abPreviews(admin, session.shop, [widget]) : Promise.resolve(new Map()),
  ]);
  const stats = summary?.widgets.find((w) => w.id === widget.id) ?? null;
  return {
    info: {
      id: widget.id,
      code: widget.code,
      name: widget.name,
      sectionName: section?.name ?? widget.type,
      icon: section?.icon ?? "layers",
      split: widget.testSplit,
    },
    stats,
    days: summary?.series.map((point) => point.day) ?? [],
    preview: previews.get(widget.id) ?? NO_PREVIEW,
  };
};

export default function AbTestDetail() {
  const { info, stats, days, preview } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof listAction>();
  const pending = fetcher.state !== "idle";
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) shopify.toast.show(fetcher.data.message);
    else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);

  const test = stats?.test ?? null;
  const on = pending ? fetcher.formData?.get("on") === "1" : !!test && test.status !== "off";
  const status = test ? statusOf(test) : "off";
  const verdict = test ? verdictOf(test) : null;
  const showOrders = test?.daily.reduce((sum, day) => sum + day.showO, 0) ?? 0;
  const holdOrders = test?.daily.reduce((sum, day) => sum + day.holdO, 0) ?? 0;
  const running = test?.startedAt ? Math.max(1, Math.round((Date.now() - new Date(test.startedAt).getTime()) / 864e5)) : null;
  const scale = test ? Math.max(test.showConversion, test.holdConversion, 0.0001) : 1;
  const plan = test
    ? sectionPlan({
        id: info.id,
        name: info.name,
        status,
        startedAt: test.startedAt,
        showVisitors: test.showVisitors,
        holdVisitors: test.holdVisitors,
        orders: Math.round(test.showVisitors * test.showConversion + test.holdVisitors * test.holdConversion),
        split: test.split,
        onTheme: preview.onTheme,
        themeUrl: preview.themeUrl,
      })
    : null;
  const hasVerdict = status !== "off" && status !== "too_early";

  return (
    <s-page {...CLASSIC} heading={`A/B test: ${info.name}`} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/ab-tests">
        A/B tests
      </s-link>
      <s-button slot="secondary-actions" href={`/app/analytics/${info.id}?example=0`}>
        Section analytics
      </s-button>
      <s-button slot="secondary-actions" href={`/app/widgets/${info.id}`}>
        Edit section
      </s-button>
      <div className="pv-stack pv-home pv-an pv-abd">
        <div className="pv-an-bar">
          <div className="pv-an-detail__title">
            <span className="pv-an-row__icon pv-an-row__icon--lg">
              <Icon name={info.icon} size={22} />
            </span>
            <div>
              <span className="pv-an-eyebrow">
                A/B test · {info.sectionName} · <code>{info.code}</code>
              </span>
              <h2 className="pv-an-bar__title">{info.name}</h2>
            </div>
          </div>
          <fetcher.Form method="post" action="/app/ab-tests" className="pv-ab-toggle pv-abd__toggle">
            <input type="hidden" name="intent" value="test" />
            <input type="hidden" name="id" value={info.id} />
            <input type="hidden" name="on" value={on ? "0" : "1"} />
            {!on && (
              <label className="pv-ab-split">
                <span className="pv-an-sr">Shoppers who see it</span>
                <select name="split" defaultValue={String(info.split || 50)} disabled={pending}>
                  <option value="50">Show to 50%</option>
                  <option value="70">Show to 70%</option>
                  <option value="90">Show to 90%</option>
                </select>
              </label>
            )}
            <button
              type="submit"
              role="switch"
              aria-checked={on}
              aria-label={`Test ${info.name}`}
              className={`pv-an-switch${on ? " is-on" : ""}`}
              disabled={pending}
            >
              <i aria-hidden="true" />
            </button>
            <span>{on ? "Testing" : "Test off"}</span>
          </fetcher.Form>
        </div>

        {!test || !verdict ? (
          <s-banner tone="warning">The test numbers couldn&apos;t be loaded. Please reload in a minute.</s-banner>
        ) : (
          <>
            <section className={`pv-abd__verdict is-${verdict.tone}`}>
              <span className={`pv-an-verdict is-${verdict.tone}`}>{verdict.label}</span>
              <p>{verdict.text}</p>
              {status !== "off" && (
                <small>
                  Showing it to {test.split}% of shoppers, hidden from the rest
                  {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
                  {running ? ` · ${running} ${running === 1 ? "day" : "days"} running` : ""}
                </small>
              )}
              {status !== "off" && (
                <AbPreviewLinks code={info.code} previewUrl={preview.previewUrl} onTheme={preview.onTheme} addUrl={preview.addUrl} />
              )}
            </section>

            {plan && <NextSteps plan={plan} action="/app/ab-tests" fields={{ intent: "test", id: info.id, on: "0" }} />}

            {status !== "off" && (
              <>
                <dl className="pv-an-kpis pv-an-kpis--card">
                  <Kpi
                    icon="eye"
                    label="Saw it: bought"
                    hint={`${num(test.showVisitors)} visitors · ${num(showOrders)} orders`}
                    value={test.showConversion}
                    format={(n) => percent(n, 1)}
                    days={days.length}
                    accent
                  />
                  <Kpi
                    icon="users"
                    label="Didn't see it: bought"
                    hint={`${num(test.holdVisitors)} visitors · ${num(holdOrders)} orders`}
                    value={test.holdConversion}
                    format={(n) => percent(n, 1)}
                    days={days.length}
                  />
                  <Kpi
                    icon="trend"
                    label="Difference"
                    hint={hasVerdict ? "How much more often the 'saw it' group bought" : "Shown once there's enough data"}
                    tip="How much more (or less) often shoppers who saw the section placed an order than shoppers who didn't. +20% means 1.2 times as often."
                    value={hasVerdict ? (test.lift ?? 0) : 0}
                    format={(n) => (hasVerdict ? `${n >= 0 ? "+" : "−"}${percent(Math.abs(n), 1)}` : "–")}
                    days={days.length}
                  />
                  <Kpi
                    icon="shield"
                    label="How sure"
                    hint={hasVerdict ? `We call a result at ${SURE_ENOUGH * 100}% or more` : `Needs ${MIN_VISITORS} visitors per group and ${MIN_ORDERS} orders`}
                    value={hasVerdict ? sureOf(test.confidence) : 0}
                    format={(n) => (hasVerdict ? sureLabel(n) : "–")}
                    days={days.length}
                  />
                </dl>

                <s-section>
                  <div className="pv-an-card-head">
                    <div>
                      <span className="pv-an-eyebrow">
                        <Icon name="flask" size={13} /> Shown vs hidden
                      </span>
                      <h3>Who bought more often</h3>
                    </div>
                  </div>
                  <div className="pv-an-compare" aria-label="Share of visitors who ordered">
                    <span>Saw it</span>
                    <span className="pv-an-compare__bar">
                      <i className="is-show" style={{ width: `${(test.showConversion / scale) * 100}%` }} />
                    </span>
                    <b>{percent(test.showConversion, 1)}</b>
                    <span>Didn&apos;t see it</span>
                    <span className="pv-an-compare__bar">
                      <i style={{ width: `${(test.holdConversion / scale) * 100}%` }} />
                    </span>
                    <b>{percent(test.holdConversion, 1)}</b>
                    <small>
                      {num(test.showVisitors)} vs {num(test.holdVisitors)} visitors · {num(showOrders)} vs {num(holdOrders)} orders
                    </small>
                  </div>
                  {!hasVerdict && (
                    <p className="pv-abd__note">
                      Early numbers jump around. Wait for a verdict before you act on them.
                    </p>
                  )}
                </s-section>

                <s-section>
                  <div className="pv-an-card-head">
                    <div>
                      <span className="pv-an-eyebrow">
                        <Icon name="trend" size={13} /> Day by day
                      </span>
                      <h3>Bought % of each group since the test started</h3>
                    </div>
                  </div>
                  <TestTrendChart days={days} tests={[{ code: info.code, name: info.name, test }]} />
                </s-section>
              </>
            )}

            {status === "off" && (
              <s-section>
                <p className="pv-abd__note">
                  Pick who sees the section, then switch the test on above. Shoppers are split at random and each one stays
                  in their group, so the only difference between the groups is this section.
                </p>
                <Link to={`/app/ab-tests?focus=${info.id}`}>See all your tests</Link>
              </s-section>
            )}
          </>
        )}
      </div>
    </s-page>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404)
    return (
      <s-page heading="A/B test">
        <s-banner tone="warning">That section wasn&apos;t found. It may have been deleted.</s-banner>
        <s-link href="/app/ab-tests">Back to A/B tests</s-link>
      </s-page>
    );
  return boundary.error(error);
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
