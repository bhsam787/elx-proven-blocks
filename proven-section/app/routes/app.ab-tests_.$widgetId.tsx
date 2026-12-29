import { useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, Link, useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getAnalyticsSummary } from "../services/analytics.server";
import { sectionTestDevices } from "../services/device-stats.server";
import { EVERYWHERE, sectionDevicesOf } from "../services/section-devices.server";
import { ALL_ON, deviceNames, devicesAtStart, onText, testedLetters, without } from "../utils/sectionDevices";
import { TestDevices } from "../components/DeviceReport";
import { SURE_ENOUGH, sureLabel, sureOf } from "../services/analytics-stats";
import { abPreviews, NO_PREVIEW } from "../services/ab-preview.server";
import { findSection } from "../sections/catalog";
import { Icon } from "../components/Icon";
import { AbPreviewLinks } from "../components/AbPreviewLinks";
import { NextSteps } from "../components/NextSteps";
import { TEST_DEVICES, deviceWords, type TestDevice } from "../utils/testDevice";
import { daysRunning, rangeOfTest } from "../utils/analytics";
import { sectionPlan } from "../utils/nextSteps";
import {
  CLASSIC,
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
import { PlanLock } from "../components/Plan";
import { WatchVideo } from "../components/WatchVideo";

const SPLITS = [
  { value: 50, text: "Fastest answer" },
  { value: 70, text: "Most shoppers see it" },
  { value: 90, text: "Takes the longest" },
];

/** One A/B test: verdict, both groups, day by day, live preview links and the on/off switch. */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const widget = await prisma.widget.findFirst({
    where: { id: params.widgetId ?? "", shop: { shop: session.shop } },
    select: { id: true, shopId: true, code: true, name: true, type: true, settings: true, testMode: true, testSplit: true, testStartedAt: true },
  });
  if (!widget) throw new Response("Section not found", { status: 404 });
  const section = findSection(widget.type);
  // A chart range that covers the whole test (results are counted since it started anyway).
  const range = widget.testMode && widget.testStartedAt ? rangeOfTest(widget.testStartedAt) : "30d";
  const [summary, previews, devices, switches] = await Promise.all([
    getAnalyticsSummary(widget.shopId, range).catch((error) => {
      console.error(`A/B test page failed for ${session.shop}`, error);
      return null;
    }),
    widget.testMode ? abPreviews(admin, session.shop, [widget]) : Promise.resolve(new Map()),
    widget.testMode ? sectionTestDevices(widget.shopId, widget.code).catch(() => null) : null,
    sectionDevicesOf(widget.shopId),
  ]);
  const found = summary?.widgets.find((w) => w.id === widget.id);
  const stats = found ? { test: found.test, views: found.totals.views } : null;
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
    devices,
    switches: switches[widget.id] ?? EVERYWHERE,
  };
};

export default function AbTestDetail() {
  const { info, stats, days, preview, devices, switches } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof listAction>();
  const pending = fetcher.state !== "idle";
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) shopify.toast.show(fetcher.data.message);
    else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);

  const test = stats?.test ?? null;
  // Setting up: what the picked devices mean for the other ones.
  const [picked, setPicked] = useState<TestDevice>(test?.device ?? "all");
  const during = devicesAtStart(switches.on, picked);
  const goesOff = without(switches.on, during);
  const on = pending ? fetcher.formData?.get("on") === "1" : !!test && test.status !== "off";
  const status = test ? statusOf(test) : "off";
  const verdict = test ? verdictOf(test) : null;
  // From the whole test, like the rates: the daily numbers stop at 90 days.
  const showOrders = test ? Math.round(test.showVisitors * test.showConversion) : 0;
  const holdOrders = test ? Math.round(test.holdVisitors * test.holdConversion) : 0;
  const running = test?.startedAt ? daysRunning(test.startedAt) : null;
  const scale = test ? Math.max(test.showConversion, test.holdConversion, 0.0001) : 1;
  const plan = test
    ? sectionPlan({
        id: info.id,
        name: info.name,
        status,
        startedAt: test.startedAt,
        showVisitors: test.showVisitors,
        holdVisitors: test.holdVisitors,
        orders: showOrders + holdOrders,
        split: test.split,
        device: test.device,
        on: switches.on,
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
      <WatchVideo slot="secondary-actions" id="ab-test" label="How tests work" />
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
          {test && status !== "off" && (
          <fetcher.Form method="post" action="/app/ab-tests" className="pv-ab-toggle pv-abd__toggle">
            <input type="hidden" name="intent" value="test" />
            <input type="hidden" name="id" value={info.id} />
            <input type="hidden" name="on" value={on ? "0" : "1"} />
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
          )}
        </div>

        {!test || !verdict ? (
          <s-banner tone="warning">The test numbers couldn&apos;t be loaded. Please reload in a minute.</s-banner>
        ) : (
          <>
            <section className={`pv-abd__verdict is-${verdict.tone}`}>
              <span className={`pv-an-verdict is-${verdict.tone}`}>{verdict.label}</span>
              <p>{verdict.text}</p>
              {status === "off" && switches.on !== ALL_ON && (
                <small>
                  {onText(switches.on)}. <Link to={`/app/widgets/${info.id}?tab=place`}>Change devices</Link>
                </small>
              )}
              {status !== "off" && (
                <small>
                  Showing it to {test.split}% of shoppers{deviceWords(test.device)}, hidden from the rest
                  {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
                  {switches.on !== ALL_ON ? ` · off on ${deviceNames(without(ALL_ON, switches.on))}` : ""}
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
                    hint={hasVerdict ? (test.lift === null ? "Nobody who didn't see it ordered" : "How much more often the 'saw it' group bought") : "Shown once there's enough data"}
                    tip="How much more (or less) often shoppers who saw the section placed an order than shoppers who didn't. +20% means 1.2 times as often."
                    value={hasVerdict ? (test.lift ?? 0) : 0}
                    format={(n) => (hasVerdict && test.lift !== null ? `${n >= 0 ? "+" : "−"}${percent(Math.abs(n), 1)}` : "–")}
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

                {devices && <TestDevices groups={devices} arms={[{ id: "show", name: "Saw it" }, { id: "holdout", name: "Didn't see it" }]} />}
              </>
            )}

            {status === "off" && (
              <>
                {test.startedAt && test.showVisitors + test.holdVisitors > 0 && (
                  <s-section heading="Your last test">
                    <p className="pv-abd__note">
                      Started {dayLabel(test.startedAt)} at {test.split}%{deviceWords(test.device)}: {percent(test.showConversion, 1)} of{" "}
                      {num(test.showVisitors)} shoppers who saw it bought, {percent(test.holdConversion, 1)} of {num(test.holdVisitors)} who
                      didn&apos;t. Starting again counts from zero.
                    </p>
                  </s-section>
                )}
                <PlanLock
                  allows={(limits) => limits.sectionTests !== 0}
                  heading={(name) => `A/B tests start on ${name}`}
                  text="Show this section to half your shoppers, hide it from the rest, and see if it really sells more."
                >
                  <s-section heading="Set up the test">
                    <fetcher.Form method="post" action="/app/ab-tests" className="pv-abd__setup">
                      <input type="hidden" name="intent" value="test" />
                      <input type="hidden" name="id" value={info.id} />
                      <input type="hidden" name="on" value="1" />
                      <fieldset disabled={pending}>
                        <legend>Which devices?</legend>
                        <div className="pv-abd__options pv-abd__options--three">
                          {TEST_DEVICES.map((device) => (
                            <label key={device.value}>
                              <input type="radio" name="device" value={device.value} checked={picked === device.value} onChange={() => setPicked(device.value)} />
                              <b>{device.label}</b>
                              <small>{device.text}</small>
                            </label>
                          ))}
                        </div>
                        {(picked !== "all" || during !== switches.on) && (
                          <p className="pv-abd__note" role="status">
                            During the test: {onText(during).toLowerCase()}.
                            {goesOff ? ` It's on for ${deviceNames(goesOff)} now and goes off there. You can switch it on again in the section's Placement tab.` : ""} If it
                            wins, you keep it on for {deviceNames(testedLetters(picked))}; if it loses, you switch it off there.
                          </p>
                        )}
                      </fieldset>
                      <fieldset disabled={pending}>
                        <legend>How many of them see the section?</legend>
                        <div className="pv-abd__options">
                          {SPLITS.map((split) => (
                            <label key={split.value}>
                              <input type="radio" name="split" value={split.value} defaultChecked={(info.split || 50) === split.value} />
                              <b>{split.value}%</b>
                              <small>{split.text}</small>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <p className="pv-abd__note">
                        {stats && stats.views > 0
                          ? `${num(stats.views)} shoppers saw this section in the last ${days.length} days, on all devices. `
                          : "No shopper has seen this section lately: add it to your theme before you start. "}
                        A result needs {MIN_VISITORS}+ shoppers in each group and {MIN_ORDERS}+ orders. Devices and split can&apos;t change
                        while the test runs.
                      </p>
                      <div>
                        <s-button
                          variant="primary"
                          loading={pending || undefined}
                          onClick={(event: { currentTarget: EventTarget }) => (event.currentTarget as HTMLElement).closest("form")?.requestSubmit()}
                        >
                          Start test
                        </s-button>
                      </div>
                    </fetcher.Form>
                  </s-section>
                </PlanLock>
              </>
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
