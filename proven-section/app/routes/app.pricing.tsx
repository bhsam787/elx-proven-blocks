import { useEffect, useRef, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { SECTIONS, isRetired } from "../sections/catalog";
import { FREE_SECTIONS, LIMITS, PLAN_NAME, PLAN_ORDER, PRICE, TRIAL_DAYS, planFromHandle, type PlanId } from "../plans";
import { loadProof } from "../services/store-proof.server";
import { planPageUrl, planView } from "../services/plan-state.server";
import { refreshPlan } from "../services/plan.server";
import { PageHero } from "../components/PageHero";
import { FreeSlotsCard, dateText } from "../components/Plan";
import { Segmented } from "../widgets/polaris";
import { rememberPage } from "../utils/pageMemory";
import type { action as planAction } from "./app.api.plan";

/**
 * Plans are chosen, changed and cancelled on Shopify's own plan page (App Pricing). This page
 * shows them and the current one; what a store may use always comes from Shopify's answer, never
 * from the `plan_handle` Shopify adds to the link back here.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const [plan, planUrl, proven] = await Promise.all([
    refreshPlan(admin, session.shop, shop.id, { force: true }).then(() => planView(shop.id)),
    planPageUrl(admin, shop.id, session.shop).catch(() => null),
    loadProof(),
  ]);
  return { plan, planUrl, total: SECTIONS.filter((section) => !isRetired(section.id)).length, summary: proven.summary };
};

export const clientLoader = rememberPage;

const TAGLINE: Record<PlanId, string> = {
  free: "Start with any 3 sections, free for good",
  growth: "Every section and the cart drawer",
  pro: "Test everything and sell more per order",
};

const features = (total: number): Record<PlanId, string[]> => ({
  free: [
    `Any ${FREE_SECTIONS} sections live, from all ${total}`,
    "Swap 1 section every 30 days",
    "Every layout, design option and custom CSS",
    "Custom data and translations",
    "Build and preview everything else as a draft",
    `${LIMITS.free.analyticsDays} days of analytics`,
    "Email support",
  ],
  growth: [
    `All ${total} sections live, no limit`,
    "Cart drawer",
    `${LIMITS.growth.liveBundles} live bundle of any kind`,
    `${LIMITS.growth.sectionTests} section A/B test at a time`,
    `${LIMITS.growth.analyticsDays} days of analytics`,
    "Priority email support",
  ],
  pro: [
    "Everything in Growth",
    `${LIMITS.pro.liveBundles} live bundles`,
    "Unlimited section A/B tests",
    "Bundle A/B tests",
    "Free gift and second-item discounts at checkout",
    `${LIMITS.pro.analyticsDays} days of analytics, by phone, tablet and desktop`,
    "Priority support and help with setup",
  ],
});

const QUESTIONS = [
  {
    q: `How do the ${FREE_SECTIONS} free sections work?`,
    a: `Pick any ${FREE_SECTIONS} sections from the whole library and click “Make it live”. They stay live for as long as you like, and you can always edit them. In the first 24 hours you can put another section in the same place. After that you can swap 1 section every 30 days. Swaps you don't use don't add up, and deleting a section doesn't open its place.`,
  },
  {
    q: "What happens to my other sections on Free?",
    a: "They're saved as drafts. You can build, style and preview as many as you like. They don't show on your store until you make them live or upgrade.",
  },
  {
    q: "How do I upgrade, downgrade or cancel?",
    a: "Click the button under any plan here. It opens Shopify's plan page, where you confirm the change yourself, also back to Free. An upgrade starts right away. A cheaper plan starts when the period you paid for ends, and until then you keep everything you have.",
  },
  {
    q: "What happens to my store when I go back to Free?",
    a: `The ${FREE_SECTIONS} sections your shoppers see most stay live, and you have 7 days to choose other ones. The rest become drafts, your cart drawer and bundles are paused, and running tests end with their results saved. Nothing is deleted. If you upgrade again, the drawer and bundles come back on.`,
  },
  {
    q: "How does the free trial work?",
    a: `Growth and Pro start with a ${TRIAL_DAYS}-day trial. Shopify asks you to approve the plan first, and you pay nothing if you go back to Free before the trial ends. Shopify counts trial days per store, so installing the app again doesn't start a new trial.`,
  },
  {
    q: "What does “proven” mean here?",
    a: "Each proven section is a pattern that won a controlled A/B test on a live online store: the version with it sold more than the version without. The library shows how many tests each one won and by how much. Results vary from store to store, so test it on yours.",
  },
  {
    q: "Does the app change my theme code?",
    a: "No. Sections are theme app blocks: you place them in the theme editor like any other section, and removing the app removes them.",
  },
];

/** After approving a plan Shopify can need a moment: ask again every 3 seconds, for a minute. */
const POLL_MS = 3000;
const POLL_TIMES = 20;

export default function Pricing() {
  const { plan, planUrl, total, summary } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const [yearly, setYearly] = useState(plan.yearly);
  const poll = useFetcher<typeof planAction>();
  const tryFetcher = useFetcher<typeof planAction>();
  const tryModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [trying, setTrying] = useState<PlanId | "open">("free");
  const [asked, setAsked] = useState(0);

  // Back from Shopify's plan page: wait until Shopify confirms the plan (now, or as the next one).
  const wanted = plan.billing ? planFromHandle(params.get("plan_handle")) : null;
  const confirmed = !wanted || plan.plan === wanted || plan.next?.plan === wanted;
  const waiting = !confirmed && asked < POLL_TIMES;
  const send = poll.submit;
  useEffect(() => {
    if (!waiting || poll.state !== "idle") return;
    const timer = window.setTimeout(() => {
      setAsked((count) => count + 1);
      void send({ intent: "refresh" }, { method: "post", action: "/app/api/plan" });
    }, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, poll.state, asked, send]);
  useEffect(() => {
    if (!wanted || !confirmed) return;
    shopify.toast.show(plan.plan === wanted ? `You're on the ${PLAN_NAME[wanted]} plan` : `Done. ${PLAN_NAME[wanted]} starts when your current period ends.`);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("plan_handle");
      next.delete("charge_id");
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [wanted, confirmed, plan.plan, setParams]);

  useEffect(() => {
    if (tryFetcher.state !== "idle" || !tryFetcher.data) return;
    tryModal.current?.hideOverlay();
    if (tryFetcher.data.ok) shopify.toast.show(tryFetcher.data.message);
    else shopify.toast.show(tryFetcher.data.error, { isError: true });
  }, [tryFetcher.state, tryFetcher.data]);

  const current = plan.plan === "open" ? null : plan.plan;
  const list = features(total);
  const next = plan.next;
  // The one highlighted card: the plan they pay for, else the one we recommend.
  const focus = current === "growth" || current === "pro" ? current : "growth";

  /** What the button under a plan does. */
  const label = (id: PlanId) => {
    if (id === current) {
      if (next?.cancelled) return `Keep ${PLAN_NAME[id]}`;
      if (id === "free") return "Your current plan";
      return plan.yearly === yearly ? "Manage plan" : `Switch to ${yearly ? "yearly" : "monthly"}`;
    }
    if (id === "free") return "Switch to Free";
    return current && PLAN_ORDER.indexOf(id) < PLAN_ORDER.indexOf(current) ? `Switch to ${PLAN_NAME[id]}` : `Get ${PLAN_NAME[id]}`;
  };

  return (
    <s-page heading="Pricing">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <s-stack gap="base">
        <PageHero
          id="pv-pricing-title"
          eyebrow="Plans"
          title={
            <>
              Start free. Grow when <em>it pays off</em>
            </>
          }
          lead={`The patterns in this library won ${summary.winningTests} A/B tests, with a typical lift of ${(summary.medianLift * 100).toFixed(1)}%. Put 3 of them on your store for free and see how they do.`}
          lines={[
            { text: `Pick any ${FREE_SECTIONS} sections. They're yours for $0, for as long as you like.`, pose: "celebrate" },
            { text: "You can change or cancel your plan any time, right here.", pose: "salute" },
          ]}
        />

        {waiting && (
          <s-banner tone="info" heading="Confirming your plan with Shopify…">
            <s-paragraph>This usually takes a few seconds. You can keep using the app.</s-paragraph>
          </s-banner>
        )}
        {!confirmed && !waiting && (
          <s-banner tone="warning" heading="Shopify hasn't confirmed your new plan yet">
            <s-paragraph>If you approved it, it will show up here shortly. If you didn&apos;t, nothing changed and you were not charged.</s-paragraph>
            <s-button slot="secondary-actions" onClick={() => setAsked(0)}>
              Check again
            </s-button>
          </s-banner>
        )}
        {!plan.billing && (
          <s-banner tone="info" heading={current ? `Trying the ${PLAN_NAME[current]} plan` : "Early access: everything is open"}>
            <s-paragraph>
              {current
                ? "This development store works as if it were on this plan. Nothing is charged."
                : "Paid plans aren't switched on yet, so nothing is charged. The plans below show what comes next."}
            </s-paragraph>
            {current && (
              <s-button
                slot="secondary-actions"
                onClick={() => {
                  setTrying("open");
                  tryModal.current?.showOverlay();
                }}
              >
                Open everything again
              </s-button>
            )}
          </s-banner>
        )}
        {current && next && (
          <s-banner tone={next.cancelled ? "warning" : "info"} heading={next.cancelled ? `Your ${PLAN_NAME[current]} plan ends${plan.endsAt ? ` on ${dateText(plan.endsAt)}` : " soon"}` : `${PLAN_NAME[next.plan]} starts${plan.endsAt ? ` on ${dateText(plan.endsAt)}` : " when your current period ends"}`}>
            <s-paragraph>
              Until then you keep everything in {PLAN_NAME[current]}. {next.cancelled ? "To keep it, approve the plan again on Shopify's plan page." : "Changed your mind? Pick another plan below, it replaces this change."}
            </s-paragraph>
            {next.cancelled && planUrl && (
              <s-button slot="secondary-actions" href={planUrl} target="_top">
                Keep {PLAN_NAME[current]}
              </s-button>
            )}
          </s-banner>
        )}

        <div className="pm-billing">
          <Segmented
            label="Billing period"
            value={yearly ? "year" : "month"}
            options={[
              { value: "month", label: "Monthly" },
              { value: "year", label: "Yearly (2 months free)" },
            ]}
            onValue={(value) => setYearly(value === "year")}
          />
        </div>

        <s-query-container>
          <s-grid gridTemplateColumns="@container (inline-size <= 760px) 1fr, 1fr 1fr 1fr" gap="base">
            {PLAN_ORDER.map((id) => {
              const isCurrent = id === current;
              const idle = isCurrent && id === "free" && !next?.cancelled;
              return (
                <div key={id} className={`pm-plan${id === focus ? " is-focus" : ""}`}>
                  <s-box padding="base" border="base" borderRadius="base" background={id === focus ? "transparent" : "base"} blockSize="100%">
                    <s-stack gap="base">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-heading>{PLAN_NAME[id]}</s-heading>
                        {isCurrent && (
                          <s-badge tone="success" icon="check">
                            {plan.trialEndsAt ? `Trial until ${dateText(plan.trialEndsAt)}` : "Current plan"}
                          </s-badge>
                        )}
                        {id === focus && !isCurrent && !next && <s-badge tone="success">Recommended</s-badge>}
                        {next && !next.cancelled && next.plan === id && !isCurrent && <s-badge tone="info">Starts next</s-badge>}
                      </s-stack>
                      <s-text color="subdued">{TAGLINE[id]}</s-text>
                      <div className="pm-plan__price">
                        <span className="pm-plan__amount">${yearly ? PRICE[id].year : PRICE[id].month}</span>
                        <s-text color="subdued">{id === "free" ? "forever" : yearly ? "per year" : "every 30 days"}</s-text>
                      </div>
                      {plan.billing && planUrl ? (
                        <s-button variant={id === "growth" && !isCurrent && current === "free" ? "primary" : "secondary"} inlineSize="fill" disabled={idle || undefined} href={idle ? undefined : planUrl} target="_top">
                          {label(id)}
                        </s-button>
                      ) : plan.canTry ? (
                        <s-button
                          inlineSize="fill"
                          disabled={isCurrent || undefined}
                          onClick={() => {
                            setTrying(id);
                            tryModal.current?.showOverlay();
                          }}
                        >
                          {isCurrent ? "Trying this plan" : `Try as ${PLAN_NAME[id]}`}
                        </s-button>
                      ) : (
                        <s-text color="subdued">{plan.billing ? "Shopify's plan page can't be opened right now. Reload to try again." : "Not available yet"}</s-text>
                      )}
                      <s-text color="subdued">{id === "free" ? "No charge, no end date" : `${TRIAL_DAYS}-day free trial`}</s-text>
                      <s-divider />
                      <s-stack gap="small-200">
                        {list[id].map((text) => (
                          <s-grid key={text} gridTemplateColumns="auto 1fr" gap="small-200" alignItems="start">
                            <s-icon type="check" tone="success" />
                            <s-text>{text}</s-text>
                          </s-grid>
                        ))}
                      </s-stack>
                    </s-stack>
                  </s-box>
                </div>
              );
            })}
          </s-grid>
        </s-query-container>
        <s-text color="subdued">
          Prices in USD, billed by Shopify. You choose, change and cancel your plan on Shopify&apos;s plan page, where you also pick monthly or yearly.
        </s-text>
        <FreeSlotsCard upgrade={false} />

        <s-section heading="Questions, answered">
          <div className="pm-faq">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <div>
                  <s-paragraph>{a}</s-paragraph>
                </div>
              </details>
            ))}
          </div>
        </s-section>
      </s-stack>

      <s-modal id="pv-try-plan" heading={trying === "open" ? "Open everything again?" : `Try this store on ${PLAN_NAME[trying]}?`} ref={tryModal}>
        <s-paragraph>
          {trying === "open"
            ? "Every feature opens again, and a cart drawer or bundles that a plan paused come back on."
            : "Only for development stores, nothing is charged. The plan's limits apply for real: sections over the limit go off the store, a cart drawer or bundles the plan doesn't include are paused, and running A/B tests over the limit end. They don't restart by themselves."}
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          loading={tryFetcher.state !== "idle" || undefined}
          onClick={() => void tryFetcher.submit({ intent: "try", plan: trying === "open" ? "" : trying }, { method: "post", action: "/app/api/plan" })}
        >
          {trying === "open" ? "Open everything" : `Try ${PLAN_NAME[trying]}`}
        </s-button>
        <s-button slot="secondary-actions" commandFor="pv-try-plan" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}
