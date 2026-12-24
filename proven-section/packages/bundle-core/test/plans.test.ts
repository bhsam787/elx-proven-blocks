import test from "node:test";
import assert from "node:assert/strict";
import { decide, slotsView, type Slot } from "../../../app/utils/freeSlots";
import { planFromHandle, planOfItems, planWith } from "../../../app/plans";

const now = new Date("2026-12-24T12:00:00Z");
const hours = (n: number) => new Date(now.getTime() + n * 36e5);
const slot = (n: number, graceUntil = hours(-1)): Slot => ({ slot: n, widgetId: `w${n}`, widgetName: `S${n}`, graceUntil });
const full = [slot(1), slot(2), slot(3)];

test("the first three sections just go live", () => {
  const d = decide([slot(1)], null, "new", null, now);
  assert.deepEqual(d, { ok: true, slot: 2, graceUntil: hours(24), swap: false });
});
test("a section that is live already changes nothing", () => {
  assert.equal(decide(full, null, "w2", 1, now).ok, false);
});
test("a fourth section needs a slot to give up", () => {
  const d = decide(full, null, "new", null, now);
  assert.equal(!d.ok && d.reason, "choose");
});
test("one swap per 30 days", () => {
  const first = decide(full, null, "new", 2, now);
  assert.equal(first.ok && first.swap, true);
  const second = decide(full, hours(-24 * 29), "new", 2, now);
  assert.equal(!second.ok && second.reason, "wait");
  assert.equal(decide(full, hours(-24 * 30), "new", 2, now).ok, true);
});
test("within 24 hours a change is free but doesn't extend the 24 hours", () => {
  const d = decide([slot(1, hours(3)), slot(2), slot(3)], hours(-24), "new", 1, now);
  assert.deepEqual(d, { ok: true, slot: 1, graceUntil: hours(3), swap: false });
});
test("a deleted section keeps its slot", () => {
  const view = slotsView(full, new Map([["w1", "One"], ["w3", "Three"]]), null, now);
  assert.equal(view.used, 3);
  assert.deepEqual(view.slots[1], { slot: 2, widgetId: null, name: "S2", state: "gone", graceUntil: null });
});
test("plan handles", () => {
  assert.equal(planFromHandle("growth"), "growth");
  assert.equal(planFromHandle("pro-yearly"), "pro");
  assert.equal(planFromHandle("Free"), "free");
  assert.equal(planFromHandle("proven"), null);
  assert.equal(planFromHandle(null), null);
  assert.equal(planWith((l) => l.liveBundles > 0), "growth");
  assert.equal(planWith((l) => l.bundleTests), "pro");
});

test("the plan comes from the handle, else from the price", () => {
  assert.equal(planOfItems([{ handle: "pro-yearly", amount: 0 }]), "pro");
  assert.equal(planOfItems([{ handle: "Growth", amount: 19 }]), "growth");
  assert.equal(planOfItems([{ handle: "plan-a", amount: 490 }]), "pro");
  assert.equal(planOfItems([{ handle: "plan-b", amount: 190 }]), "growth");
  assert.equal(planOfItems([{ handle: "plan-c", amount: 0 }]), null);
  assert.equal(planOfItems([]), null);
});
