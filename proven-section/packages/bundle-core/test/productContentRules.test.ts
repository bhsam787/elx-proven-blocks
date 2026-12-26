import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTarget, ruleSentence, targetLabel, targetMatches, type ContentTarget, type ProductFacts } from "../../../app/widgets/productContent";

const product = (over: Partial<ProductFacts> = {}): ProductFacts => ({ id: "1", type: "Shoes", vendor: "Nike", tags: ["summer"], collections: ["10"], ...over });
const rule = (...rules: [string, string][]): ContentTarget => ({ kind: "rule", rules: rules.map(([field, value]) => ({ field: field as never, value })) });

test("values of one field are or-ed", () => {
  const target = rule(["type", "Shoes"], ["type", "Bags"]);
  assert.equal(targetMatches(target, product()), true);
  assert.equal(targetMatches(target, product({ type: "Bags" })), true);
  assert.equal(targetMatches(target, product({ type: "Hats" })), false);
});

test("different fields are and-ed", () => {
  const target = rule(["collection", "10"], ["tag", "summer"]);
  assert.equal(targetMatches(target, product()), true);
  assert.equal(targetMatches(target, product({ tags: ["winter"] })), false);
  assert.equal(targetMatches(target, product({ collections: ["11"] })), false);
});

test("or inside, and across", () => {
  const target = rule(["collection", "10"], ["collection", "11"], ["vendor", "Nike"], ["vendor", "Adidas"]);
  assert.equal(targetMatches(target, product({ collections: ["11"], vendor: "adidas" })), true);
  assert.equal(targetMatches(target, product({ collections: ["12"], vendor: "Nike" })), false);
});

test("blank and repeated values are left out, fields stay together", () => {
  const clean = cleanTarget({ kind: "rule", match: "any", rules: [{ field: "tag", value: "Summer" }, { field: "type", value: "Shoes" }, { field: "tag", value: "summer" }, { field: "tag", value: "" }, { field: "tag", value: "sale" }] });
  // Older rules with lines at the top are stored as one group (same meaning).
  assert.deepEqual(clean, { kind: "rule", match: "all", rules: [], groups: [{ match: "any", rules: [{ field: "tag", value: "Summer" }, { field: "tag", value: "sale" }, { field: "type", value: "Shoes" }] }] });
  assert.equal(targetLabel(clean!), "Product tag: Summer or sale or Product type: Shoes");
});

test("lines joined by or: any line is enough", () => {
  const target: ContentTarget = { ...rule(["collection", "10"], ["tag", "sale"]), match: "any" } as ContentTarget;
  assert.equal(targetMatches(target, product({ collections: ["99"], tags: ["sale"] })), true);
  assert.equal(targetMatches(target, product({ tags: [] })), true);
  assert.equal(targetMatches(target, product({ collections: ["99"], tags: [] })), false);
  assert.equal(ruleSentence(target), "in 10, or tagged sale");
});

test("no choice saved = and; the sentence names each line", () => {
  const target = { kind: "rule", rules: [{ field: "collection", value: "10", label: "Bags" }, { field: "collection", value: "11", label: "Backpacks" }, { field: "vendor", value: "Nike" }] } as ContentTarget;
  assert.equal(ruleSentence(target), "in Bags or Backpacks, and made by Nike");
  assert.equal(targetMatches(target, product({ collections: ["11"] })), true);
  assert.equal(targetMatches(target, product({ collections: ["11"], vendor: "Puma" })), false);
  assert.equal((cleanTarget(target) as { match?: string } | null)?.match, "all");
});

test("saved rules keep their meaning", () => {
  // The shapes saved on the dev store: any over one field, all over different fields.
  const anyOne = { kind: "rule", match: "any", rules: [{ field: "collection", value: "10" }, { field: "collection", value: "11" }] } as ContentTarget;
  const allTwo = { kind: "rule", match: "all", rules: [{ field: "collection", value: "10" }, { field: "type", value: "Shoes" }] } as ContentTarget;
  assert.equal(targetMatches(anyOne, product({ collections: ["11"] })), true);
  assert.equal(targetMatches(allTwo, product()), true);
  assert.equal(targetMatches(allTwo, product({ type: "Bags" })), false);
});

test("a rule with no values matches nothing", () => {
  assert.equal(targetMatches(rule(["tag", ""]), product()), false);
});

test("a group is one item with its own and/or: ADIDAS and (Shoes or tagged sale)", () => {
  const target = cleanTarget({
    kind: "rule",
    match: "all",
    rules: [{ field: "collection", value: "10", label: "ADIDAS" }],
    groups: [{ match: "any", rules: [{ field: "type", value: "Shoes" }, { field: "tag", value: "sale" }] }],
  })!;
  assert.equal(targetMatches(target, product({ collections: ["10"], type: "Shoes" })), true);
  assert.equal(targetMatches(target, product({ collections: ["10"], type: "Bags", tags: ["sale"] })), true);
  assert.equal(targetMatches(target, product({ collections: ["10"], type: "Bags", tags: [] })), false);
  assert.equal(targetMatches(target, product({ collections: ["99"], type: "Shoes" })), false);
  assert.equal(targetLabel(target), "Collection: ADIDAS and (Product type: Shoes or Product tag: sale)");
  assert.equal(ruleSentence(target), "in ADIDAS, and (of type Shoes, or tagged sale)");
});

test("empty groups are dropped; a group alone still matches", () => {
  const target = cleanTarget({ kind: "rule", rules: [], groups: [{ match: "all", rules: [] }, { match: "all", rules: [{ field: "vendor", value: "Nike" }] }] })!;
  assert.equal((target as { groups?: unknown[] }).groups?.length, 1);
  assert.equal(targetMatches(target, product({ vendor: "Nike" })), true);
  assert.equal(targetMatches(target, product({ vendor: "Puma" })), false);
});

test("line operators: is all of, is not", () => {
  const all = cleanTarget({ kind: "rule", groups: [{ match: "all", rules: [{ field: "tag", value: "summer", op: "all" }, { field: "tag", value: "sale", op: "all" }] }] })!;
  assert.equal(targetMatches(all, product({ tags: ["summer", "sale"] })), true);
  assert.equal(targetMatches(all, product({ tags: ["summer"] })), false);
  assert.equal(targetLabel(all), "Product tag: summer and sale");
  const not = cleanTarget({ kind: "rule", groups: [{ match: "all", rules: [{ field: "collection", value: "10", op: "not" }, { field: "vendor", value: "Nike" }] }] })!;
  assert.equal(targetMatches(not, product({ collections: ["99"] })), true);
  assert.equal(targetMatches(not, product({ collections: ["10"] })), false);
  assert.equal(ruleSentence(not), "not in 10, and made by Nike");
});

test("is all of is dropped where a product has one value (type, vendor)", () => {
  const clean = cleanTarget({ kind: "rule", groups: [{ match: "all", rules: [{ field: "type", value: "Shoes", op: "all" }, { field: "type", value: "Bags", op: "all" }] }] })!;
  assert.equal(targetMatches(clean, product({ type: "Bags" })), true);
});
