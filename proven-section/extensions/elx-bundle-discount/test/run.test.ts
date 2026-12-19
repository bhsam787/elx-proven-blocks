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
