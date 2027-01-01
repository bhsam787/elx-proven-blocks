import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { SECTIONS, isRetired } from "../sections/catalog";
import { FREE_SECTIONS, LIMITS, PLAN_NAME, PRICE, TRIAL_DAYS, planFromHandle, type PlanId } from "../plans";
import { loadProof } from "../services/store-proof.server";
import { planPageUrl, planView } from "../services/plan-state.server";
import { refreshPlan } from "../services/plan.server";
import { PageHero } from "../components/PageHero";
import type { ElxBotLine } from "../components/ElxBot";
import { PlanCards } from "../components/PlanCards";
import { FreeSlotsCard, dateText, usePlan } from "../components/Plan";
import { rememberPage } from "../utils/pageMemory";
import type { action as planAction } from "./app.api.plan";
import { WatchVideo } from "../components/WatchVideo";
import { videoOf } from "../data/videos";

/**
 * Plans are chosen, changed and cancelled on Shopify's own plan page (App Pricing). This page only
 * explains: the current plan, what each plan includes, and ONE button to Shopify's page, so nobody
 * chooses a plan twice; what a store may use always comes from Shopify's answer, never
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
    a: "Click “Switch plan” on this page. It opens Shopify's plan page, where you choose the plan and monthly or yearly, also to go back to Free. An upgrade starts right away. A cheaper plan starts when the period you paid for ends, and until then you keep everything you have.",
  },
  {
    q: "What happens to my store when I go back to Free?",
    a: `The ${FREE_SECTIONS} sections your shoppers see most stay live, and you have 7 days to choose other ones. The rest become drafts, your cart drawer and bundles are paused, and running tests end with their results saved. Nothing is deleted. If you upgrade again, the drawer and bundles come back on.`,
  },
  {
    q: "How does the free trial work?",
    a: `New stores get ${TRIAL_DAYS} days free on Growth or Pro. Shopify asks you to approve the plan first, and you pay nothing if you go back to Free before the trial ends. Shopify counts the days per store and shares them between both plans, so switching plans or installing the app again doesn't start a new trial. If you've used some already, Shopify's plan page shows how many you have left.`,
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

/** The banner talks about the plan the store is on: a paying merchant is never told to start free. */
function heroOf(current: PlanId | null, won: string): { title: ReactNode; lead: string; lines: ElxBotLine[] } {
  const change: ElxBotLine = { text: "You can change or cancel your plan any time.", pose: "salute" };
  if (current === "growth")
    return {
      title: <>Every section is open. <em>Keep growing</em></>,
      lead: `${won} On Growth you can use all of them at once, with the cart drawer, a bundle and an A/B test on your own store.`,
      lines: [{ text: "No limit on live sections. Add as many as you like!", pose: "celebrate" }, change],
    };
  if (current === "pro")
    return {
      title: <>You have everything. <em>Test it all</em></>,
      lead: `${won} On Pro you can use all of them, run up to ${LIMITS.pro.liveBundles} bundles and test sections and bundles on your own store.`,
      lines: [{ text: "Run as many section tests as you like, and test your bundles too!", pose: "celebrate" }, change],
    };
  return {
    title: <>Start free. Grow when <em>it pays off</em></>,
    lead: `${won} Put ${FREE_SECTIONS} of them on your store for free and see how they do.`,
    lines: [{ text: `Pick any ${FREE_SECTIONS} sections. They're yours for $0, for as long as you like.`, pose: "celebrate" }, change],
  };
}

/** After approving a plan Shopify can need a moment: ask again every 3 seconds, for a minute. */
const POLL_MS = 3000;
const POLL_TIMES = 20;

export default function Pricing() {
  const { plan, planUrl, total, summary } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const poll = useFetcher<typeof planAction>();
  const tryFetcher = useFetcher<typeof planAction>();
  const tryModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [trying, setTrying] = useState<PlanId | "open">("free");
  const [asked, setAsked] = useState(0);

  // Back from Shopify's plan page: wait until Shopify confirms the plan (now, or as the next one).
  const wanted = plan.billing ? planFromHandle(params.get("plan_handle")) : null;
  const confirmed = !wanted || plan.plan === wanted || plan.next?.plan === wanted;
  const waiting = !confirmed && asked < POLL_TIMES;
  // The plan is known, the store is still being updated: ask until that is done too.
  const switching = confirmed && plan.switching;
  const polling = waiting || (switching && asked < POLL_TIMES);
  const send = poll.submit;
  useEffect(() => {
    if (!polling || poll.state !== "idle") return;
    const timer = window.setTimeout(() => {
      setAsked((count) => count + 1);
      void send({ intent: "refresh" }, { method: "post", action: "/app/api/plan" });
    }, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [polling, poll.state, asked, send]);
  // Back from Shopify: always start at the top, whatever the browser remembered.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("plan_handle")) window.scrollTo(0, 0);
  }, []);
  // The rest of the app (layout) read the plan when it opened. Changed since: this reads it again, once.
  const known = usePlan();
  const outdated = known.plan !== plan.plan;
  const told = useRef(false);
  useEffect(() => {
    if (!outdated || polling || told.current || poll.state !== "idle") return;
    told.current = true;
    void send({ intent: "refresh" }, { method: "post", action: "/app/api/plan" });
  }, [outdated, polling, poll.state, send]);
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
  const next = plan.next;

  const paid = current === "growth" || current === "pro";
  const period = (id: PlanId, yearly: boolean) => (yearly ? `$${PRICE[id].year} per year` : `$${PRICE[id].month} every 30 days`);
  const today = !paid
    ? ""
    : plan.trialEndsAt
      ? `Free trial until ${dateText(plan.trialEndsAt)}, then ${period(current, plan.yearly)}.`
      : `${period(current, plan.yearly)}, billed by Shopify.`;
  // One button per page: beside the current plan when they pay, under the plans when they don't.
  const where = planUrl ? "Upgrade, downgrade or cancel on Shopify's plan page. Prices in USD." : "Shopify's plan page can't be opened right now. Reload to try again.";

  const won = `The patterns in this library won ${summary.winningTests} A/B tests, with a typical lift of ${(summary.medianLift * 100).toFixed(1)}%.`;
  const hero = heroOf(current, won);

  return (
    <s-page heading="Plan">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <s-stack gap="base">
        <PageHero key={current ?? "open"} id="pv-pricing-title" eyebrow="Your plan" title={hero.title} lead={hero.lead} lines={hero.lines}>
          {videoOf("plans") && <WatchVideo id="plans" label="How plans work" />}
        </PageHero>

        {waiting && (
          <s-banner tone="info" heading="Confirming your plan with Shopify…">
            <s-paragraph>This usually takes a few seconds. You can keep using the app.</s-paragraph>
          </s-banner>
        )}
        {switching && (
          <s-banner tone={polling ? "info" : "warning"} heading={polling ? "Updating your store to the new plan…" : "Your store isn't fully updated yet"}>
            <s-paragraph>{polling ? "This can take half a minute. You can keep using the app." : "We try again every time you open the app."}</s-paragraph>
            {!polling && (
              <s-button slot="secondary-actions" onClick={() => setAsked(0)}>
                Try again
              </s-button>
            )}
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
              Until then you keep everything in {PLAN_NAME[current]}. {next.cancelled ? "To keep it, approve the plan again on Shopify's plan page." : "Changed your mind? Choose another plan on Shopify's plan page, it replaces this change."}
            </s-paragraph>
            {next.cancelled && planUrl && (
              <s-button slot="secondary-actions" href={planUrl} target="_top">
                Keep {PLAN_NAME[current]}
              </s-button>
            )}
          </s-banner>
        )}

        {plan.billing && paid && (
          <s-section heading="Your plan">
            <div className="pm-current">
              <s-stack gap="small-300">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <span className="pm-now">{PLAN_NAME[current]}</span>
                  <s-badge tone={next?.cancelled ? "warning" : "success"}>{next?.cancelled ? "Ending" : plan.trialEndsAt ? "Free trial" : "Active"}</s-badge>
                </s-stack>
                <s-text>{today}</s-text>
                <s-text color="subdued">{where}</s-text>
              </s-stack>
              {planUrl && (
                <a className="pm-switch" href={planUrl} target="_top">
                  Switch plan
                </a>
              )}
            </div>
          </s-section>
        )}

        <div className="pm-freeslots">
          <FreeSlotsCard upgrade={false} plan={plan} />
        </div>

        <PlanCards
          current={current}
          total={total}
          yearly={plan.yearly}
          currentNote={plan.trialEndsAt ? `Trial until ${dateText(plan.trialEndsAt)}` : undefined}
          startsNext={next && !next.cancelled ? next.plan : null}
          action={
            plan.canTry
              ? (id) => (
                  <s-button
                    inlineSize="fill"
                    disabled={id === current || undefined}
                    onClick={() => {
                      setTrying(id);
                      tryModal.current?.showOverlay();
                    }}
                  >
                    {id === current ? "Trying this plan" : `Try as ${PLAN_NAME[id]}`}
                  </s-button>
                )
              : undefined
          }
        />
        {plan.billing && !paid && (
          <div className="pm-choose">
            {planUrl && (
              <a className="pm-switch" href={planUrl} target="_top">
                {current ? "Switch plan" : "Choose a plan"}
              </a>
            )}
            <s-text color="subdued">
              {where}
            </s-text>
          </div>
        )}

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
