import test from "node:test";
import assert from "node:assert/strict";
import { sureLabel, sureOf, testVerdict } from "../../../app/services/analytics-stats";
import { asTestResult, summarize, testDays, type BundleTestInfo } from "../../../app/bundles/testResults";

const row = (day: string, variant: string, views: number, orders: number, revenue: number) => ({ day, variant, views, selects: 0, adds: 0, orders, revenue });
const info = (daily: ReturnType<typeof row>[]): BundleTestInfo => ({
  id: "b", code: "BND-TEST", name: "T", status: "running", startedAt: "2026-12-20", days: ["2026-12-20", "2026-12-21"],
  arms: [
    { id: "main", name: "Main offer", letter: "A", share: 50, changes: [] },
    { id: "v1", name: "Variant B", letter: "B", share: 50, changes: ["Deal"] },
  ],
  daily,
});

test("a clear winner, a losing variant, and too early", () => {
  assert.equal(summarize(info([row("2026-12-20", "main", 1000, 50, 100000), row("2026-12-21", "v1", 1000, 100, 200000)])).label, "Variant B is winning");
  assert.equal(summarize(info([row("2026-12-20", "main", 1000, 100, 200000), row("2026-12-21", "v1", 1000, 50, 100000)])).label, "Main offer is winning");
  assert.equal(summarize(info([row("2026-12-20", "main", 10, 1, 100)])).tone, "wait");
});

test("fewer orders but more revenue is never called a win", () => {
  const result = summarize(info([row("2026-12-20", "main", 1000, 100, 100000), row("2026-12-20", "v1", 1000, 50, 200000)]));
  assert.equal(result.tone, "even");
  assert.match(result.text, /fewer orders but more revenue/);
});

test("chart data per day, and an ended test stops at its last variant day", () => {
  const chart = asTestResult(info([row("2026-12-20", "main", 10, 1, 100), row("2026-12-21", "v1", 20, 4, 100)]), "v1");
  assert.deepEqual(chart.daily.map((d) => [d.showV, d.holdV]), [[0, 10], [20, 0]]);
  const daily = [row("2026-12-21", "v1", 1, 0, 0), row("2026-12-23", "main", 1, 0, 0)];
  assert.deepEqual(testDays("2026-12-20", daily, true), ["2026-12-20", "2026-12-21"]);
  assert.equal(testDays("2026-12-20", daily, false, new Date("2026-12-24T10:00:00Z")).length, 5);
});

test("section tests: won or lost only from 95% sure", () => {
  const run = (showOrders: number, holdOrders: number) => testVerdict({ on: true, showVisitors: 1000, showOrders, holdVisitors: 1000, holdOrders });
  // About 92% sure: used to count as a winner at 90%.
  const almost = run(64, 50);
  assert.ok(almost.confidence! > 0.9 && almost.confidence! < 0.95);
  assert.equal(almost.status, "no_difference");
  assert.equal(run(50, 64).status, "no_difference");
  assert.equal(run(72, 50).status, "winning");
  const lost = run(50, 72);
  assert.equal(lost.status, "losing");
  assert.match(sureLabel(sureOf(lost.confidence)), /^9[5-9]%$/);
  assert.equal(sureLabel(0.9499), "94%");
  assert.equal(sureLabel(0.95), "95%");
  assert.equal(sureLabel(0.9999), "over 99%");
});

test("the four example tests still show one of each result", () => {
  const status = (showVisitors: number, showOrders: number, holdVisitors: number, holdOrders: number) => testVerdict({ on: true, showVisitors, showOrders, holdVisitors, holdOrders }).status;
  assert.deepEqual([status(2140, 66, 2085, 44), status(61, 2, 58, 1), status(1820, 41, 1795, 40), status(2310, 37, 990, 26)], ["winning", "too_early", "no_difference", "losing"]);
});
