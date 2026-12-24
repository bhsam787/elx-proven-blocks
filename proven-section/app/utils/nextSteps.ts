/**
 * What to do with an A/B test result: plain steps for every outcome of section
 * tests and bundle tests (shared by the test pages and lists). Pure, unit-tested
 * in packages/bundle-core/test/nextSteps.test.ts.
 */
import { MIN_ORDERS_TOTAL, MIN_VISITORS_PER_GROUP, type TestStatus } from "../services/analytics-stats";
import { MIN_ORDERS, MIN_VIEWS } from "../bundles/stats";
import type { BundleTestInfo, BundleTestSummary } from "../bundles/testResults";

export type NextAction =
  | { kind: "link"; label: string; href: string; external?: boolean }
  /** Ends the test, after asking. `keep`: the version everyone gets ("main" or a variant id; "show" for sections). */
  | { kind: "finish"; label: string; keep: string; confirm: string };

export interface NextStep {
  title: string;
  text: string;
  done?: boolean;
  actions?: NextAction[];
}
export interface NextPlan {
  /** One short line, also shown in the test lists ("Next: …"). */
  headline: string;
  steps: NextStep[];
}

/** Weekdays and weekends sell differently: a result needs one full week. */
export const FULL_WEEK = 7;
/** After this long without a difference, more waiting rarely helps. */
export const LONG_ENOUGH = 28;

const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;
const daysRun = (startedAt: string | null, now: Date) => (startedAt ? Math.max(0, (now.getTime() - Date.parse(startedAt)) / 864e5) : 0);

/** Days until every group has enough visitors and the test enough orders, at the pace so far; null = no pace yet. */
export function daysToGo(groups: number[], orders: number, ran: number, need: { visitors: number; orders: number }): number | null {
  const days = Math.max(1, ran);
  let left = 0;
  for (const visitors of groups) {
    if (visitors >= need.visitors) continue;
    if (!visitors) return null;
    left = Math.max(left, (need.visitors - visitors) / (visitors / days));
  }
  if (orders < need.orders) {
    if (!orders) return null;
    left = Math.max(left, (need.orders - orders) / (orders / days));
  }
  return Math.max(1, Math.ceil(left - 1e-6));
}

const waitText = (days: number | null) =>
  days === null
    ? "There's too little traffic so far to say how long it takes."
    : days > 60
      ? `At this pace it takes more than ${Math.floor(days / 30)} months.`
      : `At this pace you'll know in about ${count(days, "day")}.`;
const weekStep = (ran: number): NextStep | null => {
  const left = Math.ceil(FULL_WEEK - ran);
  return left > 0
    ? { title: "Let it finish its first week", text: `Weekdays and weekends sell differently. Give it ${count(left, "more day")}, then act on the result.` }
    : null;
};
const steps = (...list: (NextStep | null | false | undefined)[]) => list.filter((step): step is NextStep => Boolean(step));

/* ---------------------------------------------------------------- sections */

export interface SectionTestFacts {
  id: string;
  name: string;
  status: TestStatus;
  startedAt: string | null;
  showVisitors: number;
  holdVisitors: number;
  orders: number;
  split: number;
  /** On the live theme? null = unknown. */
  onTheme: boolean | null;
  /** Theme editor, on the page where the section is. */
  themeUrl: string | null;
}

export function sectionPlan(test: SectionTestFacts, now = new Date()): NextPlan | null {
  const ran = daysRun(test.startedAt, now);
  const edit = (label: string): NextAction => ({ kind: "link", label, href: `/app/widgets/${test.id}` });
  const another: NextStep = {
    title: "Test your next section",
    text: "One at a time on a page is easiest to read. Start with the busiest one that isn't tested yet.",
    actions: [{ kind: "link", label: "Pick a section to test", href: "/app/ab-tests" }],
  };
  const stop = (label: string, confirm: string): NextAction => ({ kind: "finish", label, keep: "show", confirm });
  const everyone = `The test ends and all shoppers see ${test.name}. Its numbers go away from this page; a new test starts counting from zero.`;
  switch (test.status) {
    case "winning":
      if (test.onTheme === false)
        return {
          headline: "Put it back on your theme",
          steps: [
            { title: "Put it back on your theme", text: "It brought more orders, but it isn't on your live theme now. Use the Add to theme button above, then save in the theme editor." },
            { title: "Show it to everyone", text: "Then end the test, so no shopper misses it.", actions: [stop("End test, show to everyone", everyone)] },
            another,
          ],
        };
      return {
        headline: ran < FULL_WEEK ? "Finish the first week, then show it to everyone" : "Show it to everyone",
        steps: steps(
          weekStep(ran),
          {
            title: "Show it to everyone",
            text: `${100 - test.split}% of your shoppers still don't see it, so you're missing orders while the test runs. End the test and keep the section.`,
            actions: [stop("End test, show to everyone", everyone)],
          },
          { title: "Use it on more pages", text: "What works here may work elsewhere too. Add it to other pages from its Placement tab, and test it there again.", actions: [{ kind: "link", label: "Open Placement", href: `/app/widgets/${test.id}?tab=place` }] },
          another,
        ),
      };
    case "losing":
      return {
        headline: test.onTheme === false ? "It's off your theme: end the test" : ran < FULL_WEEK ? "Finish the first week, then take it off or change it" : "Take it off your theme, or change it",
        steps: steps(
          weekStep(ran),
          {
            title: "Take it off your theme",
            text: "Remove the ELX block in the theme editor and save. Do this before you end the test: ending it shows the section to everyone.",
            done: test.onTheme === false,
            actions: test.onTheme !== false && test.themeUrl ? [{ kind: "link", label: "Open theme editor", href: test.themeUrl, external: true }] : undefined,
          },
          {
            title: "End the test",
            text: "Once the block is gone, there is nothing left to compare.",
            actions: test.onTheme === false ? [stop("End test", `The test for ${test.name} ends. The section isn't on your theme, so shoppers won't see it.`)] : undefined,
          },
          { title: "Try a different version", text: "The idea may still be right. Change one big thing (another layout, a shorter text, another place on the page), add it again and start a new test.", actions: [edit("Edit section")] },
        ),
      };
    case "no_difference":
      return ran < LONG_ENOUGH
        ? {
            headline: "Let it run a little longer",
            steps: steps(
              { title: "Leave it running", text: `Small differences need more shoppers to show. Give it up to ${LONG_ENOUGH} days in total (${count(Math.ceil(LONG_ENOUGH - ran), "day")} left), and don't change the section meanwhile.` },
              { title: "Still no difference then?", text: "Make a bigger change and test again, or keep the section if you like how it looks: it doesn't cost you orders that we can see." },
            ),
          }
        : {
            headline: "Make a bigger change, or keep it as it is",
            steps: steps(
              { title: "Decide: keep it or change it", text: "After four weeks, more waiting rarely helps. We see no clear effect on orders, so keep it if you like it.", actions: [stop("End test, keep the section", everyone)] },
              { title: "Or try something bolder", text: "End the test, change one big thing (layout, offer or place on the page) and start a new test, so the new version is counted from zero.", actions: [edit("Edit section")] },
              another,
            ),
          };
    case "too_early": {
      if (test.onTheme === false) return { headline: "Add it to your theme", steps: [{ title: "Add it to your theme", text: "The section isn't on your live theme, so nobody is counted. Use the Add to theme button above, then save in the theme editor." }] };
      const left = daysToGo([test.showVisitors, test.holdVisitors], test.orders, ran, { visitors: MIN_VISITORS_PER_GROUP, orders: MIN_ORDERS_TOTAL });
      const missing = [
        ...(Math.min(test.showVisitors, test.holdVisitors) < MIN_VISITORS_PER_GROUP ? [`${MIN_VISITORS_PER_GROUP} visitors in each group (now ${test.showVisitors} and ${test.holdVisitors})`] : []),
        ...(test.orders < MIN_ORDERS_TOTAL ? [`${MIN_ORDERS_TOTAL} orders in total (now ${test.orders})`] : []),
      ];
      return {
        headline: left && left <= 60 ? `Wait about ${count(left, "day")}` : "Wait for more shoppers",
        steps: steps(
          { title: "Keep it running", text: `${missing.length ? `We need ${missing.join(" and ")}. ` : ""}${waitText(left)}` },
          { title: "Don't change the section meanwhile", text: "A change halfway mixes two versions and makes the result useless." },
          (left === null || left > 30) && { title: "Want an answer sooner?", text: `Test a section on a busier page${test.split !== 50 ? ", and show it to 50% of shoppers: even groups give the fastest answer" : ""}.`, actions: [{ kind: "link", label: "See your sections", href: "/app/ab-tests" }] },
        ),
      };
    }
    default:
      return null;
  }
}

/* ----------------------------------------------------------------- bundles */

export function bundlePlan(test: BundleTestInfo, result: BundleTestSummary, now = new Date()): NextPlan {
  const ran = daysRun(test.startedAt, now);
  const running = test.status !== "ended";
  const editor = `/app/bundles/${test.id}?tab=test`;
  const analytics: NextStep = {
    title: "Check it again in two weeks",
    text: "See in Analytics whether orders and revenue stay up now that every shopper gets this offer.",
    actions: [{ kind: "link", label: "Open bundle analytics", href: `/app/analytics/bundle/${test.id}` }],
  };
  const nextTest = (text: string): NextStep => ({ title: "Test the next idea", text, actions: [{ kind: "link", label: "Set up a new test", href: editor }] });
  const use = (id: string, label?: string): NextAction => {
    const name = result.arms.find((arm) => arm.id === id)?.name ?? "this version";
    return id === "main"
      ? { kind: "finish", keep: id, label: label ?? "Keep the main offer", confirm: "The test ends and every shopper gets the main offer, as it is now. The numbers stay here." }
      : { kind: "finish", keep: id, label: label ?? `Use ${name} for everyone`, confirm: `The test ends and ${name} replaces your main offer, in the bundle and at checkout. The numbers stay here.` };
  };
  const rivals = result.arms.filter((arm) => arm.verdict);

  if (test.winner) {
    const name = result.arms.find((arm) => arm.id === test.winner)?.name ?? "Main offer";
    return {
      headline: "Plan your next test",
      steps: [
        { title: test.winner === "main" ? "Main offer kept" : `${name} is your offer now`, text: "The test is over and every shopper gets it.", done: true },
        analytics,
        nextTest("Change one other thing: pack sizes, the discount, the order of the packs or the words."),
      ],
    };
  }
  if (!rivals.length)
    return {
      headline: "Add a second version",
      steps: [{ title: "Add a second version", text: "This test only hides the bundle from some shoppers. Make a second version of the offer to see which one earns more.", actions: [{ kind: "link", label: "Open the A/B test", href: editor }] }],
    };
  if (test.status === "paused" && result.tone === "wait")
    return {
      headline: "Activate the bundle",
      steps: [{ title: "Activate the bundle", text: "It isn't live, so nobody is counted. Activate it and the test goes on where it stopped.", actions: [{ kind: "link", label: "Open bundle", href: editor }] }],
    };

  if (result.tone === "win") {
    const best = rivals.filter((arm) => arm.verdict!.tone2 === "win").sort((a, b) => b.perVisitor - a.perVisitor)[0];
    const early = running ? weekStep(ran) : null;
    if (best)
      return {
        headline: early ? `Finish the first week, then use ${best.name} for everyone` : `Use ${best.name} for everyone`,
        steps: steps(
          early,
          {
            title: `Use ${best.name} for everyone`,
            text: `${running ? "Part of your shoppers still get the weaker offer." : "The test is over, but shoppers get the old main offer."} One click makes ${best.name} your main offer${best.changes.length ? ` (${best.changes.join(", ").toLowerCase()})` : ""}.`,
            actions: [use(best.id)],
          },
          analytics,
          nextTest(`Build on it: ${best.name} is the new offer to beat. Change one other thing and test again.`),
        ),
      };
    return {
      headline: early ? "Finish the first week, then keep the main offer" : running ? "Keep the main offer" : "Try a different idea",
      steps: steps(
        early,
        { title: "Keep the main offer", text: running ? "Your current offer earns more. End the test so everyone gets it." : "Your current offer earns more, and everyone gets it.", done: !running, actions: running ? [use("main")] : undefined },
        nextTest("Go in another direction than the version that lost. Did a bigger discount lose? Try other pack sizes or a free gift instead."),
      ),
    };
  }

  if (result.tone === "wait") {
    const compared = result.arms.filter((arm) => arm.id !== "holdout");
    if (!running)
      return { headline: "Start a new test", steps: [nextTest("The last test stopped before there was enough data, so it says nothing yet. Start again and let it run for at least a week.")] };
    // Each version is judged against the main offer: the slowest pair decides.
    const main = compared.find((arm) => arm.id === "main")!;
    const lefts = rivals.map((arm) => daysToGo([main.totals.views, arm.totals.views], main.totals.orders + arm.totals.orders, ran, { visitors: MIN_VIEWS, orders: MIN_ORDERS }));
    const left = lefts.includes(null) ? null : Math.max(...(lefts as number[]));
    return {
      headline: left && left <= 60 ? `Wait about ${count(left, "day")}` : "Wait for more shoppers",
      steps: steps(
        { title: "Keep it running", text: `Each version needs ${MIN_VIEWS} visitors (now ${compared.map((arm) => `${arm.name}: ${arm.totals.views}`).join(", ")}), and two compared versions ${MIN_ORDERS} orders together. ${waitText(left)}` },
        { title: "Don't change the offers meanwhile", text: "A change halfway mixes two offers and makes the result useless." },
        (left === null || left > 30) && { title: "Want an answer sooner?", text: `${rivals.length > 1 ? "Test two versions instead of more, split" : "Split"} your shoppers evenly, or test a bundle on a busier product.`, actions: [{ kind: "link", label: "Open the A/B test", href: editor }] },
      ),
    };
  }

  // No clear difference, or more orders but less revenue (and the other way round).
  const mixed = rivals.find((arm) => arm.verdict!.label === "Mixed result");
  const main = result.arms.find((arm) => arm.id === "main")!;
  if (mixed) {
    const [orders, revenue] = mixed.rate > main.rate ? [mixed, main] : [main, mixed];
    return {
      headline: "Choose: more orders or more revenue",
      steps: steps(
        {
          title: "Choose what matters more to you",
          text: `${orders.name} brings more orders, good for winning new customers. ${revenue.name} brings more revenue per visitor, usually the better choice. Mind your margin too: we don't know your costs.`,
          actions: [use(revenue.id, `Use ${revenue.name} (more revenue)`), use(orders.id, `Use ${orders.name} (more orders)`)],
        },
        analytics,
      ),
    };
  }
  if (running && ran < LONG_ENOUGH)
    return {
      headline: "Let it run a little longer",
      steps: [
        { title: "Leave it running", text: `Small differences need more shoppers to show. Give it up to ${LONG_ENOUGH} days in total (${count(Math.ceil(LONG_ENOUGH - ran), "day")} left), and don't change the offers meanwhile.` },
        { title: "Still no difference then?", text: "Keep the offer that costs you less (the smaller discount), and test a bigger change." },
      ],
    };
  return {
    headline: "Keep the cheaper offer, test a bigger change",
    steps: steps(
      {
        title: "Keep the offer that costs you less",
        text: "Shoppers buy about as much with each one, so pick the version with the smaller discount.",
        actions: [...(running ? [use("main")] : []), ...rivals.map((arm) => use(arm.id))],
      },
      nextTest("Go bolder: other pack sizes, a free gift or a clearly bigger step between packs."),
    ),
  };
}
