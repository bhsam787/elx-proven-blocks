/** Regressions from the 2026-12-22 QA report. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { percentOff, savingPercent } from "../src/deal";
import { chargedGifts } from "../src/gifts";
import { bundleReach, cleanBundle, sharedProducts } from "../src/compile";
import { defaultBundle } from "../src/defaults";
import { price, percentText } from "../../bundle-renderer/src/model";
import { foreignMoney, foreignTexts, withGoalToken } from "../../cart-core/src/moneyCheck";
import type { CartDesign } from "../../cart-core/src/types";

const m = { format: "${{amount}}", rate: 1 };

test("percent deals round down per cart line, like checkout (Q3)", () => {
  // The report's box of 6: checkout took $28.48 off $189.94, the widget said $28.49.
  assert.equal(percentOff(15, [7000, 9000, 1995, 999]), 2848);
  const p = price([{ id: "a", price: 7000 }, { id: "b", price: 3000 }, { id: "b", price: 3000 }, { id: "b", price: 3000 }, { id: "c", price: 1995 }, { id: "d", price: 999 }], { type: "percent", value: 15 }, m);
  assert.equal(p.subtotal, 18994);
  assert.equal(p.total, 16146);
  // Same variant = one line: rounded once.
  assert.equal(price([{ id: "x", price: 999 }, { id: "x", price: 999 }], { type: "percent", value: 15 }, m).saved, 299);
  assert.equal(percentOff(10, [29000]), 2900);
  assert.equal(percentOff(100, [1995]), 1995);
});

test("saving percent is never rounded up (Q4)", () => {
  assert.equal(savingPercent({ type: "percent", value: 7.5 }, 750, 10000), 7.5);
  assert.equal(savingPercent({ type: "amount", value: 799 }, 799, 10000), 7);
  assert.equal(percentText(7.5, "{{amount_with_comma_separator}} €"), "7,5");
  assert.equal(percentText(7.5, "${{amount}}"), "7.5");
});

const line = (key: string, quantity: number, unit: number, final: number, properties: Record<string, string> = {}) => ({ key, quantity, original_price: unit, original_line_price: unit * quantity, final_line_price: final, properties });
test("a bundle gift that would be charged is taken out (Q1)", () => {
  const buy = line("a", 3, 7000, 17850, { _elx_b: "BND-A" });
  assert.deepEqual(chargedGifts([buy, line("g", 1, 3000, 0, { _elx_b: "BND-A", _elx_gift: "1" })]), []);
  assert.deepEqual(chargedGifts([buy, line("g", 1, 3000, 3000, { _elx_b: "BND-A", _elx_gift: "1" })]).map((g) => [g.line.key, g.keep]), [["g", 0]]);
  // One of two still free.
  assert.equal(chargedGifts([buy, line("g", 2, 3000, 3000, { _elx_b: "BND-A", _elx_gift: "1" })])[0].keep, 1);
  // Another item of the offer is the free one: the shopper got their gift.
  assert.deepEqual(chargedGifts([line("a", 1, 2000, 0, { _elx_b: "BND-A" }), line("g", 1, 3000, 3000, { _elx_b: "BND-A", _elx_gift: "1" })]), []);
  // The drawer's own rewards gifts and plain lines are left alone.
  assert.deepEqual(chargedGifts([line("r", 1, 3000, 3000, { _elx_gift: "goal-1" }), line("p", 1, 3000, 3000)]), []);
});

test("bundles that share products are found (Q2)", () => {
  const on = (kind: "tiers" | "set", ids: string[], via = false) => {
    const b = defaultBundle(kind);
    b.target = { mode: "products", productIds: ids, collectionIds: [] };
    b.rules.onlyViaWidget = via;
    if (kind === "set") b.items = ids.map((id) => ({ id: `i${id}`, productId: id, qty: 1 }));
    return bundleReach(b);
  };
  assert.deepEqual(sharedProducts(on("tiers", ["1"]), on("set", ["1", "2"], true)), ["1"]);
  assert.deepEqual(sharedProducts(on("tiers", ["1"]), on("tiers", ["2"])), []);
  const all = defaultBundle("tiers");
  all.target = { mode: "all", productIds: [], collectionIds: [] };
  all.rules.onlyViaWidget = false;
  assert.equal(sharedProducts(bundleReach(all), bundleReach(all)), "all");
  assert.deepEqual(sharedProducts(bundleReach(all), on("tiers", ["7"])), ["7"]);
  assert.deepEqual(sharedProducts(bundleReach(all), on("tiers", ["7"], true)), []);
});

test("prices in another currency are found and become {goal} (Q6)", () => {
  assert.deepEqual(foreignMoney("Free shipping from 150 €", "USD"), ["150 €"]);
  assert.deepEqual(foreignMoney("Free shipping from €1.500,00 today", "USD"), ["€1.500,00"]);
  assert.deepEqual(foreignMoney("Ab 50 EUR gratis", "EUR"), []);
  assert.deepEqual(foreignMoney("Over $50, 30 days, 2 for 1", "USD"), []);
  assert.deepEqual(foreignMoney("Over {goal}", "USD"), []);
  const design = {
    header: { title: "Cart" },
    body: [],
    footer: [],
    empty: [{ id: "t1", type: "text", text: "Free shipping from 150 €" }],
    translations: { de: { "t1.text": "Gratis Versand ab 150 €" } },
  } as unknown as CartDesign;
  assert.equal(foreignTexts(design, "USD").length, 2);
  const fixed = withGoalToken(design, "USD");
  assert.equal((fixed.empty[0] as { text: string }).text, "Free shipping from {goal}");
  assert.equal(fixed.translations!.de["t1.text"], "Gratis Versand ab {goal}");
  assert.equal(foreignTexts(fixed, "USD").length, 0);
});

test("the theme's Add to cart button is the default; a box keeps its own", () => {
  const button = (kind: string, design: object) => cleanBundle({ kind, design }).design.addButton;
  for (const kind of ["tiers", "set", "bxgy"] as const) assert.equal(defaultBundle(kind).design.addButton, "theme");
  assert.equal(defaultBundle("box").design.addButton, "own");
  // Saved before the option existed for sets and Buy X get Y: "own" wasn't a choice.
  assert.equal(button("set", { addButton: "own" }), "theme");
  assert.equal(button("bxgy", { addButton: "own" }), "theme");
  assert.equal(button("set", { addButton: "own", ownPicked: true }), "own");
  assert.equal(button("tiers", { addButton: "own" }), "own");
  assert.equal(button("box", { addButton: "theme" }), "own");
  // Cleaning twice keeps the merchant's choice.
  assert.equal(cleanBundle(cleanBundle({ kind: "set", design: { addButton: "own", ownPicked: true } })).design.addButton, "own");
});
