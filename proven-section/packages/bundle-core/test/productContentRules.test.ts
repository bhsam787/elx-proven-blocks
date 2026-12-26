import test from "node:test";
import assert from "node:assert/strict";
import { cleanTarget, ruleSummary, targetLabel, targetMatches, type ContentTarget, type ProductFacts, type RuleGroup } from "../../../app/widgets/productContent";

const product = (over: Partial<ProductFacts> = {}): ProductFacts => ({ id: "1", type: "Bag", vendor: "Adidas", tags: ["backpack", "sale"], collections: ["10", "11"], ...over });
const rule = (...groups: RuleGroup["conditions"][]): ContentTarget => ({ kind: "rule", groups: groups.map((conditions) => ({ conditions })) });
const v = (...values: string[]) => values.map((value) => ({ value, label: `C${value}` }));

test("fields in a group are AND, groups are OR", () => {
  const target = rule([{ field: "collection", op: "any", values: v("10") }, { field: "tag", op: "any", values: v("backpack") }], [{ field: "vendor", op: "any", values: v("Nike") }]);
  assert.equal(targetMatches(target, product()), true);
  assert.equal(targetMatches(target, product({ tags: [] })), false);
  assert.equal(targetMatches(target, product({ tags: [], vendor: "nike" })), true);
});

test("any of, all of and none of", () => {
  const p = product();
  assert.equal(targetMatches(rule([{ field: "tag", op: "any", values: v("x", "sale") }]), p), true);
  assert.equal(targetMatches(rule([{ field: "tag", op: "all", values: v("backpack", "sale") }]), p), true);
  assert.equal(targetMatches(rule([{ field: "tag", op: "all", values: v("backpack", "x") }]), p), false);
  assert.equal(targetMatches(rule([{ field: "collection", op: "not", values: v("12") }]), p), true);
  assert.equal(targetMatches(rule([{ field: "collection", op: "not", values: v("12", "11") }]), p), false);
});

test("blank conditions and empty rules", () => {
  assert.equal(targetMatches(rule([{ field: "tag", op: "any", values: [] }]), product()), false);
  assert.equal(targetMatches(rule([{ field: "vendor", op: "any", values: v("Adidas") }, { field: "tag", op: "any", values: [] }]), product()), true);
});

test("old rows convert to groups", () => {
  const any = cleanTarget({ kind: "rule", match: "any", rules: [{ field: "tag", value: "a" }, { field: "vendor", value: "Nike" }, { field: "tag", value: "b" }] });
  assert.deepEqual(any, rule([{ field: "tag", op: "any", values: [{ value: "a" }, { value: "b" }] }], [{ field: "vendor", op: "any", values: [{ value: "Nike" }] }]));
  const all = cleanTarget({ kind: "rule", match: "all", rules: [{ field: "collection", value: "gid://shopify/Collection/10", label: "Summer" }, { field: "tag", value: "a" }, { field: "tag", value: "b" }] });
  assert.deepEqual(all, rule([{ field: "collection", op: "any", values: [{ value: "10", label: "Summer" }] }, { field: "tag", op: "all", values: [{ value: "a" }, { value: "b" }] }]));
  // Two types with "all" never matched: still two conditions.
  const types = cleanTarget({ kind: "rule", match: "all", rules: [{ field: "type", value: "A" }, { field: "type", value: "B" }] });
  assert.equal(types && targetMatches(types, product({ type: "A" })), false);
});

test("cleaning: 'all of' only where it can hold, duplicates and blanks dropped", () => {
  const cleaned = cleanTarget(rule([{ field: "vendor", op: "all", values: v("A", "B", "a", " ") }, { field: "tag", op: "all", values: v("x") }]));
  assert.deepEqual(cleaned, rule([{ field: "vendor", op: "any", values: [{ value: "A", label: "CA" }, { value: "B", label: "CB" }] }, { field: "tag", op: "any", values: [{ value: "x", label: "Cx" }] }]));
});

test("summary in words", () => {
  const target = rule([{ field: "collection", op: "any", values: [{ value: "10", label: "Summer" }] }, { field: "tag", op: "not", values: v("sale") }], [{ field: "vendor", op: "any", values: v("Adidas", "Nike") }]);
  assert.equal(targetLabel(target), "Products in Summer and not tagged sale, or by Adidas or Nike");
  assert.equal(ruleSummary([{ conditions: [{ field: "type", op: "any", values: [] }] }]), "");
});
