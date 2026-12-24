/**
 * Run: npx tsx --test extensions/elx-bundle-discount/test/run.test.ts
 * The same fixtures work with the CLI (instruction counts):
 *   shopify app function run --path extensions/elx-bundle-discount \
 *     --input extensions/elx-bundle-discount/test/fixtures/realistic.json \
 *     --export cart-lines-discounts-generate-run --json
 * Measured 2026-12-19: mixed ~2.3M, realistic (12 lines, 8 bundles) ~6.0M of 11M.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cartLinesDiscountsGenerateRun } from "../src/cart_lines_discounts_generate_run.js";
import { cartDeliveryOptionsDiscountsGenerateRun } from "../src/cart_delivery_options_discounts_generate_run.js";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

test("product discounts: tiers 15%, gift 100%, set exact price", () => {
  const out = cartLinesDiscountsGenerateRun(fixture("mixed"));
  assert.equal(out.operations.length, 1);
  const op = out.operations[0].productDiscountsAdd;
  assert.equal(op.selectionStrategy, "ALL");
  const byLine: Record<string, unknown> = {};
  for (const c of op.candidates) for (const t of c.targets) byLine[t.cartLine.id] = c.value;
  assert.deepEqual(byLine["gid://shopify/CartLine/1"], { percentage: { value: 15 } });
  assert.deepEqual(byLine["gid://shopify/CartLine/2"], { percentage: { value: 100 } });
  // Set: 2 × (30 + 20) for 2 × 40.00 = 20.00 off.
  assert.deepEqual(byLine["gid://shopify/CartLine/3"], { fixedAmount: { amount: "20.00", appliesToEachItem: false } });
});

test("no PRODUCT class, no config, or currency rate", () => {
  const input = fixture("mixed");
  assert.deepEqual(cartLinesDiscountsGenerateRun({ ...input, discount: { ...input.discount, discountClasses: ["SHIPPING"] } }), { operations: [] });
  assert.deepEqual(cartLinesDiscountsGenerateRun({ ...input, discount: { ...input.discount, metafield: null } }), { operations: [] });
  const eur = cartLinesDiscountsGenerateRun({ ...input, presentmentCurrencyRate: "2.0" });
  const set = eur.operations[0].productDiscountsAdd.candidates.find((c: { message: string }) => c.message === "Complete the set");
  // Lines are already presentment prices; the 40.00 set price becomes 80.00: 100 − 160 < 0 → no set discount.
  assert.equal(set, undefined);
});

test("free shipping only when a tier with it is reached", () => {
  const input = fixture("mixed");
  const out = cartDeliveryOptionsDiscountsGenerateRun(input);
  const op = out.operations[0].deliveryDiscountsAdd;
  assert.deepEqual(op.candidates[0].value, { percentage: { value: 100 } });
  assert.deepEqual(op.candidates[0].targets, [{ deliveryGroup: { id: "gid://shopify/CartDeliveryGroup/1" } }]);
  const fewer = structuredClone(input);
  fewer.cart.lines[0].quantity = 2;
  assert.deepEqual(cartDeliveryOptionsDiscountsGenerateRun(fewer), { operations: [] });
});

test("realistic cart: every line discounted at most once", () => {
  const out = cartLinesDiscountsGenerateRun(fixture("realistic"));
  const seen = new Set<string>();
  for (const c of out.operations[0].productDiscountsAdd.candidates) {
    for (const t of c.targets) {
      assert.ok(!seen.has(t.cartLine.id), `line ${t.cartLine.id} targeted twice`);
      seen.add(t.cartLine.id);
    }
  }
  assert.ok(seen.size > 3);
});

test("a fixed amount reaches checkout to the cent", () => {
  const input = fixture("mixed");
  input.cart.lines = input.cart.lines.slice(2);
  input.cart.lines[0].cost.amountPerQuantity.amount = "33.33";
  const out = cartLinesDiscountsGenerateRun(input);
  // 2 × (33.33 + 20.00) for 2 × 40.00.
  assert.deepEqual(out.operations[0].productDiscountsAdd.candidates[0].value, { fixedAmount: { amount: "26.66", appliesToEachItem: false } });
});

/* Section offers (free gift progress, second-item offer): FnConfig.o. */
type Candidate = { message: string; targets: { cartLine: { id: string; quantity: number } }[]; value: unknown };
const candidatesOf = (input: unknown): Candidate[] =>
  cartLinesDiscountsGenerateRun(input).operations[0]?.productDiscountsAdd.candidates ?? [];
const line = (n: number) => `gid://shopify/CartLine/${n}`;
const byLine = (cs: Candidate[]) => {
  const out: Record<string, { quantity: number; value: unknown; message: string }> = {};
  for (const c of cs) for (const t of c.targets) {
    assert.ok(!out[t.cartLine.id], `line ${t.cartLine.id} targeted twice`);
    out[t.cartLine.id] = { quantity: t.cartLine.quantity, value: c.value, message: c.message };
  }
  return out;
};

test("offers: free gift once the rest reaches the goal, 20% off every second unit", () => {
  const got = byLine(candidatesOf(fixture("offers")));
  // Others: 3 × 25 + 2 × 10 + 40 = 135.00 ≥ 100.00 → one gift unit 100% off.
  assert.deepEqual(got[line(2)], { quantity: 1, value: { percentage: { value: 100 } }, message: "Free gift" });
  assert.deepEqual(got[line(1)], { quantity: 1, value: { percentage: { value: 20 } }, message: "20% off your second item" });
  assert.deepEqual(got[line(3)], { quantity: 1, value: { percentage: { value: 20 } }, message: "20% off your second item" });
  assert.equal(got[line(4)], undefined);
});

test("offers: gift goal follows the presentment rate and leaves gift lines out", () => {
  const input = fixture("offers");
  input.discount.metafield.jsonValue.o[0].t = 13600;
  assert.equal(byLine(candidatesOf(input))[line(2)], undefined);
  const eur = fixture("offers");
  eur.presentmentCurrencyRate = "2.0"; // goal 200.00 in the cart's currency
  assert.equal(byLine(candidatesOf(eur))[line(2)], undefined);
  eur.discount.metafield.jsonValue.o[0].t = 6700; // 134.00
  assert.ok(byLine(candidatesOf(eur))[line(2)]);
});

test("offers: gift line of another section is left alone; legacy gift lines without a code still count", () => {
  const other = fixture("offers");
  other.cart.lines[1].s = { value: "GFT-ZZZZ" };
  assert.equal(byLine(candidatesOf(other))[line(2)], undefined);
  const legacy = fixture("offers");
  legacy.cart.lines[1].s = null;
  assert.ok(byLine(candidatesOf(legacy))[line(2)]);
  const plain = fixture("offers");
  plain.cart.lines[1].gf = null; // the gift product added normally: full price
  assert.equal(byLine(candidatesOf(plain))[line(2)], undefined);
});

test("offers: second item only in carts that saw the section, and only on its products", () => {
  const unseen = fixture("offers");
  unseen.cart.s = null;
  const got = byLine(candidatesOf(unseen));
  assert.equal(got[line(1)], undefined);
  assert.equal(got[line(3)], undefined);
  const scoped = fixture("offers");
  scoped.cart.s = { value: "XYZ-1111,SEC-BBBB" };
  scoped.discount.metafield.jsonValue.o[1].p = ["200"];
  const s = byLine(candidatesOf(scoped));
  assert.equal(s[line(1)], undefined);
  assert.ok(s[line(3)]);
});

test("offers: % off both and fixed amount per pair", () => {
  const both = fixture("offers");
  Object.assign(both.discount.metafield.jsonValue.o[1], { ty: "b", v: 95 });
  const b = byLine(candidatesOf(both));
  assert.deepEqual(b[line(1)], { quantity: 3, value: { percentage: { value: 90 } }, message: "20% off your second item" });
  const amount = fixture("offers");
  Object.assign(amount.discount.metafield.jsonValue.o[1], { ty: "a", v: 2500 });
  amount.cart.lines[0].quantity = 5; // 2 pairs × 25.00 off
  const a = byLine(candidatesOf(amount));
  assert.deepEqual(a[line(1)].value, { fixedAmount: { amount: "50.00", appliesToEachItem: false } });
  assert.equal(a[line(1)].quantity, 4);
  // Never more than the pair costs: 2 × 10.00.
  assert.deepEqual(a[line(3)].value, { fixedAmount: { amount: "20.00", appliesToEachItem: false } });
});

test("offers only (no bundles) and with bundles: lines a bundle prices are skipped", () => {
  const noClass = fixture("offers");
  noClass.discount.discountClasses = ["SHIPPING"];
  assert.deepEqual(cartLinesDiscountsGenerateRun(noClass), { operations: [] });
  const mixed = fixture("mixed");
  mixed.cart.s = { value: "SEC-BBBB" };
  mixed.discount.metafield.jsonValue.o = [{ k: "second", c: "SEC-BBBB", ty: "s", v: 50, m: "50% off" }];
  const got = byLine(candidatesOf(mixed));
  // Lines 1, 3, 4 belong to bundles: they keep their bundle price only.
  assert.deepEqual(got[line(1)].value, { percentage: { value: 15 } });
  assert.notEqual(got[line(3)].message, "50% off");
  assert.notEqual(got[line(4)].message, "50% off");
});
