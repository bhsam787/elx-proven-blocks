import { useEffect, useState, type ReactNode } from "react";
import { timeAgo } from "../utils/time";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, useFetcher, useLoaderData, useNavigate, useRouteError, useSearchParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { publishWidgets } from "../services/widgets.server";
import {
  getAnalyticsSummary,
  sampleAnalyticsSummary,
  setWidgetTest,
  type AnalyticsSummary,
  type WidgetStats,
} from "../services/analytics.server";
import { findSection } from "../sections/catalog";
import { Pager } from "../components/Pager";
import {
  KpiGrid,
  MIN_ORDERS,
  MIN_VISITORS,
  VERDICT_TONE,
  dayLabel,
  useFieldEvent,
  type PolarisIcon,
  num,
  percent,
  statusOf,
  verdictOf,
} from "../components/analytics-ui";

/**
 * A/B tests on the merchant's own store: hide a section from a random share of
 * shoppers and compare who orders more. The only page that makes causal claims.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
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
    summary = await getAnalyticsSummary(shop.id, "30d");
  } catch (error) {
    console.error(`A/B tests failed for ${session.shop}`, error);
    failed = true;
  }
  // Example results on request (clearly labelled), to show what a test looks like.
  // Example results are on by default (for now); ?example=0 shows the real tests.
  const example = new URL(request.url).searchParams.get("example") !== "0";
  // Last change per section: created, edited/saved, or a test switched on or off.
  const changedAt = new Map(
    shop.widgets.map((widget) => {
      const times = [widget.createdAt, widget.updatedAt, widget.testStartedAt].filter((t): t is Date => !!t);
      return [widget.id, new Date(Math.max(...times.map((t) => t.getTime()))).toISOString()];
    }),
  );
  const widgets = (example ? sampleAnalyticsSummary("30d", infos) : summary)?.widgets ?? [];
  return {
    failed,
    example,
    widgets: widgets.map((widget) => ({ ...widget, changedAt: changedAt.get(widget.id) ?? null })),
    count: infos.length,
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

function TestRow({
  widget,
  disabled,
  focus,
  first,
}: {
  widget: WidgetStats & { changedAt: string | null };
  disabled: boolean;
  focus: boolean;
  first: boolean;
}) {
  const fetcher = useFetcher<typeof action>();
  const pending = fetcher.state !== "idle";
  const on = pending ? fetcher.formData?.get("on") === "1" : widget.test.status !== "off";
  const [split, setSplit] = useState(String(widget.test.split || 50));
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) shopify.toast.show(fetcher.data.message);
    else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);
  const splitRef = useFieldEvent<HTMLElementTagNameMap["s-select"]>(
    "change",
    (element) => setSplit(element.value),
    (element) => {
      if (element.value !== split) element.value = split;
    },
  );
  const switchRef = useFieldEvent<HTMLElementTagNameMap["s-switch"]>(
    "change",
    () => {
      const form = new FormData();
      form.set("intent", "test");
      form.set("id", widget.id);
      form.set("on", on ? "0" : "1");
      if (!on) form.set("split", split);
      fetcher.submit(form, { method: "post" });
    },
    (element) => {
      if (element.checked !== on) element.checked = on;
    },
  );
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
    <s-stack gap="base">
      {!first && <s-divider />}
      <div id={`test-${widget.id}`} className="pv-pa-anchor">
        <s-box padding={focus ? "base" : "none"} background={focus ? "subdued" : "transparent"} borderRadius="base">
          <s-query-container><s-grid gridTemplateColumns="@container (inline-size <= 600px) 1fr, 1fr auto" gap="base" alignItems="start">
            <s-stack gap="small-200">
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-text type="strong">{widget.name}</s-text>
                <s-badge>{widget.code}</s-badge>
                <s-badge tone={VERDICT_TONE[verdict.tone]}>{verdict.label}</s-badge>
                {widget.changedAt && (
                  <span title={new Date(widget.changedAt).toLocaleString()}>
                    <s-text color="subdued">Updated {timeAgo(widget.changedAt)}</s-text>
                  </span>
                )}
              </s-stack>
              <s-text>
                {status === "off"
                  ? widget.totals.views > 0
                    ? `${num(widget.totals.views)} shopper views in the last 30 days. ${
                        widget.totals.views >= 1000 ? "Enough traffic for a quick answer." : "Busier sections give an answer faster."
                      }`
                    : "No shopper has seen it in the last 30 days. Add it to your theme before testing."
                  : verdict.text}
              </s-text>
              {status !== "off" && (
                <s-text color="subdued">Showing it to {test.split}% of shoppers, hidden from the rest</s-text>
              )}
              {showBars && (
                <div aria-label="Share of visitors who ordered" role="group">
                  <div className="pv-pa-pair">
                    <s-text color="subdued">Saw it</s-text>
                    <span className="pv-pa-pair__track">
                      <i className="is-main" style={{ width: `${(test.showConversion / scale) * 100}%` }} />
                    </span>
                    <s-text type="strong">{percent(test.showConversion, 1)}</s-text>
                    <s-text color="subdued">Didn&apos;t see it</s-text>
                    <span className="pv-pa-pair__track">
                      <i style={{ width: `${(test.holdConversion / scale) * 100}%` }} />
                    </span>
                    <s-text color="subdued">{percent(test.holdConversion, 1)}</s-text>
                  </div>
                  <s-text color="subdued">
                    {num(test.showVisitors)} vs {num(test.holdVisitors)} visitors
                    {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
                  </s-text>
                </div>
              )}
              {progress !== null && (
                <s-stack gap="small-100">
                  <s-progress value={Math.round(progress * 100)} max={100} accessibilityLabel="Visitors collected" />
                  <s-text color="subdued">
                    {num(test.showVisitors)} vs {num(test.holdVisitors)} visitors so far
                    {test.startedAt ? ` · since ${dayLabel(test.startedAt)}` : ""}
                  </s-text>
                </s-stack>
              )}
            </s-stack>
            <span title={disabled ? "Example data: switch to your real numbers to run a test" : undefined}>
              <s-stack direction="inline" gap="base" alignItems="center">
                {!on && (
                  <s-box inlineSize="150px">
                    <s-select
                      ref={splitRef}
                      label="Shoppers who see it"
                      labelAccessibilityVisibility="exclusive"
                      value={split}
                      disabled={disabled || pending || undefined}
                    >
                      <s-option value="50">Show to 50%</s-option>
                      <s-option value="70">Show to 70%</s-option>
                      <s-option value="90">Show to 90%</s-option>
                    </s-select>
                  </s-box>
                )}
                <s-switch
                  ref={switchRef}
                  label={on ? "Testing" : "Test it"}
                  accessibilityLabel={`Test ${widget.name}`}
                  checked={on}
                  disabled={disabled || pending || undefined}
                />
              </s-stack>
            </span>
          </s-grid></s-query-container>
        </s-box>
      </div>
    </s-stack>
  );
}

export default function AbTests() {
  const { failed, example, widgets, count } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const focus = params.get("focus");
  useEffect(() => {
    if (focus) document.getElementById(`test-${focus}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focus]);
  const exampleRef = useFieldEvent<HTMLElementTagNameMap["s-switch"]>(
    "change",
    () => navigate(example ? "/app/ab-tests?example=0" : "/app/ab-tests", { preventScrollReset: true }),
    (element) => {
      if (element.checked !== example) element.checked = example;
    },
  );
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
    <s-page heading="A/B tests">
      <s-button slot="primary-action" href="/app/analytics">
        Analytics
      </s-button>
      <div className="pv-pa">
        <s-section heading="Know for sure a section earns its place">
          <s-stack gap="base">
            <s-paragraph color="subdued">
              Analytics shows how shoppers who saw a section behave. A test goes one step further: it proves the
              section itself made the difference. Optional, and you can stop it any time.
            </s-paragraph>
            <s-query-container><s-grid gridTemplateColumns="@container (inline-size <= 600px) 1fr, 1fr 1fr 1fr" gap="base">
              {[
                {
                  title: "We split shoppers at random",
                  text: "Some see the section, the rest don't. Each shopper stays in their group.",
                },
                {
                  title: "We count orders in each group",
                  text: "Same store, same days, same prices. Only the section is different.",
                },
                {
                  title: "You get a verdict in plain words",
                  text: "\u201cWinning, 95% sure\u201d, or \u201cToo early\u201d until there's enough data.",
                },
              ].map((step, index) => (
                <s-box key={step.title} border="base" borderRadius="base" padding="base">
                  <s-stack gap="small-200">
                    <s-stack direction="inline">
                      <s-badge>{`Step ${index + 1}`}</s-badge>
                    </s-stack>
                    <s-heading>{step.title}</s-heading>
                    <s-text color="subdued">{step.text}</s-text>
                  </s-stack>
                </s-box>
              ))}
            </s-grid></s-query-container>
            <s-divider />
            <KpiGrid columns={3}>
              <Stat label="Tests running" value={running.length} />
              <Stat label="Winning" value={winning.length} tone="success" />
              <Stat label="Collecting data" value={early.length} />
            </KpiGrid>
          </s-stack>
        </s-section>

        {failed && (
          <s-banner tone="critical" heading="Your tests couldn't load">
            Something went wrong on our side. Reload the page in a minute; your data is safe.
          </s-banner>
        )}
        {example && (
          <s-banner tone="info" heading="Example data">
            These are example results to show what a test looks like.{" "}
            <s-link href="/app/ab-tests?example=0">Show my sections</s-link>
          </s-banner>
        )}

        <s-section heading="Your sections">
          <s-stack gap="base">
            <s-query-container><s-grid gridTemplateColumns="@container (inline-size <= 560px) 1fr, 1fr auto" gap="base" alignItems="center">
              <s-text color="subdued">
                Pick who sees the section during the test (50% gives an answer fastest), then switch it on.
              </s-text>
              {count > 0 && <s-switch ref={exampleRef} label="Example data" checked={example} />}
            </s-grid></s-query-container>
            {widgets.length === 0 ? (
              <s-stack gap="small-200" alignItems="start">
                <s-text color="subdued">Create a section first, then test it here.</s-text>
                <s-button href="/app/library">Browse sections</s-button>
              </s-stack>
            ) : (
              <>
                <s-stack gap="base">
                  {visible.map((widget, index) => (
                    <TestRow
                      key={widget.id}
                      widget={widget}
                      disabled={example}
                      focus={focus === widget.id}
                      first={index === 0}
                    />
                  ))}
                </s-stack>
                {pages > 1 && (
                  <Pager page={page} pages={pages} total={ordered.length} start={start} shown={visible.length} hrefFor={hrefFor} />
                )}
              </>
            )}
          </s-stack>
        </s-section>

        <s-section heading="A fair test, in four steps">
          <s-stack gap="base">
            <s-paragraph color="subdued">
              The section is the only difference between the two groups, so the result is about the section.
            </s-paragraph>
            <s-query-container><s-grid
              gridTemplateColumns="@container (inline-size <= 640px) 1fr 1fr, 1fr 1fr 1fr 1fr"
              gap="base"
            >
              <HowTile icon="split" title="1. Who sees what">
                Each shopper joins a group at random the first time they reach the section, and stays in it. The
                &quot;hidden&quot; group simply doesn&apos;t see it; nothing else changes.
              </HowTile>
              <HowTile icon="clock" title="2. When you get an answer">
                &quot;Too early&quot; until both groups have {MIN_VISITORS}+ shoppers and there are {MIN_ORDERS}+ orders.
                Busy stores know in days, quieter ones in a few weeks.
              </HowTile>
              <HowTile icon="target" title="3. What &quot;95% sure&quot; means">
                Given the data, there&apos;s a 95% chance the section really brings more orders. Below that, we say so.
              </HowTile>
              <HowTile icon="check-circle" title="4. The cost">
                While a test runs, some shoppers don&apos;t see the section. If it&apos;s winning they miss out, so stop the
                test once you have your answer.
              </HowTile>
            </s-grid></s-query-container>
          </s-stack>
        </s-section>
      </div>
    </s-page>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "success" }) {
  return (
    <s-box padding="small-100">
      <s-stack gap="small-200">
        <s-heading>{label}</s-heading>
        <span className={`pv-pa-kpi${tone ? " is-success" : ""}`}>{value}</span>
      </s-stack>
    </s-box>
  );
}

function HowTile({ icon, title, children }: { icon: PolarisIcon; title: string; children: ReactNode }) {
  return (
    <s-box border="base" borderRadius="base" padding="base">
      <s-stack gap="small-200">
        <s-icon type={icon} />
        <s-heading>{title}</s-heading>
        <s-text color="subdued">{children}</s-text>
      </s-stack>
    </s-box>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) || error instanceof Response) return boundary.error(error);
  return (
    <s-page heading="A/B tests">
      <s-banner tone="critical" heading="Your tests couldn't load">
        Something went wrong while building this page. Reload in a minute; your data is safe.
      </s-banner>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
