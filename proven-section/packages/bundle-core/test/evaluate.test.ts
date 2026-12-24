/** Run: npx tsx --test packages/bundle-core/test/*.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "../src/evaluate";
import type { EvalDiscount, EvalLine, FnBundle, FnConfig } from "../src/types";

const cfg = (...b: FnBundle[]): FnConfig => ({ v: 1, b });
const line = (id: string, productId: string, quantity: number, unitPrice: number, attrs: EvalLine["attrs"] = {}, variantId = `v${productId}`): EvalLine => ({
  id,
  productId,
  variantId,
  quantity,
  unitPrice,
  attrs,
});
const NOW = new Date("2026-12-19T12:00:00Z");

/** Saving in minor units (percent rounded per discount). */
function savingOf(discounts: EvalDiscount[], lines: EvalLine[]) {
  let total = 0;
  for (const d of discounts) {
    const sub = d.targets.reduce((n, t) => n + t.quantity * lines.find((l) => l.id === t.lineId)!.unitPrice, 0);
    total += "percent" in d.value ? Math.round((sub * d.value.percent) / 100) : d.value.amount;
  }
  return total;
}
/** Units discounted per line, never more than the line has. */
function unitsPerLine(discounts: EvalDiscount[]) {
  const map = new Map<string, number>();
  for (const d of discounts) for (const t of d.targets) map.set(t.lineId, (map.get(t.lineId) || 0) + t.quantity);
  return map;
}

const TIERS: FnBundle = {
  c: "BND-TIER",
  k: "tiers",
  w: false,
  p: ["100"],
  q: [
    { n: 1, d: { t: "n", v: 0 } },
    { n: 2, d: { t: "p", v: 10 } },
    { n: 3, d: { t: "p", v: 15 } },
  ],
  m: "Buy more, save more",
};

test("tiers: percent on every unit at the reached tier", () => {
  assert.deepEqual(evaluate(cfg(TIERS), [line("L1", "100", 1, 2000)], NOW), []);
  const two = evaluate(cfg(TIERS), [line("L1", "100", 2, 2000)], NOW);
  assert.equal(two.length, 1);
  assert.deepEqual(two[0].value, { percent: 10 });
  assert.deepEqual(two[0].targets, [{ lineId: "L1", quantity: 2 }]);
  const five = evaluate(cfg(TIERS), [line("L1", "100", 5, 2000)], NOW);
  assert.deepEqual(five[0].value, { percent: 15 });
  assert.equal(five[0].targets[0].quantity, 5);
});

test("tiers: mixed variants of the product count together", () => {
  const lines = [line("L1", "100", 1, 2000, {}, "a"), line("L2", "100", 2, 2200, {}, "b")];
  const out = evaluate(cfg(TIERS), lines, NOW);
  assert.deepEqual(out[0].value, { percent: 15 });
  assert.equal(unitsPerLine(out).get("L1"), 1);
  assert.equal(unitsPerLine(out).get("L2"), 2);
});

test("tiers: other products don't count", () => {
  assert.deepEqual(evaluate(cfg(TIERS), [line("L1", "100", 1, 2000), line("L2", "200", 3, 2000)], NOW), []);
});

test("tiers: exact price for full packs, leftovers fall to a lower tier", () => {
  const b: FnBundle = { ...TIERS, q: [{ n: 1, d: { t: "n", v: 0 } }, { n: 2, d: { t: "p", v: 10 } }, { n: 3, d: { t: "x", v: 5000 } }] };
  const lines = [line("L1", "100", 5, 2000)];
  const out = evaluate(cfg(b), lines, NOW);
  // 3 for 50.00 (saves 10.00) + 2 at 10% (saves 4.00).
  assert.equal(savingOf(out, lines), 1000 + 400);
  assert.equal(unitsPerLine(out).get("L1"), 5);
});

test("tiers: fixed amount per pack, converted with the presentment rate", () => {
  const b: FnBundle = { ...TIERS, q: [{ n: 2, d: { t: "a", v: 500 } }] };
  const lines = [line("L1", "100", 4, 2000)];
  assert.equal(savingOf(evaluate(cfg(b), lines, NOW, 1), lines), 1000);
  const out = evaluate(cfg(b), lines, NOW, 1.5);
  assert.deepEqual(out[0].value, { amount: 1500 });
});

test("tiers: 'all products' bundle (a)", () => {
  const b: FnBundle = { ...TIERS, p: [], a: true };
  const out = evaluate(cfg(b), [line("L1", "1", 1, 1000), line("L2", "2", 1, 1000)], NOW);
  assert.deepEqual(out[0].value, { percent: 10 });
});

test("onlyViaWidget: lines without _elx_b get nothing", () => {
  const b = { ...TIERS, w: true };
  assert.deepEqual(evaluate(cfg(b), [line("L1", "100", 3, 2000)], NOW), []);
  const out = evaluate(cfg(b), [line("L1", "100", 3, 2000, { _elx_b: "BND-TIER" })], NOW);
  assert.deepEqual(out[0].value, { percent: 15 });
});

test("dates: before start and after end nothing applies", () => {
  const lines = [line("L1", "100", 3, 2000)];
  assert.deepEqual(evaluate(cfg({ ...TIERS, from: "2027-01-01T00:00:00Z" }), lines, NOW), []);
  assert.deepEqual(evaluate(cfg({ ...TIERS, to: "2026-12-01T00:00:00Z" }), lines, NOW), []);
  assert.equal(evaluate(cfg({ ...TIERS, from: "2026-12-01T00:00:00Z", to: "2027-01-01T00:00:00Z" }), lines, NOW).length, 1);
});

test("test variant overrides the tiers", () => {
  const b: FnBundle = { ...TIERS, tv: { B: { q: [{ n: 2, d: { t: "p", v: 20 } }] } } };
  const main = evaluate(cfg(b), [line("L1", "100", 2, 2000, { _elx_b: "BND-TIER", _elx_v: "main" })], NOW);
  assert.deepEqual(main[0].value, { percent: 10 });
  const varB = evaluate(cfg(b), [line("L1", "100", 2, 2000, { _elx_b: "BND-TIER", _elx_v: "B" })], NOW);
  assert.deepEqual(varB[0].value, { percent: 20 });
});

test("gift: 100% off only while the gift tier is met", () => {
  const b: FnBundle = { ...TIERS, q: [{ n: 1, d: { t: "n", v: 0 } }, { n: 2, d: { t: "p", v: 10 }, g: "G1" }] };
  const gift = line("LG", "900", 1, 1500, { _elx_b: "BND-TIER", _elx_gift: "1" }, "G1");
  const met = evaluate(cfg(b), [line("L1", "100", 2, 2000), gift], NOW);
  const g = met.find((d) => d.targets.some((t) => t.lineId === "LG"))!;
  assert.deepEqual(g.value, { percent: 100 });
  assert.equal(g.targets[0].quantity, 1);
  // Gift line doesn't count as a bought unit.
  assert.equal(unitsPerLine(met).get("L1"), 2);
  const notMet = evaluate(cfg(b), [line("L1", "100", 1, 2000), gift], NOW);
  assert.equal(notMet.length, 0);
});

test("gift: gift line without a tier, wrong variant or extra units", () => {
  const b: FnBundle = { ...TIERS, q: [{ n: 2, d: { t: "p", v: 10 }, g: "G1" }] };
  const wrong = line("LG", "900", 1, 1500, { _elx_b: "BND-TIER", _elx_gift: "1" }, "G2");
  assert.ok(!evaluate(cfg(b), [line("L1", "100", 2, 2000), wrong], NOW).some((d) => d.targets.some((t) => t.lineId === "LG")));
  const three = line("LG", "900", 3, 1500, { _elx_b: "BND-TIER", _elx_gift: "1" }, "G1");
  const out = evaluate(cfg(b), [line("L1", "100", 2, 2000), three], NOW);
  assert.equal(unitsPerLine(out).get("LG"), 1);
  // A gift with no bundle code: nothing.
  const orphan = line("LG", "900", 1, 1500, { _elx_gift: "1" }, "G1");
  assert.ok(!evaluate(cfg(b), [line("L1", "100", 2, 2000), orphan], NOW).some((d) => d.targets.some((t) => t.lineId === "LG")));
});

test("free shipping tier", () => {
  const b: FnBundle = { ...TIERS, q: [{ n: 2, d: { t: "n", v: 0 }, s: true }, { n: 3, d: { t: "p", v: 15 }, s: true }] };
  const two = evaluate(cfg(b), [line("L1", "100", 2, 2000)], NOW);
  assert.equal(two.length, 1);
  assert.equal(two[0].freeShipping, true);
  assert.equal(two[0].targets.length, 0);
  const three = evaluate(cfg(b), [line("L1", "100", 3, 2000)], NOW);
  assert.equal(three[0].freeShipping, true);
  assert.equal(three[0].targets.length, 1);
  assert.equal(evaluate(cfg(b), [line("L1", "100", 1, 2000)], NOW).length, 0);
});

const SET: FnBundle = {
  c: "BND-SET",
  k: "set",
  w: true,
  p: ["1", "2", "3"],
  i: [{ p: "1", n: 1 }, { p: "2", n: 1 }],
  d: { t: "p", v: 20 },
  m: "Complete the set",
};

test("set: needs every required item; optional items aren't discounted", () => {
  const a = { _elx_b: "BND-SET" };
  assert.deepEqual(evaluate(cfg(SET), [line("L1", "1", 1, 3000, a)], NOW), []);
  const out = evaluate(cfg(SET), [line("L1", "1", 1, 3000, a), line("L2", "2", 1, 2000, a), line("L3", "3", 1, 1000, a)], NOW);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].value, { percent: 20 });
  assert.equal(unitsPerLine(out).get("L3"), undefined);
});

test("set: exact price, two sets in one cart", () => {
  const b: FnBundle = { ...SET, d: { t: "x", v: 4000 } };
  const a = { _elx_b: "BND-SET" };
  const lines = [line("L1", "1", 2, 3000, a), line("L2", "2", 3, 2000, a)];
  const out = evaluate(cfg(b), lines, NOW);
  // 2 sets × (50.00 − 40.00) = 20.00; the 3rd unit of product 2 is full price.
  assert.equal(savingOf(out, lines), 2000);
  assert.equal(unitsPerLine(out).get("L2"), 2);
});

test("set: groups are priced separately", () => {
  const lines = [
    line("L1", "1", 1, 3000, { _elx_b: "BND-SET", _elx_g: "g1" }),
    line("L2", "2", 1, 2000, { _elx_b: "BND-SET", _elx_g: "g2" }),
  ];
  // Items of two different groups don't make a set.
  assert.deepEqual(evaluate(cfg(SET), lines, NOW), []);
});

const BOX: FnBundle = {
  c: "BND-BOX",
  k: "box",
  w: true,
  p: ["1", "2", "3"],
  q: [{ n: 3, d: { t: "p", v: 10 } }, { n: 6, d: { t: "x", v: 6000 } }],
  m: "Build your box",
};

test("box: two boxes in one cart price separately", () => {
  const g1 = { _elx_b: "BND-BOX", _elx_g: "a" };
  const g2 = { _elx_b: "BND-BOX", _elx_g: "b" };
  const lines = [
    line("A1", "1", 2, 1500, g1),
    line("A2", "2", 1, 1500, g1),
    line("B1", "3", 6, 1200, g2),
  ];
  const out = evaluate(cfg(BOX), lines, NOW);
  // Box a: 3 × 15.00 at 10% = 4.50; box b: 72.00 → 60.00 = 12.00.
  assert.equal(savingOf(out, lines), 450 + 1200);
  // Too few picks: nothing.
  assert.deepEqual(evaluate(cfg(BOX), [line("A1", "1", 2, 1500, g1)], NOW), []);
});

const BXGY: FnBundle = {
  c: "BND-BXGY",
  k: "bxgy",
  w: false,
  p: ["1"],
  x: { bp: ["1"], bn: 2, gp: [], gn: 1, d: { t: "p", v: 100 }, r: true },
  m: "Buy 2 get 1 free",
};

test("bxgy: buy 2 get 1, the cheapest unit is free, repeats", () => {
  const lines = [line("L1", "1", 2, 3000, {}, "a"), line("L2", "1", 1, 2000, {}, "b")];
  const out = evaluate(cfg(BXGY), lines, NOW);
  assert.deepEqual(unitsPerLine(out), new Map([["L2", 1]]));
  assert.equal(savingOf(out, lines), 2000);
  const six = [line("L1", "1", 6, 1000)];
  assert.equal(savingOf(evaluate(cfg(BXGY), six, NOW), six), 2000);
  const noRepeat = { ...BXGY, x: { ...BXGY.x!, r: false } };
  assert.equal(savingOf(evaluate(cfg(noRepeat), six, NOW), six), 1000);
  assert.deepEqual(evaluate(cfg(BXGY), [line("L1", "1", 2, 1000)], NOW), []);
});

test("bxgy: buy one product, get a different one (gift product) at 50%", () => {
  const b: FnBundle = { ...BXGY, x: { bp: ["1"], bn: 1, gp: ["9"], gn: 1, d: { t: "p", v: 50 }, r: false } };
  const lines = [line("L1", "1", 1, 3000), line("L9", "9", 2, 1000)];
  const out = evaluate(cfg(b), lines, NOW);
  assert.deepEqual(unitsPerLine(out), new Map([["L9", 1]]));
  assert.equal(savingOf(out, lines), 500);
  assert.deepEqual(evaluate(cfg(b), [line("L9", "9", 2, 1000)], NOW), []);
});

test("bxgy: the item marked as the gift is the free one, also when it costs more", () => {
  const b: FnBundle = { ...BXGY, x: { bp: ["1"], bn: 1, gp: ["1", "9"], gn: 1, d: { t: "p", v: 100 }, r: false } };
  const lines = [line("L1", "1", 1, 1000), line("L9", "9", 1, 3000, { _elx_b: BXGY.c, _elx_gift: "1" })];
  assert.deepEqual(unitsPerLine(evaluate(cfg(b), lines, NOW)), new Map([["L9", 1]]));
});

test("overlapping bundles on the same line: each unit once, best wins", () => {
  const big: FnBundle = { ...TIERS, c: "BND-BIG", q: [{ n: 2, d: { t: "p", v: 25 } }] };
  const lines = [line("L1", "100", 3, 2000)];
  const out = evaluate(cfg(TIERS, big), lines, NOW);
  assert.equal(out.length, 1);
  assert.equal(out[0].bundle, "BND-BIG");
  assert.equal(unitsPerLine(out).get("L1"), 3);
  // A set taking two units first, tiers get the rest.
  const set: FnBundle = { ...SET, w: false, p: ["100", "200"], i: [{ p: "100", n: 1 }, { p: "200", n: 1 }], d: { t: "p", v: 50 } };
  const mix = [line("L1", "100", 3, 2000), line("L2", "200", 1, 2000)];
  const both = evaluate(cfg(TIERS, set), mix, NOW);
  const used = unitsPerLine(both);
  assert.ok((used.get("L1") || 0) <= 3);
  assert.equal(both[0].bundle, "BND-SET");
  assert.equal(both[1].bundle, "BND-TIER");
  assert.deepEqual(both[1].value, { percent: 10 });
});

test("never negative, never more than the line", () => {
  const b: FnBundle = { ...TIERS, q: [{ n: 2, d: { t: "a", v: 999999 } }] };
  const lines = [line("L1", "100", 2, 1000)];
  const out = evaluate(cfg(b), lines, NOW);
  assert.deepEqual(out[0].value, { amount: 2000 });
  const pricey: FnBundle = { ...TIERS, q: [{ n: 2, d: { t: "x", v: 999999 } }] };
  assert.deepEqual(evaluate(cfg(pricey), lines, NOW), []);
  const pct: FnBundle = { ...TIERS, q: [{ n: 2, d: { t: "p", v: 150 } }] };
  assert.deepEqual(evaluate(cfg(pct), lines, NOW)[0].value, { percent: 100 });
});

test("deterministic and robust against junk", () => {
  const lines = [line("L1", "100", 3, 2000)];
  assert.deepEqual(evaluate(cfg(TIERS), lines, NOW), evaluate(cfg(TIERS), lines, NOW));
  assert.deepEqual(evaluate({ v: 1, b: [] }, lines, NOW), []);
  assert.deepEqual(evaluate(cfg(TIERS), [], NOW), []);
  assert.deepEqual(evaluate(cfg(TIERS), [line("L1", "100", 0, 2000)], NOW), []);
  assert.deepEqual(evaluate(cfg({ ...TIERS, q: [] }), lines, NOW), []);
});
