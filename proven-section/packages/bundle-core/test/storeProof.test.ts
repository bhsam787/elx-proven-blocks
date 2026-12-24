import test from "node:test";
import assert from "node:assert/strict";
import proof from "../../../app/data/proof.json";
import tests from "../../../app/data/tests.json";
import { libraryEntries, proofFor, SUMMARY } from "../../../app/sections/proof";
import {
  bundleNumbers, countStoreProof, listedWins, median, mergeProof, mergeSummary, NO_STORE_PROOF, revenueCompare, sectionNumbers, spreadKnown, STORE_LABEL,
  type GroupTotals, type StoreResultRow,
} from "../../../app/sections/storeProof";
import type { BundleTestInfo } from "../../../app/bundles/testResults";

const at = (day: string) => new Date(`${day}T00:00:00Z`);
const row = (over: Partial<StoreResultRow> = {}): StoreResultRow => ({
  shopId: "s1", kind: "section", type: "trust-badges", device: "all", pages: "product", startedAt: at("2027-03-01"), endedAt: at("2027-03-15"),
  confidence: 0.97, revenueLift: 0.05, revenueConfidence: 0.9, outcome: "winning", isTestStore: false, ...over,
});
const wins = (...rows: StoreResultRow[]) => countStoreProof(rows).wins;
/** Every order the same value, so the spread comes from who buys at all. */
const group = (visitors: number, orders: number, value = 50): GroupTotals => ({ visitors, orders, revenue: orders * value, revenueSq: orders * value * value });
const baseLifts = tests.flatMap((one) => (one.l === null ? [] : [one.l]));

test("outcome: the same verdict as the A/B test pages", () => {
  assert.equal(sectionNumbers(group(1000, 100), group(1000, 60)).outcome, "winning");
  assert.equal(sectionNumbers(group(1000, 60), group(1000, 100)).outcome, "losing");
  assert.equal(sectionNumbers(group(1000, 62), group(1000, 60)).outcome, "no_difference");
  assert.equal(sectionNumbers(group(50, 10), group(1000, 60)).outcome, "too_early");
  assert.equal(sectionNumbers(group(0, 0), group(0, 0)).outcome, "too_early");
});

test("revenue lift is revenue per visitor, with its own confidence", () => {
  // Twice the conversion at half the order value: +100% conversion, no revenue lift.
  const numbers = sectionNumbers(group(1000, 100, 25), group(1000, 50, 50));
  assert.equal(numbers.conversionLift, 1);
  assert.equal(numbers.revenueLift, 0);
  assert.ok(Math.abs(numbers.revenueConfidence! - 0.5) < 1e-6);
  // One big order raises the average but proves nothing.
  const lucky = revenueCompare({ visitors: 1000, orders: 51, revenue: 50 * 50 + 500, revenueSq: 50 * 2500 + 500 * 500 }, group(1000, 50));
  assert.ok(lucky.lift! > 0.19 && lucky.confidence! < 0.8);
});

test("no usable revenue: no lift, or no confidence", () => {
  assert.deepEqual(revenueCompare(group(1000, 50, 0), group(1000, 50)), { lift: null, confidence: null });
  assert.equal(revenueCompare({ ...group(1000, 60), revenueSq: null }, group(1000, 50)).confidence, null);
  assert.equal(spreadKnown([{ orders: 2, revenue: 100, revenueSq: 5000 }, { orders: 1, revenue: 0, revenueSq: 0 }]), true);
  // Counted by a server that didn't store the squares yet.
  assert.equal(spreadKnown([{ orders: 2, revenue: 100, revenueSq: 0 }]), false);
});

test("only sure section wins of a full week count", () => {
  assert.equal(wins(row()).length, 1);
  assert.equal(wins(row({ endedAt: at("2027-03-08") })).length, 1);
  assert.equal(wins(row({ endedAt: new Date(at("2027-03-08").getTime() - 1) })).length, 0);
  assert.equal(wins(row({ confidence: 0.949 })).length, 0);
  assert.equal(wins(row({ confidence: null })).length, 0);
  for (const outcome of ["losing", "no_difference", "too_early"]) assert.equal(wins(row({ outcome })).length, 0);
  assert.equal(wins(row({ isTestStore: true })).length, 0);
  assert.equal(wins(row({ type: "not-a-section" })).length, 0);
  assert.equal(wins(row({ kind: "bundle", type: "tiers" })).length, 0);
});

test("one store counts once per section type: its newest win", () => {
  const counted = wins(
    row({ revenueLift: 0.2, endedAt: at("2027-03-10") }),
    row({ revenueLift: 0.04, endedAt: at("2027-03-15") }),
    row({ type: "faq" }),
    row({ shopId: "s2" }),
  );
  assert.deepEqual(counted.map((win) => [win.shopId, win.type, win.lift]), [["s1", "trust-badges", 0.04], ["s1", "faq", 0.05], ["s2", "trust-badges", 0.05]]);
});

test("a win outside the lift policy counts without a lift", () => {
  for (const over of [{ revenueLift: null }, { revenueConfidence: null }, { revenueConfidence: 0.79 }, { revenueLift: 0.61 }, { revenueLift: -0.61 }]) assert.equal(wins(row(over))[0].lift, null);
  assert.equal(wins(row({ revenueLift: 0.6, revenueConfidence: 0.8 }))[0].lift, 0.6);
  // Surely less revenue: it stays in the series, like the negative lifts of our own tests.
  assert.equal(wins(row({ revenueLift: -0.03, revenueConfidence: 0.1 }))[0].lift, -0.03);
});

test("no store wins: every number is exactly the static one", () => {
  assert.equal(mergeSummary(SUMMARY, baseLifts, NO_STORE_PROOF), SUMMARY);
  const lost = countStoreProof([row({ outcome: "losing", confidence: 0.01 })]);
  assert.equal(mergeSummary(SUMMARY, baseLifts, lost), SUMMARY);
  for (const id of Object.keys(proof.sections)) assert.equal(mergeProof(proofFor(id), [], id), proofFor(id));
  assert.deepEqual(libraryEntries((id) => mergeProof(proofFor(id), lost.wins, id)), libraryEntries());
});

test("the median is computed again from every lift, the static way", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), null);
  // The same formula on the static data gives the published numbers (they are rounded to 4 digits, and so is each lift here).
  const again = (lifts: number[]) => median(lifts.filter((lift) => lift > 0));
  assert.ok(Math.abs(again(baseLifts)! - SUMMARY.medianLift) <= 0.00011);
  for (const [id, section] of Object.entries(proof.sections)) if (section.medianLift !== null) assert.ok(Math.abs(again(section.liftSeries)! - section.medianLift) <= 0.00011, id);
});

test("a section's proof with store wins", () => {
  const base = proofFor("press-logos"); // 3 wins, 1 lift: +0.99%
  const merged = mergeProof(base, wins(row({ type: "press-logos", device: "mobile", revenueLift: 0.0301 }), row({ type: "press-logos", shopId: "s2", revenueLift: null, pages: "product,cart" }), row({ shopId: "s3" })), "press-logos");
  assert.equal(merged.wins, base.wins + 2);
  assert.equal(merged.brands, base.brands + 2);
  assert.equal(merged.winDates.length, base.winDates.length + 2);
  assert.equal(merged.winDates[0], "2027-03-15");
  assert.equal(merged.fullWins, base.fullWins + 1);
  assert.equal(merged.measured, 2);
  assert.deepEqual(merged.liftSeries, [0.0099, 0.0301]);
  assert.equal(merged.medianLift, 0.02);
  assert.equal(merged.bestLift, 0.0301);
  assert.equal(merged.latest, "2027-03-15");
  assert.equal(merged.pages["Product page"], (base.pages["Product page"] ?? 0) + 1);
  assert.equal(merged.storeWins, 2);
  assert.equal(proofFor("press-logos").wins, 3);
  // A popular section has no static proof.
  const faq = mergeProof(proofFor("faq"), wins(row({ type: "faq", revenueLift: null })), "faq");
  assert.deepEqual([faq.wins, faq.medianLift, faq.bestLift], [1, null, null]);
});

test("app totals: one win makes 847, a store with two sections is one brand", () => {
  assert.equal(mergeSummary(SUMMARY, baseLifts, countStoreProof([row()])).winningTests, 847);
  const summary = mergeSummary(SUMMARY, baseLifts, countStoreProof([row(), row({ type: "faq" }), row({ shopId: "s2", outcome: "losing", confidence: 0.02 })]));
  assert.equal(summary.winningTests, 848);
  assert.equal(summary.brands, 40);
  assert.equal(summary.testsRun, SUMMARY.testsRun + 3);
  assert.equal(summary.measured, SUMMARY.measured + 2);
  assert.equal(summary.latestYear, 2027);
  assert.equal(summary.medianLift, Math.round(median([...baseLifts.filter((lift) => lift > 0), 0.05, 0.05])! * 1e4) / 1e4);
});

test("the explorer lists as many tests as each page counts", () => {
  const counted = wins(row(), row({ shopId: "s2", device: "mobile_tablet", pages: "" }));
  const listed = [...tests, ...listedWins(counted)];
  assert.equal(listed.filter((one) => one.s.includes("trust-badges")).length, mergeProof(proofFor("trust-badges"), counted, "trust-badges").wins);
  assert.equal(listed.length, 848);
  assert.deepEqual(listedWins(counted).map(({ i, d, p, y, w }) => [i, d, p, y, w]), [[STORE_LABEL, "All devices", "Product page", 2027, true], [STORE_LABEL, "Mobile, Tablet", "Any page", 2027, false]]);
});

test("bundle tests: the best other version against the main offer, in major units", () => {
  const stat = (variant: string, views: number, orders: number, revenue: number) => ({ day: "2027-03-02", variant, views, selects: 0, adds: 0, orders, revenue });
  const info = (...daily: ReturnType<typeof stat>[]): BundleTestInfo => ({
    id: "b", code: "BND", name: "T", status: "running", startedAt: "2027-03-01", days: ["2027-03-02"], daily,
    arms: ["main", "v1", "v2"].map((id) => ({ id, name: id, letter: "A", share: 33, changes: [] })),
  });
  const won = bundleNumbers(info(stat("main", 1000, 50, 100000), stat("v1", 1000, 100, 200000), stat("v2", 1000, 50, 100000)));
  assert.deepEqual([won.outcome, won.show.orders, won.show.revenue, won.hold.revenue, won.split], ["winning", 100, 2000, 1000, 33]);
  assert.equal(bundleNumbers(info(stat("main", 1000, 100, 200000), stat("v1", 1000, 50, 100000), stat("v2", 1000, 40, 80000))).outcome, "losing");
  assert.equal(bundleNumbers(info(stat("main", 10, 1, 100))).outcome, "too_early");
});
