/** Run: npx tsx --test packages/bundle-core/test/*.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBundle, cleanBundle, compileAll, compileFunction, compileFunctionConfig, compileStorefront, referencedProductIds } from "../src/compile";
import { defaultBundle } from "../src/defaults";
import { evaluate } from "../src/evaluate";
import type { Bundle, BundleKind } from "../src/types";

const KINDS: BundleKind[] = ["tiers", "set", "bxgy", "box"];

test("defaults are clean, and cleanBundle keeps them", () => {
  for (const kind of KINDS) {
    const b = defaultBundle(kind);
    assert.equal(b.kind, kind);
    assert.deepEqual(cleanBundle(b), b, kind);
  }
  const tiers = defaultBundle("tiers").tiers!;
  assert.deepEqual(tiers.map((t) => t.qty), [1, 2, 3]);
  assert.equal(tiers.find((t) => t.preselect)?.qty, 2);
});

test("cleanBundle: junk in, valid bundle out", () => {
  const b = cleanBundle({
    kind: "nope",
    name: "  x ".repeat(100),
    target: { mode: "products", productIds: ["gid://shopify/Product/12", "12", "abc", 34] },
    tiers: [
      { id: "a", qty: 3, deal: { type: "percent", value: 250 }, title: "Three", preselect: true },
      { id: "a", qty: "2", deal: { type: "bogus" }, title: "Two", preselect: true },
      { qty: 3, deal: { type: "amount", value: -5 }, title: "dup qty" },
    ],
    design: { layout: "weird", accent: "red; background:url(x)", customCss: "a{}</style><script>" },
    rules: { startsAt: "not a date", endsAt: "2027-01-01" },
  });
  assert.equal(b.kind, "tiers");
  assert.ok(b.name.length <= 80);
  assert.deepEqual(b.target.productIds, ["12", "34"]);
  assert.deepEqual(b.tiers!.map((t) => t.qty), [2, 3]);
  assert.deepEqual(b.tiers![1].deal, { type: "percent", value: 100 });
  assert.equal(b.tiers!.filter((t) => t.preselect).length, 1);
  assert.notEqual(b.tiers![0].id, b.tiers![1].id);
  assert.equal(b.design.layout, "cards");
  assert.equal(b.design.accent, undefined);
  assert.ok(!b.design.customCss!.includes("</style"));
  assert.equal(b.rules.startsAt, undefined);
  assert.equal(b.rules.endsAt, "2027-01-01T00:00:00.000Z");
  assert.deepEqual(cleanBundle(null).kind, "tiers");
});

const tiersBundle = (): Bundle => ({ ...defaultBundle("tiers"), target: { mode: "products", productIds: ["100"], collectionIds: [] } });

test("compileFunction: tiers with a gift and a test variant", () => {
  const b = tiersBundle();
  b.tiers![2].gift = { productId: "900", variantId: "901" };
  b.tiers![2].freeShipping = true;
  b.test = {
    status: "running",
    holdout: 10,
    variants: [{ id: "B", name: "B", share: 50, patch: { tiers: [{ id: "x", qty: 2, deal: { type: "percent", value: 20 }, title: "Two" }] } }],
  };
  const fn = compileFunction("BND-AAAA", b);
  assert.deepEqual(fn.p, ["100"]);
  assert.equal(fn.w, false);
  assert.deepEqual(fn.q, [
    { n: 1, d: { t: "n", v: 0 } },
    { n: 2, d: { t: "p", v: 10 } },
    { n: 3, d: { t: "p", v: 15 }, g: "901", s: true },
  ]);
  assert.deepEqual(fn.tv, { B: { q: [{ n: 2, d: { t: "p", v: 20 } }] } });
  // Checkout name: the offer's plain name (never the widget heading), or the merchant's own.
  assert.equal(fn.m, "Bundle discount");
  assert.equal(compileFunction("BND-AAAA", { ...b, rules: { ...b.rules, discountName: "Pack deal" } }).m, "Pack deal");
});

test("compileFunction: set (tier[0] deal or deal), bxgy fallback, box, all products", () => {
  const set = { ...defaultBundle("set"), items: [
    { id: "i1", productId: "1", qty: 1 },
    { id: "i2", productId: "2", qty: 2 },
    { id: "i3", productId: "3", qty: 1, optional: true },
  ] };
  const fs = compileFunction("BND-SET1", set);
  assert.deepEqual(fs.i, [{ p: "1", n: 1 }, { p: "2", n: 2 }]);
  assert.deepEqual(fs.d, { t: "p", v: 10 });
  assert.deepEqual(fs.p, ["1", "2", "3"]);
  assert.equal(fs.w, true);
  assert.deepEqual(compileFunction("BND-SET1", { ...set, deal: { type: "price", value: 5000 } }).d, { t: "x", v: 5000 });

  const bx = { ...defaultBundle("bxgy"), target: { mode: "products" as const, productIds: ["7"], collectionIds: [] } };
  const fx = compileFunction("BND-BX01", bx);
  assert.deepEqual(fx.x, { bp: ["7"], bn: 2, gp: [], gn: 1, d: { t: "p", v: 100 }, r: true });

  const box = defaultBundle("box");
  box.box!.steps[0].productIds = ["1", "2"];
  const fb = compileFunction("BND-BOX1", box);
  assert.deepEqual(fb.p, ["1", "2"]);
  assert.deepEqual(fb.q!.map((t) => t.n), [3, 6]);

  const all = { ...defaultBundle("tiers"), target: { mode: "all" as const, productIds: [], collectionIds: [] } };
  const fa = compileFunction("BND-ALL1", all);
  assert.equal(fa.a, true);
  assert.deepEqual(fa.p, []);
});

test("compileAll: byProduct, all, collections resolved, test only while running", () => {
  const a = tiersBundle();
  const c: Bundle = { ...defaultBundle("tiers"), target: { mode: "collections", productIds: [], collectionIds: ["55"] } };
  const all: Bundle = { ...defaultBundle("tiers"), target: { mode: "all", productIds: [], collectionIds: [] } };
  const set: Bundle = { ...defaultBundle("set"), items: [{ id: "i1", productId: "100", qty: 1 }, { id: "i2", productId: "200", qty: 1 }] };
  set.test = { status: "off", holdout: 0, variants: [] };
  const out = compileAll([
    { code: "BND-A", bundle: a },
    { code: "BND-C", bundle: c, resolved: ["300", "100"] },
    { code: "BND-ALL", bundle: all },
    { code: "BND-S", bundle: set },
  ]);
  assert.deepEqual(out.byProduct["100"], ["BND-A", "BND-C", "BND-S"]);
  assert.deepEqual(out.byProduct["300"], ["BND-C"]);
  assert.deepEqual(out.all, ["BND-ALL"]);
  // The collection's products stay in byProduct, not in every page's payload.
  assert.equal("resolvedProductIds" in out.bundles["BND-C"].target, false);
  assert.equal(out.bundles["BND-S"].t, undefined);
  assert.equal("test" in out.bundles["BND-S"], false);
  assert.equal(compileStorefront("BND-A", a).code, "BND-A");
});

test("compiled config prices the cart like the storefront promises", () => {
  const b = tiersBundle();
  const config = compileFunctionConfig([{ code: "BND-A", bundle: b }]);
  const out = evaluate(config, [{ id: "L", productId: "100", variantId: "1", quantity: 2, unitPrice: 2000, attrs: {} }], new Date());
  assert.deepEqual(out[0].value, { percent: 10 });
  assert.ok(JSON.stringify(config).length < 10_000);
});

test("compileFunction: a set that lists a product twice needs both quantities", () => {
  const set = defaultBundle("set");
  set.items = [
    { id: "a", productId: "1", qty: 1 },
    { id: "b", productId: "2", qty: 1 },
    { id: "c", productId: "1", qty: 2 },
  ];
  assert.deepEqual(compileFunction("BND-S", set).i, [{ p: "1", n: 3 }, { p: "2", n: 1 }]);
});

test("a test version with its own set items: priced, and its products reach the page", () => {
  const set = defaultBundle("set");
  set.items = [{ id: "a", productId: "1", qty: 1 }, { id: "b", productId: "2", qty: 1 }];
  set.deal = { type: "percent", value: 10 };
  set.test = {
    status: "running",
    holdout: 0,
    variants: [{ id: "B", name: "B", share: 50, patch: { items: [{ id: "a", productId: "1", qty: 1 }, { id: "z", productId: "3", qty: 1 }] } }],
  };
  assert.ok(referencedProductIds(set).includes("3"));
  const config = compileFunctionConfig([{ code: "BND-S", bundle: set }]);
  const line = (id: string, productId: string) => ({ id, productId, variantId: `v${productId}`, quantity: 1, unitPrice: 1000, attrs: { _elx_b: "BND-S", _elx_v: "B", _elx_g: "g" } });
  assert.equal(evaluate(config, [line("L1", "1"), line("L3", "3")]).length, 1);
  assert.equal(evaluate(config, [line("L1", "1"), line("L2", "2")]).length, 0);
});

test("checkBundle", () => {
  assert.ok(checkBundle(defaultBundle("tiers")).length > 0);
  assert.deepEqual(checkBundle(tiersBundle()), []);
  assert.ok(checkBundle(defaultBundle("set")).length > 0);
});
