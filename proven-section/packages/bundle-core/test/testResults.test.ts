import test from "node:test";
import assert from "node:assert/strict";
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
