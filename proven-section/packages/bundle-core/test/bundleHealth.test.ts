import test from "node:test";
import assert from "node:assert/strict";
import { bundleHealth, type BundleFacts } from "../../../app/utils/bundleHealth";

const totals = (views: number, adds = 0, orders = 0, revenue = 0) => ({ views, selects: 0, adds, orders, revenue });
const health = (over: Partial<BundleFacts>) =>
  bundleHealth({ id: "b", status: "active", totals: totals(1000, 100, 50, 100000), previous: totals(0), days: 30, placed: true, blockUrl: "x", testing: false, ...over }, (minor) => `$${minor / 100}`);

test("a bundle shoppers can't see says so first", () => {
  assert.equal(health({ status: "paused" }).label, "Paused");
  assert.equal(health({ status: "draft" }).label, "Draft");
  assert.equal(health({ placed: false }).label, "Not on your store");
  assert.equal(health({ placed: null, totals: totals(0) }).label, "No shoppers yet");
});

test("few shoppers is never a verdict", () => {
  assert.equal(health({ totals: totals(99) }).label, "Too early");
  assert.equal(health({ totals: totals(1, 10) }).tone, "wait");
  assert.equal(health({ totals: totals(0, 0, 1, 100) }).tone, "wait");
});

test("where shoppers stop decides the advice", () => {
  assert.equal(health({ totals: totals(500) }).label, "Nobody adds it");
  assert.equal(health({ totals: totals(500, 20) }).label, "Added, but not ordered");
});

test("periods are only compared with enough orders in both", () => {
  assert.equal(health({}).label, "Selling");
  assert.equal(health({ previous: totals(1000, 100, 5, 1000) }).label, "Selling");
  assert.equal(health({ previous: totals(1000, 100, 40, 80000) }).label, "Growing");
  assert.equal(health({ previous: totals(1000, 100, 60, 130000) }).label, "Earning less");
  assert.equal(health({ previous: totals(1000, 100, 50, 98000) }).label, "Selling");
});

test("a running test is opened, not set up again", () => {
  const href = (testing: boolean) => health({ testing }).plan.steps[0].actions![0] as { href: string };
  assert.equal(href(true).href, "/app/ab-tests/bundle/b");
  assert.equal(href(false).href, "/app/bundles/b?tab=test");
});
