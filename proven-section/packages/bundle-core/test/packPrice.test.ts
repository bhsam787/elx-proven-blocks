/** Run: npx tsx --test packages/bundle-core/test/*.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { packPrice, type Variant } from "../../bundle-renderer/src/model";
import { evaluate } from "../src/evaluate";
import type { Tier } from "../src/types";

const M = { format: "${{amount}}", rate: 1 };
const units = (...prices: number[]): Variant[] => prices.map((price, i) => ({ id: `v${i}`, title: "", price, compare: null, available: true, options: [] }));
const TIERS: Tier[] = [
  { id: "a", qty: 3, title: "", deal: { type: "price", value: 5000 } },
  { id: "b", qty: 6, title: "", deal: { type: "price", value: 9000 } },
];

test("a fixed box price covers full boxes, the rest is paid normally", () => {
  assert.equal(packPrice(units(2000, 2000), TIERS, M).total, 4000);
  assert.equal(packPrice(units(2000, 2000, 2000), TIERS, M).total, 5000);
  assert.equal(packPrice(units(1000, 2000, 2000, 2000), TIERS, M).total, 6000);
  assert.equal(packPrice(units(...Array(9).fill(2000)), TIERS, M).total, 14000);
});

test("the box total in the widget is what the discount leaves to pay", () => {
  const prices = [2399, 1850, 999, 4200, 1999, 1200, 3100, 2750];
  for (let n = 1; n <= prices.length; n++) {
    const list = units(...prices.slice(0, n));
    const lines = list.map((v, i) => ({ id: `L${i}`, productId: String(i + 1), variantId: v.id, quantity: 1, unitPrice: v.price, attrs: { _elx_b: "BND-X", _elx_g: "g" } }));
    const q = TIERS.map((t) => ({ n: t.qty, d: { t: "x" as const, v: t.deal.value } }));
    const off = evaluate({ v: 1, b: [{ c: "BND-X", k: "box", w: true, p: lines.map((l) => l.productId), q, m: "Box" }] }, lines);
    const saved = off.reduce((sum, d) => sum + ("amount" in d.value ? d.value.amount : 0), 0);
    const plain = prices.slice(0, n).reduce((a, b) => a + b, 0);
    assert.equal(packPrice(list, TIERS, M).total, plain - saved, `${n} items`);
  }
});
