import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { isRouteErrorResponse, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { bundleTests, finishBundleTest } from "../services/bundles.server";
import { bundleTestDevices } from "../services/device-stats.server";
import { TestDevices } from "../components/DeviceReport";
import { previewPool } from "../bundles/products.server";
import { formatMoney } from "../bundles/lib";
import { MIN_ORDERS, MIN_VIEWS } from "../bundles/stats";
import { asTestResult, summarize } from "../bundles/testResults";
import { Icon } from "../components/Icon";
import { NextSteps } from "../components/NextSteps";
import { bundlePlan } from "../utils/nextSteps";
import { TestTrendChart, dayLabel, num, percent } from "../components/analytics-ui-classic";

/** Old-main look: scopes p-analytics-classic.css (s-page types have no className). */
const CLASSIC = { className: "pv-an-classic" } as Record<never, never>;

/** One bundle A/B test: verdict, every version side by side, day by day. */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const [tests, pool] = await Promise.all([bundleTests(shop.id, params.bundleId), previewPool(admin, session.shop)]);
  if (!tests[0]) throw new Response("Test not found", { status: 404 });
  const devices = await bundleTestDevices(tests[0]).catch(() => null);
  return { test: tests[0], devices, moneyFormat: pool.moneyFormat, currency: pool.currency };
};

/** Ends the test and gives everyone one version ("What to do next"). */
export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const keep = String((await request.formData()).get("keep") ?? "");
  try {
    const result = await finishBundleTest(admin, session.shop, params.bundleId ?? "", keep);
    return result.ok ? { ok: true as const, message: "Test ended: every shopper gets this offer now" } : { ok: false as const, error: result.error };
  } catch (error) {
    console.error(`Ending a bundle test failed for ${session.shop}`, error);
    return { ok: false as const, error: "The test couldn't be ended. Please try again in a minute." };
  }
};

export default function BundleTestDetail() {
  const { test, devices, moneyFormat, currency } = useLoaderData<typeof loader>();
  const result = summarize(test);
  const rivals = result.arms.filter((arm) => arm.verdict);
  const [picked, setPicked] = useState(rivals[0]?.id ?? "");
  const rival = rivals.find((arm) => arm.id === picked) ?? rivals[0];
  const money = (minor: number) => formatMoney(Math.round(minor), moneyFormat, currency);
  const top = Math.max(...result.arms.map((arm) => arm.perVisitor), 1e-9);
  const editUrl = `/app/bundles/${test.id}?tab=test`;
  const count = test.days.length;

  return (
    <s-page {...CLASSIC} heading={`A/B test: ${test.name}`} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/ab-tests">
        A/B tests
      </s-link>
      <s-button slot="secondary-actions" href={editUrl}>
        {test.status === "ended" ? "Open bundle" : "Manage test"}
      </s-button>
      <div className="pv-stack pv-home pv-an pv-abd">
        <div className="pv-an-bar">
          <div className="pv-an-detail__title">
            <span className="pv-an-row__icon pv-an-row__icon--lg">
              <Icon name="gift" size={22} />
            </span>
            <div>
              <span className="pv-an-eyebrow">
                A/B test · Bundle · <code>{test.code}</code>
              </span>
              <h2 className="pv-an-bar__title">{test.name}</h2>
            </div>
          </div>
        </div>

        {test.status === "paused" && (
          <s-banner tone="warning" heading="This bundle isn't live">
            Shoppers don&apos;t see it, so the test isn&apos;t collecting anything. Activate the bundle to go on.
          </s-banner>
        )}

        <section className={`pv-abd__verdict is-${result.tone}`}>
          <span className={`pv-an-verdict is-${result.tone}`}>{result.label}</span>
          <p>{result.text}</p>
          <small>
            {test.status === "ended" ? "Ended" : "Running"} · since {dayLabel(test.startedAt.slice(0, 10))} · {count} {count === 1 ? "day" : "days"} ·{" "}
            {num(result.visitors)} {result.visitors === 1 ? "visitor" : "visitors"}
          </small>
        </section>

        <NextSteps plan={bundlePlan(test, result)} fields={{ intent: "finish" }} />

        <s-section>
          <div className="pv-an-card-head">
            <div>
              <span className="pv-an-eyebrow">
                <Icon name="flask" size={13} /> Side by side
              </span>
              <h3>What each version earns per visitor</h3>
            </div>
          </div>
          <div className="pv-abb-cards">
            {result.arms.map((arm) => (
              <article key={arm.id} className={`pv-abb-card${arm.verdict?.tone2 === "win" ? " is-win" : ""}`}>
                <header>
                  <span className="pv-abb-letter" aria-hidden="true">
                    {arm.letter}
                  </span>
                  <div>
                    <b>{arm.name}</b>
                    <small>
                      {arm.share}% of shoppers{arm.changes.length ? ` · changed: ${arm.changes.join(", ").toLowerCase()}` : ""}
                    </small>
                  </div>
                  {arm.verdict && <span className={`pv-an-verdict is-${arm.verdict.tone2}`}>{arm.verdict.label}</span>}
                </header>
                {arm.id === "holdout" ? (
                  <p className="pv-abd__note">
                    {num(arm.totals.views)} {arm.totals.views === 1 ? "shopper" : "shoppers"} saw no bundle. Their orders aren&apos;t counted yet, so this group can&apos;t be compared.
                  </p>
                ) : (
                  <>
                    <strong className="pv-abb-big">{arm.totals.views ? money(arm.perVisitor) : "–"}</strong>
                    <span className="pv-an-compare__bar" aria-hidden="true">
                      <i className={arm.verdict ? "is-show" : undefined} style={{ width: `${(arm.perVisitor / top) * 100}%` }} />
                    </span>
                    <dl>
                      <div>
                        <dt>Visitors</dt>
                        <dd>{num(arm.totals.views)}</dd>
                      </div>
                      <div>
                        <dt>Added to cart</dt>
                        <dd>{num(arm.totals.adds)}</dd>
                      </div>
                      <div>
                        <dt>Orders</dt>
                        <dd>
                          {num(arm.totals.orders)}
                          {arm.totals.views > 0 && ` (${percent(arm.rate, 1)})`}
                        </dd>
                      </div>
                      <div>
                        <dt>Revenue</dt>
                        <dd>{money(arm.totals.revenue)}</dd>
                      </div>
                    </dl>
                    {arm.verdict && rivals.length > 1 && <p className="pv-abd__note">{arm.verdict.text}</p>}
                  </>
                )}
              </article>
            ))}
          </div>
          <p className="pv-abd__note">
            Orders and revenue are from orders with this bundle in them. We call a result only with {MIN_VIEWS}+ visitors per version, {MIN_ORDERS}+ orders and
            95% certainty.
          </p>
        </s-section>

        {rival && (
          <s-section>
            <div className="pv-an-card-head">
              <div>
                <span className="pv-an-eyebrow">
                  <Icon name="trend" size={13} /> Day by day
                </span>
                <h3>How often each version was ordered since the test started</h3>
              </div>
              {rivals.length > 1 && (
                <div className="pv-seg pv-an-tpick" role="group" aria-label="Which version">
                  {rivals.map((arm) => (
                    <button key={arm.id} type="button" className={arm.id === rival.id ? "is-on" : ""} aria-pressed={arm.id === rival.id} onClick={() => setPicked(arm.id)}>
                      {arm.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <TestTrendChart days={test.days} tests={[{ code: test.code, name: test.name, test: asTestResult(test, rival.id) }]} who={[rival.name, "Main offer"]} />
          </s-section>
        )}

        {/* "No bundle" has no orders to show. */}
        {devices && (test.status !== "ended" || Object.keys(devices).length > 0) && <TestDevices groups={devices} arms={result.arms.filter((arm) => arm.id !== "holdout")} currency={currency} />}
      </div>
    </s-page>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404)
    return (
      <s-page heading="A/B test">
        <s-banner tone="warning">This bundle has no test yet. Start one in the bundle&apos;s A/B test tab.</s-banner>
        <s-link href="/app/ab-tests">Back to A/B tests</s-link>
      </s-page>
    );
  return boundary.error(error);
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
