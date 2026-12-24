/**
 * How a bundle is doing, in one sentence, and what to do about it (its Analytics
 * page). Pure, unit-tested in packages/bundle-core/test/bundleHealth.test.ts.
 * It only describes the numbers: what causes them is a question for an A/B test.
 */
import type { StatTotals } from "../bundles/stats";
import type { NextPlan, NextStep } from "./nextSteps";

/** Below this, one shopper more or less changes every percentage. */
export const ENOUGH_SHOPPERS = 100;
/** Two periods are only compared when both have this many orders. */
export const ENOUGH_ORDERS = 20;

export interface BundleFacts {
  id: string;
  status: string;
  totals: StatTotals;
  previous: StatTotals;
  days: number;
  /** The block is on the live theme's product page; null = unknown. */
  placed: boolean | null;
  blockUrl: string;
  /** A test is running, or it has a result nobody acted on yet. */
  testing: boolean;
}
export type HealthTone = "win" | "lose" | "wait" | "even" | "off";
export interface BundleHealth {
  tone: HealthTone;
  label: string;
  text: string;
  plan: NextPlan;
}

const n = (value: number) => value.toLocaleString("en-US");
const people = (value: number) => `${n(value)} ${value === 1 ? "shopper" : "shoppers"}`;
const perShopper = (totals: StatTotals) => (totals.views ? totals.revenue / totals.views : 0);

export function bundleHealth(facts: BundleFacts, money: (minor: number) => string): BundleHealth {
  const { id, status, totals: t, previous, days } = facts;
  const open = (label: string, tab?: string) => ({ kind: "link" as const, label, href: `/app/bundles/${id}${tab ? `?tab=${tab}` : ""}` });
  const say = (tone: HealthTone, label: string, text: string, ...steps: NextStep[]): BundleHealth => ({ tone, label, text, plan: { headline: steps[0].title, steps } });
  const test: NextStep = facts.testing
    ? { title: "Check your A/B test", text: "This bundle has a test. It tells you which offer earns more, and what to do with the result.", actions: [{ kind: "link", label: "Open A/B test", href: `/app/ab-tests/bundle/${id}` }] }
    : { title: "Test a second offer", text: "Show another discount or pack size to half of your shoppers. Then you know which one earns more, instead of guessing.", actions: [open("Set up a test", "test")] };
  const wait: NextStep = { title: "Leave the offer as it is for now", text: `From ${ENOUGH_SHOPPERS} shoppers on, these numbers start to mean something. Changes in between make them hard to read.` };

  if (status === "paused")
    return say("off", "Paused", "Shoppers don't see this bundle right now.", { title: "Activate it again", text: "Open the bundle and press Activate. Its numbers go on where they stopped.", actions: [open("Open bundle")] });
  if (status === "scheduled") return say("wait", "Scheduled", "It starts by itself on the date you picked.", { title: "Check the start date", text: "You can change it on the Rules tab.", actions: [open("Open Rules", "rules")] });
  if (status !== "active") return say("off", "Draft", "Shoppers can't see this bundle yet.", { title: "Publish it", text: "Pick your products, check the offer, then press Publish.", actions: [open("Open bundle")] });

  if (facts.placed === false)
    return say("lose", "Not on your store", "It's active, but the “ELX Bundle” block isn't on your product page, so shoppers can't see it.", {
      title: "Add the block to your product page",
      text: "Drag it above the Add to cart button and press Save. You only do this once for all your bundles.",
      actions: [{ kind: "link", label: "Add to product page", href: facts.blockUrl, external: true }],
    });
  // An order can come in days after the view, so any number counts as seen.
  if (t.views + t.adds + t.orders === 0)
    return say(
      "wait",
      "No shoppers yet",
      `Nobody saw this bundle in the last ${days} days.`,
      { title: "Check which products it's on", text: "It only shows on the products you picked. Choose ones that get visitors.", actions: [open("Open Rules", "rules")] },
      { title: "Look at one of those product pages", text: "If another active bundle uses the same product, only one of them shows there.", actions: [{ kind: "link", label: "My bundles", href: "/app/bundles" }] },
    );
  if (t.views < ENOUGH_SHOPPERS)
    return say(
      "wait",
      "Too early",
      t.orders ? `${n(t.orders)} ${t.orders === 1 ? "order" : "orders"} so far, from only ${people(t.views)} who saw it.` : `Only ${people(t.views)} saw it so far. That's too few to judge the offer.`,
      wait,
      { title: "Want numbers sooner?", text: "Put it on a product that gets more visitors.", actions: [open("Open Rules", "rules")] },
    );
  if (!t.adds && !t.orders)
    return say(
      "lose",
      "Nobody adds it",
      `${people(t.views)} saw it, but nobody added it to the cart.`,
      { title: "Make the saving easier to see", text: "A clearer discount or a smaller first pack often helps. Show the price per item.", actions: [open("Edit offer")] },
      { title: "Check where it is on the page", text: "It should be right above the Add to cart button, not at the end of the page." },
      test,
    );
  if (!t.orders)
    return say(
      "lose",
      "Added, but not ordered",
      `${people(t.adds)} added it to the cart, but nobody ordered yet.`,
      { title: "Check what shoppers pay", text: "The Rules tab shows the price at checkout. It should be the price they saw on the bundle.", actions: [open("Open Rules", "rules")] },
      { title: "Look at your shipping costs", text: "A surprise at checkout is a common reason to stop. Free shipping on the bigger pack can help.", actions: [open("Edit offer")] },
    );

  const products: NextStep = { title: "Show it on more products", text: "Add products that shoppers also buy more than once, or that go well together.", actions: [open("Open Rules", "rules")] };
  const sold = `${n(t.orders)} ${t.orders === 1 ? "order" : "orders"} and ${money(t.revenue)} in the last ${days} days.`;
  const change = perShopper(previous) ? perShopper(t) / perShopper(previous) - 1 : 0;
  const comparable = t.orders >= ENOUGH_ORDERS && previous.orders >= ENOUGH_ORDERS && previous.views >= ENOUGH_SHOPPERS;
  const pct = `${Math.round(Math.abs(change) * 100)}%`;
  if (comparable && change <= -0.1)
    return say(
      "lose",
      "Earning less",
      `It earns ${pct} less per shopper than in the ${days} days before.`,
      { title: "Look for what changed", text: "Is everything in stock? Did a price, a discount or another sale change? Fix that first." },
      test,
    );
  if (comparable && change >= 0.1) return say("win", "Growing", `It earns ${pct} more per shopper than in the ${days} days before.`, test, products);
  return say("win", "Selling", sold, test, products);
}
