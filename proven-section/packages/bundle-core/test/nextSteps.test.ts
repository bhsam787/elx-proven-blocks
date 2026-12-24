import test from "node:test";
import assert from "node:assert/strict";
import { bundlePlan, daysToGo, sectionPlan, type NextPlan, type SectionTestFacts } from "../../../app/utils/nextSteps";
import { summarize, type BundleTestInfo } from "../../../app/bundles/testResults";
import { cleanDevices, deviceNames, devicesAtEnd, devicesAtStart, onText } from "../../../app/utils/sectionDevices";
import { cleanBundle } from "../src/compile";
import { defaultBundle } from "../src/defaults";

const now = new Date("2026-12-24T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 864e5).toISOString();
const keeps = (plan: NextPlan | null) => (plan?.steps ?? []).flatMap((step) => step.actions ?? []).flatMap((a) => (a.kind === "finish" ? [a.keep] : []));
const section = (over: Partial<SectionTestFacts>): SectionTestFacts => ({
  id: "w", name: "Trust Badges", status: "winning", startedAt: ago(14), showVisitors: 500, holdVisitors: 500, orders: 80, split: 50, device: "all", on: "mtd", onTheme: true, themeUrl: "https://x/editor", ...over,
});
const bundle = (main: number[], b: number[], days = 14, over: Partial<BundleTestInfo> = {}) => {
  const row = (variant: string, [views, orders, revenue]: number[]) => ({ day: "2026-12-20", variant, views, selects: 0, adds: 0, orders, revenue });
  const info: BundleTestInfo = {
    id: "b", code: "BND", name: "T", status: "running", startedAt: ago(days), days: ["2026-12-20"], daily: [row("main", main), row("v1", b)],
    arms: [
      { id: "main", name: "Main offer", letter: "A", share: 50, changes: [] },
      { id: "v1", name: "Variant B", letter: "B", share: 50, changes: ["Deal"] },
    ],
    ...over,
  };
  return bundlePlan(info, summarize(info), now);
};

test("section: a winner goes to everyone, but only after a full week", () => {
  assert.equal(sectionPlan(section({}), now)!.headline, "Implement for everyone");
  assert.match(sectionPlan(section({ startedAt: ago(3) }), now)!.steps[0].text, /4 more days/);
  assert.equal(sectionPlan(section({ onTheme: false }), now)!.headline, "Put it back on your theme");
});

test("section: a loser is switched off in one click, on the theme or not", () => {
  assert.deepEqual(keeps(sectionPlan(section({ status: "losing" }), now)), ["hide"]);
  assert.deepEqual(keeps(sectionPlan(section({ status: "losing", onTheme: false }), now)), ["hide"]);
});

test("section: a phones-only result only changes phones", () => {
  const win = sectionPlan(section({ device: "mobile", on: "m" }), now)!;
  assert.equal(win.headline, "Implement on phones");
  assert.ok(win.steps.some((step) => step.title === "Then test it on tablets and desktop"));
  assert.match(JSON.stringify(win), /It stays off on tablets and desktop/);
  const lose = sectionPlan(section({ status: "losing", device: "mobile", on: "md" }), now)!;
  assert.equal(lose.headline, "Turn it off on phones, or change it");
  assert.match(JSON.stringify(lose), /It stays on for desktop; it stays off on tablets/);
  assert.ok(!sectionPlan(section({}), now)!.steps.some((step) => step.title.startsWith("Then test it on")));
});

test("section devices: tests start and end on their own devices only", () => {
  assert.deepEqual([devicesAtStart("mtd", "mobile"), devicesAtStart("d", "mobile"), devicesAtStart("", "tablet"), devicesAtStart("m", "all")], ["m", "md", "t", "mtd"]);
  assert.deepEqual([devicesAtEnd("m", "mobile", "show"), devicesAtEnd("mtd", "mobile", "show"), devicesAtEnd("md", "mobile", "hide"), devicesAtEnd("mtd", "all", "hide")], ["m", "mtd", "d", ""]);
  assert.deepEqual([cleanDevices("dxmm"), cleanDevices(""), cleanDevices(null), deviceNames("td"), onText("")], ["md", "", "mtd", "tablets and desktop", "Off on all devices"]);
});

test("section: no difference waits, then decides; too early says how long; off says nothing", () => {
  assert.deepEqual(keeps(sectionPlan(section({ status: "no_difference" }), now)), []);
  assert.deepEqual(keeps(sectionPlan(section({ status: "no_difference", startedAt: ago(30) }), now)), ["show", "hide"]);
  assert.equal(sectionPlan(section({ status: "too_early", showVisitors: 50, holdVisitors: 50, orders: 10, startedAt: ago(5) }), now)!.headline, "Wait about 5 days");
  assert.equal(sectionPlan(section({ status: "off" }), now), null);
});

test("time left follows the slowest number", () => {
  assert.equal(daysToGo([50, 100], 10, 10, { visitors: 100, orders: 10 }), 10);
  assert.equal(daysToGo([200, 200], 5, 10, { visitors: 100, orders: 20 }), 30);
  assert.equal(daysToGo([200, 0], 5, 10, { visitors: 100, orders: 20 }), null);
});

test("bundle: every result has one clear thing to do", () => {
  assert.deepEqual(keeps(bundle([1000, 50, 100000], [1000, 100, 200000])), ["v1"]);
  assert.deepEqual(keeps(bundle([1000, 50, 100000], [1000, 100, 200000], 14, { status: "ended" })), ["v1"]);
  assert.deepEqual(keeps(bundle([1000, 100, 200000], [1000, 50, 100000])), ["main"]);
  assert.deepEqual(keeps(bundle([1000, 100, 200000], [1000, 50, 100000], 14, { status: "ended" })), []);
  // More orders but less revenue: the merchant chooses, revenue first.
  assert.deepEqual(keeps(bundle([1000, 100, 100000], [1000, 50, 200000])), ["v1", "main"]);
  assert.deepEqual(keeps(bundle([1000, 50, 100000], [1000, 51, 101000])), []);
  assert.deepEqual(keeps(bundle([1000, 50, 100000], [1000, 51, 101000], 30)), ["main", "v1"]);
  assert.equal(bundle([150, 10, 1000], [150, 10, 1000], 7).headline, "Wait about 7 days");
  assert.equal(bundle([10, 0, 0], [10, 0, 0], 7, { status: "paused" }).headline, "Activate the bundle");
  assert.deepEqual(keeps(bundle([1000, 50, 100000], [1000, 100, 200000], 14, { status: "ended", winner: "v1" })), []);
});

test("the kept version survives cleaning, only on an ended test and only when it exists", () => {
  const winner = (status: string, id: string) =>
    cleanBundle({ ...defaultBundle("tiers"), test: { status, holdout: 0, winner: id, variants: [{ id: "v1", name: "B", share: 50, patch: {} }] } }).test?.winner;
  assert.deepEqual([winner("ended", "v1"), winner("ended", "main"), winner("running", "v1"), winner("ended", "zz")], ["v1", "main", undefined, undefined]);
});
