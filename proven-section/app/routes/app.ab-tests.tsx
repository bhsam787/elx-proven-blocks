import { useEffect } from "react";
import { timeAgo } from "../utils/time";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, useFetcher, useLoaderData, useRouteError, useSearchParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { publishWidgets } from "../services/widgets.server";
import { addToThemeUrl, findSection } from "../sections/catalog";
import { placementOf } from "../widgets/placement";
import { pathForFile, placedSections } from "../services/theme-placement.server";
import { AddToThemeLink } from "../components/WidgetId";
import {
  getAnalyticsSummary,
  setWidgetTest,
  type AnalyticsSummary,
  type WidgetStats,
} from "../services/analytics.server";
import { Icon } from "../components/Icon";
import { Pager } from "../components/PagerClassic";
import {
  MIN_ORDERS,
  MIN_VISITORS,
  dayLabel,
  num,
  percent,
  statusOf,
  verdictOf,
} from "../components/analytics-ui-classic";

/** Old-main look: scopes p-analytics-classic.css (s-page types have no className). */
const CLASSIC = { className: "pv-an-classic" } as Record<never, never>;

/**
 * A/B tests on the merchant's own store: hide a section from a random share of
 * shoppers and compare who orders more. The only page that makes causal claims.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  let summary: AnalyticsSummary | null = null;
  let failed = false;
  try {
    summary = await getAnalyticsSummary(shop.id, "30d");
  } catch (error) {
    console.error(`A/B tests failed for ${session.shop}`, error);
    failed = true;
  }
  // Last change per section: created, edited/saved, or a test switched on or off.
  const changedAt = new Map(
    shop.widgets.map((widget) => {
      const times = [widget.createdAt, widget.updatedAt, widget.testStartedAt].filter((t): t is Date => !!t);
      return [widget.id, new Date(Math.max(...times.map((t) => t.getTime()))).toISOString()];
    }),
  );
  const widgets = summary?.widgets ?? [];
  // Running tests get "with / without the section" links to a live-theme page where the section is placed.
  const testing = shop.widgets.filter((row) => row.testMode);
  const placed = testing.length ? await placedSections(admin) : null;
  const wantsProduct = testing.some((row) => placed?.get(row.code)?.some((file) => file.startsWith("templates/product")));
  let anyProduct: string | null = null;
  if (wantsProduct) {
    try {
      const response = await admin.graphql(
        `#graphql
        query AbPreviewProduct { products(first: 1, sortKey: UPDATED_AT, reverse: true, query: "status:active") { nodes { handle } } }`,
      );
      const json = await response.json();
      anyProduct = json.data?.products?.nodes?.[0]?.handle ?? null;
    } catch (error) {
      console.error(`A/B preview product failed for ${session.shop}`, error);
    }
  }
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  const live = new Map<string, { previewUrl: string | null; onTheme: boolean | null; addUrl: string | null }>();
  for (const row of testing) {
    const section = findSection(row.type);
    const files = placed?.get(row.code) ?? [];
    // Its usual template first (e.g. the product page), then any other page it's on.
    const usual = section ? `templates/${section.template}` : "";
    const ordered = [...files.filter((file) => file === `${usual}.json` || file.startsWith(`${usual}.`)), ...files];
    const product = placementOf(row.settings as Record<string, unknown>).products?.[0]?.handle ?? anyProduct;
    const path = ordered.map((file) => pathForFile(file, product)).find(Boolean) ?? null;
    live.set(row.id, {
      previewUrl: path ? `https://${session.shop}${path}` : null,
      onTheme: placed ? files.length > 0 : null,
      addUrl: section ? addToThemeUrl(session.shop, apiKey, section) : null,
    });
  }
  return {
    failed,
    widgets: widgets.map((widget) => ({
      ...widget,
      changedAt: changedAt.get(widget.id) ?? null,
      ...(live.get(widget.id) ?? { previewUrl: null, onTheme: null, addUrl: null }),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const on = form.get("on") === "1";
  const split = Number(form.get("split") ?? NaN);
  if (form.get("intent") !== "test" || !shop.widgets.some((widget) => widget.id === id))
    return { ok: false as const, error: "That section wasn't found." };
  try {
    await setWidgetTest(shop.id, id, on, Number.isFinite(split) ? split : undefined);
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
  return { ok: true as const, message: on ? "Test started" : "Test stopped" };
};

/** Store link that puts this browser tab in one test group (read by the block's inline script). */
const abLink = (url: string, code: string, group: "show" | "hide") => {
  const link = new URL(url);
  link.searchParams.set("elx_ab", `${code}.${group}`);
  return link.toString();
};

function TestRow({ widget, focus }: { widget: WidgetStats & { changedAt: string | null; previewUrl: string | null; onTheme: boolean | null; addUrl: string | null }; focus: boolean }) {
  const fetcher = useFetcher<typeof action>();
  const pending = fetcher.state !== "idle";
  const on = pending ? fetcher.formData?.get("on") === "1" : widget.test.status !== "off";
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) shopify.toast.show(fetcher.data.message);
    else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);
  const verdict = verdictOf(widget.test);
  const test = widget.test;
  const scale = Math.max(test.showConversion, test.holdConversion, 0.0001);
  const status = statusOf(test);
  // Early numbers invite over-reading: show progress instead until there's a verdict.
  const showBars = status !== "off" && status !== "too_early";
  const progress =
    status === "too_early"
      ? Math.min(1, (Math.min(test.showVisitors, MIN_VISITORS) + Math.min(test.holdVisitors, MIN_VISITORS)) / (2 * MIN_VISITORS))
      : null;
  return (
    <li className={`pv-an-test is-${verdict.tone}${focus ? " is-focus" : ""}`} id={`test-${widget.id}`}>
      <span className="pv-an-test__icon">
        <Icon name={widget.icon} size={18} />
      </span>
      <div className="pv-an-test__main">
        <div className="pv-an-test__head">
          <b>{widget.name}</b>
          <code>{widget.code}</code>
          <span className={`pv-an-verdict is-${verdict.tone}`}>{verdict.label}</span>
          {widget.changedAt && (
            <span className="pv-an-test__when" title={new Date(widget.changedAt).toLocaleString()}>
              Updated {timeAgo(widget.changedAt)}
            </span>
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
        </p>
        {status !== "off" && (
          <p className="pv-ab-meta">
            Showing it to {test.split}% of shoppers, hidden from the rest
          </p>
        )}
        {status !== "off" && widget.previewUrl && (
          <div className="pv-ab-preview">
            <span>See it live:</span>
            <s-button variant="secondary" icon="view" href={abLink(widget.previewUrl, widget.code, "show")} target="_blank">
              Variation (with the section)
            </s-button>
            <s-button variant="secondary" icon="hide" href={abLink(widget.previewUrl, widget.code, "hide")} target="_blank">
              Control (without it)
            </s-button>
            <small>Opens your live store in that group. Your visit isn&apos;t counted in the results.</small>
          </div>
        )}
        {status !== "off" && !widget.previewUrl && widget.onTheme === false && (
          <div className="pv-ab-preview">
            <small>
              This section isn&apos;t on your live theme, so no shopper sees it and the test can&apos;t collect anything. Add it
              to your theme to start the test and preview it here.
            </small>
            {widget.addUrl && <AddToThemeLink code={widget.code} href={widget.addUrl} />}
          </div>
        )}
        {showBars && (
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
              {num(test.showVisitors)} vs {num(test.holdVisitors)} visitors
              {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
            </small>
          </div>
        )}
        {progress !== null && (
          <div className="pv-an-progress">
            <span className="pv-an-compare__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Visitors collected">
              <i style={{ width: `${progress * 100}%` }} />
            </span>
            <small>
              {num(test.showVisitors)} vs {num(test.holdVisitors)} visitors so far
              {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
            </small>
          </div>
        )}
      </div>
      <fetcher.Form method="post" className="pv-an-test__toggle pv-ab-toggle">
        <input type="hidden" name="intent" value="test" />
        <input type="hidden" name="id" value={widget.id} />
        <input type="hidden" name="on" value={on ? "0" : "1"} />
        {!on && (
          <label className="pv-ab-split">
            <span className="pv-an-sr">Shoppers who see it</span>
            <select name="split" defaultValue={String(widget.test.split || 50)} disabled={pending}>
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
          aria-label={`Test ${widget.name}`}
          className={`pv-an-switch${on ? " is-on" : ""}`}
          disabled={pending}
        >
          <i aria-hidden="true" />
        </button>
        <span>{on ? "Testing" : "Test it"}</span>
      </fetcher.Form>
    </li>
  );
}



export default function AbTests() {
  const { failed, widgets } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const focus = params.get("focus");
  useEffect(() => {
    if (focus) document.getElementById(`test-${focus}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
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
  const hrefFor = (n: number) => {
    const next = new URLSearchParams(params);
    next.delete("focus");
    if (n === 1) next.delete("page");
    else next.set("page", String(n));
    const query = next.toString();
    return `/app/ab-tests${query ? `?${query}` : ""}`;
  };
  const running = widgets.filter((w) => w.test.status !== "off");
  const winning = widgets.filter((w) => statusOf(w.test) === "winning");
  const early = widgets.filter((w) => statusOf(w.test) === "too_early");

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
              <dd>{running.length}</dd>
            </div>
            <div>
              <dt>Winning</dt>
              <dd className="is-win">{winning.length}</dd>
            </div>
            <div>
              <dt>Collecting data</dt>
              <dd>{early.length}</dd>
            </div>
          </dl>
        </section>

        {failed && (
          <s-banner tone="critical" heading="Your tests couldn't load">
            Something went wrong on our side. Reload the page in a minute; your data is safe.
          </s-banner>
        )}

        <section className="pv-an-proven" aria-labelledby="pv-ab-list">
          <div className="pv-an-card-head">
            <div>
              <h3 id="pv-ab-list" className="pv-an-h3">
                Your sections
              </h3>
              <p className="pv-an-sub">
                Pick who sees the section during the test (50% gives an answer fastest), then switch it on.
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
