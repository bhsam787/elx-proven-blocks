import { useEffect } from "react";
import { timeAgo } from "../utils/time";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, Link, useFetcher, useLoaderData, useNavigate, useRouteError, useSearchParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { liveWidgetIds, refusal } from "../services/plan-state.server";
import prisma from "../db.server";
import { publishWidgets } from "../services/widgets.server";
import { EVERYWHERE, sectionDevicesOf, setSectionDevices } from "../services/section-devices.server";
import { devicesAtEnd, devicesAtStart, onText } from "../utils/sectionDevices";
import { bundleTestsWithMoney } from "../services/bundle-tests.server";
import { BundleTests } from "../components/BundleTests";
import { summarize } from "../bundles/testResults";
import { abPreviews, NO_PREVIEW, type AbPreview } from "../services/ab-preview.server";
import {
  getAnalyticsSummary,
  setWidgetTest,
  type WidgetStats,
} from "../services/analytics.server";
import { Icon } from "../components/Icon";
import { TEST_DEVICES, deviceWords, testDeviceOf } from "../utils/testDevice";
import { linkKeeping, withoutDays } from "../utils/analytics";
import { sectionPlan } from "../utils/nextSteps";
import { Pager } from "../components/PagerClassic";
import {
  CLASSIC,
  MIN_ORDERS,
  MIN_VISITORS,
  dayLabel,
  num,
  statusOf,
  verdictOf,
} from "../components/analytics-ui-classic";
import { scrollToEl } from "../utils/scroll";
import { PlanNote, usePlan } from "../components/Plan";
import { PLAN_NAME, planWith, type PlanLimits } from "../plans";
import { rememberPage } from "../utils/pageMemory";
import { WatchVideo } from "../components/WatchVideo";
import { videoOf } from "../data/videos";

/**
 * A/B tests on the merchant's own store: hide a section from a random share of
 * shoppers and compare who orders more. The only page that makes causal claims.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const [summary, saved, live, bundles, devices] = await Promise.all([
    getAnalyticsSummary(shop.id, "30d").catch((error) => {
      console.error(`A/B tests failed for ${session.shop}`, error);
      return null;
    }),
    prisma.widget.findMany({ where: { shopId: shop.id }, select: { id: true, createdAt: true, updatedAt: true, testStartedAt: true } }),
    // Running tests get "with / without the section" links to a live-theme page where the section is placed.
    prisma.widget
      .findMany({ where: { shopId: shop.id, testMode: true }, select: { id: true, code: true, type: true, settings: true } })
      .then((running) => abPreviews(admin, session.shop, running)),
    bundleTestsWithMoney(admin, session.shop, shop.id),
    sectionDevicesOf(shop.id),
  ]);
  // Last change per section: created, edited/saved, or a test switched on or off.
  const changedAt = new Map(
    saved.map((widget) => {
      const times = [widget.createdAt, widget.updatedAt, widget.testStartedAt].filter((t): t is Date => !!t);
      return [widget.id, new Date(Math.max(...times.map((t) => t.getTime()))).toISOString()];
    }),
  );
  return {
    failed: !summary,
    bundles,
    widgets: withoutDays(summary?.widgets ?? []).map((widget) => ({
      ...widget,
      changedAt: changedAt.get(widget.id) ?? null,
      on: (devices[widget.id] ?? EVERYWHERE).on,
      ...(live.get(widget.id) ?? NO_PREVIEW),
    })),
  };
};

export const clientLoader = rememberPage;

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [shop, form] = await Promise.all([
    prisma.shop.findUniqueOrThrow({
      where: { shop: session.shop },
      select: { id: true, widgets: { select: { id: true, testMode: true, testDevice: true } } },
    }),
    request.formData(),
  ]);
  const id = String(form.get("id") ?? "");
  const on = form.get("on") === "1";
  const split = Number(form.get("split") ?? NaN);
  const widget = shop.widgets.find((item) => item.id === id);
  if (form.get("intent") !== "test" || !widget) return { ok: false as const, error: "That section wasn't found." };
  if (on && !widget.testMode) {
    const running = shop.widgets.filter((item) => item.testMode).length;
    const refused = await refusal(admin, shop.id, running ? "More than one A/B test at a time is" : "A/B tests are", ({ sectionTests }) => sectionTests === null || running < sectionTests);
    if (refused) return { ok: false as const, error: refused };
    const live = await liveWidgetIds(shop.id);
    if (live && !live.has(id)) return { ok: false as const, error: "This section is a draft. Make it live first." };
  }
  // The result only counts for the tested devices, so only those are switched on or off at the end.
  let devices = EVERYWHERE.on;
  try {
    devices = (await sectionDevicesOf(shop.id))[id]?.on ?? devices;
    const device = testDeviceOf(form.get("device"));
    if (on && !widget.testMode) devices = devicesAtStart(devices, device);
    else if (!on && widget.testMode) devices = devicesAtEnd(devices, testDeviceOf(widget.testDevice), form.get("keep") === "hide" ? "hide" : "show");
    // Never a new split for a test that is already running (a second click, an old tab): shoppers would change groups.
    await setWidgetTest(shop.id, id, on, Number.isFinite(split) && !widget.testMode ? split : undefined, device);
    await setSectionDevices(shop.id, id, devices);
  } catch (error) {
    console.error(`Test toggle failed for ${session.shop}`, error);
    return { ok: false as const, error: "The test couldn't be changed. Please try again in a minute." };
  }
  try {
    // The storefront reads test mode from the published widgets.
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    return { ok: false as const, error: "Saved, but your store couldn't be updated. Please try again." };
  }
  return { ok: true as const, message: `${on ? "Test started" : "Test ended"}. ${onText(devices)}` };
};

/** Plans with section A/B tests. A test that still runs on another plan can always be stopped. */
const HAS_TESTS = (limits: PlanLimits) => limits.sectionTests !== 0;

function TestRow({ widget, focus }: { widget: WidgetStats & AbPreview & { changedAt: string | null; on: string }; focus: boolean }) {
  const fetcher = useFetcher<typeof action>();
  const navigate = useNavigate();
  const locked = !HAS_TESTS(usePlan().limits);
  const pending = fetcher.state !== "idle";
  const on = pending ? fetcher.formData?.get("on") === "1" : widget.test.status !== "off";
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) shopify.toast.show(fetcher.data.message);
    else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);
  const verdict = verdictOf(widget.test);
  const test = widget.test;
  const status = statusOf(test);
  const next = sectionPlan({
    id: widget.id,
    name: widget.name,
    status,
    startedAt: test.startedAt,
    showVisitors: test.showVisitors,
    holdVisitors: test.holdVisitors,
    orders: Math.round(test.showVisitors * test.showConversion + test.holdVisitors * test.holdConversion),
    split: test.split,
    device: test.device,
    on: widget.on,
    onTheme: widget.onTheme,
    themeUrl: widget.themeUrl,
  })?.headline;
  return (
    // Mouse shortcut only: keyboard and screen-reader users open the details with the name link.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`pv-an-test is-${verdict.tone}${focus ? " is-focus" : ""} is-link`}
      id={`test-${widget.id}`}
      // The whole row opens its details (the name link is the keyboard way in);
      // the switch and split keep working on their own.
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("a, button, select, label, form, s-button, input")) return;
        if (window.getSelection()?.toString()) return;
        navigate(`/app/ab-tests/${widget.id}`);
      }}
    >
      <span className="pv-an-test__icon">
        <Icon name={widget.icon} size={18} />
      </span>
      <div className="pv-an-test__main">
        <div className="pv-an-test__head">
          <Link to={`/app/ab-tests/${widget.id}`} className="pv-ab-name">
            {widget.name}
          </Link>
          <code>{widget.code}</code>
          <span className={`pv-an-verdict is-${verdict.tone}`}>{verdict.label}</span>
          {widget.changedAt && (
            <span className="pv-an-test__when" title={dayLabel(widget.changedAt)}>
              Updated {timeAgo(widget.changedAt)}
            </span>
          )}
          {status !== "off" && (
            <Link to={`/app/ab-tests/${widget.id}`} className="pv-ab-more" tabIndex={-1}>
              View details →
            </Link>
          )}
        </div>
        <p>
          {status === "off"
            ? widget.totals.views > 0
              ? `${num(widget.totals.views)} shopper views in the last 30 days. ${
                  widget.totals.views >= 1000 ? "Enough traffic for a quick answer." : "Busier sections give an answer faster."
                }`
              : "No shopper has seen it in the last 30 days. Add it to your theme before testing."
            : verdict.text}
          {status === "off" && !locked && (
            <>
              {" "}
              <Link to={`/app/ab-tests/${widget.id}`} className="pv-ab-more" tabIndex={-1}>
                Set up →
              </Link>
            </>
          )}
        </p>
        {next && (
          <p className="pv-ab-next">
            <b>Next:</b> {next}
          </p>
        )}
        {/* Slim row: the numbers, chart and live preview links are on the test's details page. */}
        {status !== "off" && (
          <p className="pv-ab-meta">
            {test.split}% see it{deviceWords(test.device)} · {num(test.showVisitors)} vs {num(test.holdVisitors)} visitors
            {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
          </p>
        )}
        {status !== "off" && widget.onTheme === false && (
          <p className="pv-ab-warn">Not on your live theme, so it isn&apos;t collecting anything. Open it to add it.</p>
        )}
      </div>
      {locked && !on ? (
        <Link to="/app/pricing" className="pv-an-test__toggle pv-ab-locked" aria-label={`Test ${widget.name}: on the ${PLAN_NAME[planWith(HAS_TESTS)]} plan, see the Plan page`}>
          <Icon name="lock" size={14} /> {PLAN_NAME[planWith(HAS_TESTS)]}
        </Link>
      ) : (
        <fetcher.Form method="post" className="pv-an-test__toggle pv-ab-toggle">
          <input type="hidden" name="intent" value="test" />
          <input type="hidden" name="id" value={widget.id} />
          <input type="hidden" name="on" value={on ? "0" : "1"} />
          {!on && (
            <>
              <label className="pv-ab-split">
                <span className="pv-an-sr">Devices in the test</span>
                <select name="device" defaultValue={widget.test.device} disabled={pending}>
                  {TEST_DEVICES.map((device) => (
                    <option key={device.value} value={device.value}>
                      {device.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pv-ab-split">
                <span className="pv-an-sr">Shoppers who see it</span>
                <select name="split" defaultValue={String(widget.test.split || 50)} disabled={pending}>
                  <option value="50">Show to 50%</option>
                  <option value="70">Show to 70%</option>
                  <option value="90">Show to 90%</option>
                </select>
              </label>
            </>
          )}
          <button
            type="submit"
            role="switch"
            aria-checked={on}
            aria-label={`Test ${widget.name}`}
            className={`pv-an-switch${on ? " is-on" : ""}`}
            data-repress
            disabled={pending}
          >
            <i aria-hidden="true" />
          </button>
          <span>{on ? "Testing" : "Test it"}</span>
        </fetcher.Form>
      )}
    </li>
  );
}

export default function AbTests() {
  const { failed, widgets, bundles } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const focus = params.get("focus");
  useEffect(() => {
    if (focus) scrollToEl(document.getElementById(`test-${focus}`), { block: "center" });
  }, [focus]);
  // Most recently created, edited or tested first.
  const ordered = [...widgets].sort((a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? "") || b.totals.views - a.totals.views);
  // 10 per page; a ?focus= section opens on its own page.
  const PER_PAGE = 10;
  const pages = Math.max(1, Math.ceil(ordered.length / PER_PAGE));
  const focusIndex = focus ? ordered.findIndex((w) => w.id === focus) : -1;
  const asked = Number(params.get("page")) || 0;
  const page = Math.min(pages, Math.max(1, asked || (focusIndex >= 0 ? Math.floor(focusIndex / PER_PAGE) + 1 : 1)));
  const start = (page - 1) * PER_PAGE;
  const visible = ordered.slice(start, start + PER_PAGE);
  const hrefFor = (n: number) => linkKeeping("/app/ab-tests", params, [], { page: n === 1 ? null : String(n) });
  const running = widgets.filter((w) => w.test.status !== "off");
  const winning = widgets.filter((w) => statusOf(w.test) === "winning");
  const early = widgets.filter((w) => statusOf(w.test) === "too_early");
  // Bundle tests count along with the section tests.
  const bundleTones = bundles.tests.filter((test) => test.status === "running").map((test) => summarize(test).tone);

  return (
    <s-page {...CLASSIC} heading="A/B tests">
      <s-button slot="primary-action" href="/app/analytics">
        Analytics
      </s-button>
      <div className="pv-stack pv-home pv-an pv-ab">
        <section className="pv-ab-hero" aria-labelledby="pv-ab-title">
          <div className="pv-ab-hero__copy">
            <span className="pv-an-eyebrow">
              <Icon name="flask" size={13} /> A/B test on your store
            </span>
            <h2 id="pv-ab-title" className="pv-ab-hero__title">
              Know for sure a section <span>earns its place</span>
            </h2>
            <p className="pv-an-sub">
              Analytics shows how shoppers who saw a section behave. A test goes one step further: it proves the
              section itself made the difference. Optional, and you can stop it any time.
            </p>
            {videoOf("ab-test") && (
              <div className="pv-ab-hero__watch">
                <WatchVideo id="ab-test" label="See how it works" />
              </div>
            )}
          </div>
          <ol className="pv-ab-steps">
            <li>
              <b>1</b>
              <span>
                <strong>We split shoppers at random</strong>
                Some see the section, the rest don&apos;t. Each shopper stays in their group.
              </span>
            </li>
            <li>
              <b>2</b>
              <span>
                <strong>We count orders in each group</strong>
                Same store, same days, same prices. Only the section is different.
              </span>
            </li>
            <li>
              <b>3</b>
              <span>
                <strong>You get a verdict in plain words</strong>
                &quot;Winning, 95% sure&quot;, or &quot;Too early&quot; until there&apos;s enough data.
              </span>
            </li>
          </ol>
          <dl className="pv-ab-stats">
            <div>
              <dt>Tests running</dt>
              <dd>{running.length + bundleTones.length}</dd>
            </div>
            <div>
              <dt>Winning</dt>
              <dd className="is-win">{winning.length + bundleTones.filter((tone) => tone === "win").length}</dd>
            </div>
            <div>
              <dt>Collecting data</dt>
              <dd>{early.length + bundleTones.filter((tone) => tone === "wait").length}</dd>
            </div>
          </dl>
        </section>

        {failed && (
          <s-banner tone="critical" heading="Your tests couldn't load">
            Something went wrong on our side. Reload the page in a minute; your data is safe.
          </s-banner>
        )}

        <PlanNote allows={HAS_TESTS} heading={(name) => `A/B tests start on ${name}`}>
          Show a section to half your shoppers and hide it from the rest, and see if it really sells more. Tests you ran before keep their results here.
        </PlanNote>

        <BundleTests data={bundles} />

        <section className="pv-an-proven" aria-labelledby="pv-ab-list">
          <div className="pv-an-card-head">
            <div>
              <h3 id="pv-ab-list" className="pv-an-h3">
                Your sections
              </h3>
              <p className="pv-an-sub">
                Pick the devices and how many shoppers see the section (all devices at 50% gives an answer fastest), then switch it on. Open a section for all its details.
              </p>
            </div>
          </div>
          {widgets.length === 0 ? (
            <div className="pv-an-none">
              <p>Create a section first, then test it here.</p>
              <s-button href="/app/library">Browse sections</s-button>
            </div>
          ) : (
            <>
              <ul className="pv-an-tests">
                {visible.map((widget) => (
                  <TestRow key={widget.id} widget={widget} focus={focus === widget.id} />
                ))}
              </ul>
              {pages > 1 && (
                <Pager
                  page={page}
                  pages={pages}
                  total={ordered.length}
                  start={start}
                  shown={visible.length}
                  hrefFor={hrefFor}
                />
              )}
            </>
          )}
        </section>

        <section className="pv-abhow" aria-labelledby="pv-abhow-title">
          <div>
            <span className="pv-an-eyebrow">
              <Icon name="flask" size={13} /> How tests work
            </span>
            <h3 id="pv-abhow-title" className="pv-an-h3">
              A fair test, in four steps
            </h3>
            <p className="pv-an-sub">The section is the only difference between the two groups, so the result is about the section.</p>
          </div>
          <ol className="pv-abhow__steps">
            <li>
              <span className="pv-abhow__num">1</span>
              <div className="pv-abhow__visual" aria-hidden="true">
                <span className="pv-abhow__split">
                  <i className="is-show">Sees it</i>
                  <i className="is-hide">Hidden</i>
                </span>
              </div>
              <b>Who sees what</b>
              <p>
                Each shopper joins a group at random the first time they reach the section, and stays in it. The
                &quot;hidden&quot; group simply doesn&apos;t see it; nothing else changes.
              </p>
            </li>
            <li>
              <span className="pv-abhow__num">2</span>
              <div className="pv-abhow__visual" aria-hidden="true">
                <span className="pv-abhow__bars">
                  <i style={{ width: "100%" }} />
                  <i style={{ width: "62%" }} />
                </span>
              </div>
              <b>When you get an answer</b>
              <p>
                &quot;Too early&quot; until both groups have {MIN_VISITORS}+ shoppers and there are {MIN_ORDERS}+ orders.
                Busy stores know in days, quieter ones in a few weeks.
              </p>
            </li>
            <li>
              <span className="pv-abhow__num">3</span>
              <div className="pv-abhow__visual" aria-hidden="true">
                <span className="pv-abhow__ring" style={{ ["--p" as string]: "95%" }}>
                  <em>95%</em>
                </span>
              </div>
              <b>What &quot;95% sure&quot; means</b>
              <p>Given the data, there&apos;s a 95% chance the section really brings more orders. Below that, we say so.</p>
            </li>
            <li>
              <span className="pv-abhow__num">4</span>
              <div className="pv-abhow__visual" aria-hidden="true">
                <span className="pv-abhow__stop">
                  <Icon name="check" size={16} /> Stop &amp; keep the winner
                </span>
              </div>
              <b>The cost</b>
              <p>
                While a test runs, some shoppers don&apos;t see the section. If it&apos;s winning they miss out, so stop
                the test once you have your answer.
              </p>
            </li>
          </ol>
        </section>
      </div>
    </s-page>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) || error instanceof Response) return boundary.error(error);
  return (
    <s-page {...CLASSIC} heading="A/B tests">
      <s-banner tone="critical" heading="Your tests couldn't load">
        Something went wrong while building this page. Reload in a minute; your data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
