import test from "node:test";
import assert from "node:assert/strict";
import { namesOf, pickedIn, repeatedRows, targetReady, withoutPicked } from "../../../app/widgets/pickedRows";
import type { ContentTarget } from "../../../app/widgets/productContent";

const products = (...productIds: string[]): ContentTarget => ({ kind: "products", productIds, labels: { "1": "Bag", "2": "Shoe" } });
const rows = [
  { id: "a", target: products("1") },
  { id: "b", target: { kind: "collections", collectionIds: ["1"] } as ContentTarget },
  { id: "c", target: products("2", "1") },
];

test("a product is in one row; collections with the same id don't clash", () => {
  assert.deepEqual([...pickedIn(rows, "products")], [["1", "a"], ["2", "c"]]);
  assert.deepEqual([...pickedIn(rows, "products", "a").keys()], ["2", "1"]);
  assert.deepEqual([...repeatedRows(rows)], ["c"]);
  const left = withoutPicked(products("1", "3") as Extract<ContentTarget, { kind: "products" }>, pickedIn(rows, "products"));
  assert.deepEqual([left.target.productIds, left.dropped], [["3"], ["1"]]);
});

test("names in a sentence", () => {
  assert.equal(namesOf(["1", "2"], { "1": "Bag", "2": "Shoe" }, "Product"), "Bag and Shoe");
  assert.equal(namesOf(["1", "2", "3", "4"], { "1": "Bag", "2": "Shoe" }, "Product"), "Bag, Shoe and 2 more");
});

test("a row needs something picked or a filled-in condition before it can be saved", () => {
  const rule = (...values: string[]): ContentTarget => ({ kind: "rule", groups: [{ conditions: [{ field: "vendor", op: "any", values: values.map((value) => ({ value })) }] }] });
  assert.deepEqual([null, products(), rule(), rule(" "), rule("", "Nike"), products("1")].map(targetReady), [false, false, false, false, true, true]);
});
