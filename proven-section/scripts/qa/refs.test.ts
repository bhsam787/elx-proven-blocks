// QA: picked products/collections are saved as objects (app/widgets/refs.js) and
// reach previews and the storefront copy as plain links and handles.
//   npx tsx --test scripts/qa/refs.test.ts
import { deepEqual, equal, match } from "node:assert/strict";
import { test } from "node:test";
import { previewDocument } from "../../app/preview/renderer.server.js";
import { rowCopy } from "../../app/widgets/productContent";
import { flatRefs, updateRefs } from "../../app/widgets/refs.js";

const bag = { ref: "product", id: "gid://shopify/Product/1", handle: "classic-backpack", title: "Classic backpack", link: true } as const;

test("a picked product in a link field renders as its product link", async () => {
  const html = await previewDocument("benefit-checklist", { settings: { title_1: "Free returns", link_1: bag } });
  match(html, /href="\/products\/classic-backpack"/);
});

test("a changed handle changes the link", async () => {
  const { value } = updateRefs({ link_1: bag }, new Map([[bag.id, { handle: "backpack-2", title: "Backpack" }]]));
  const html = await previewDocument("benefit-checklist", { settings: { title_1: "Free returns", ...value } });
  match(html, /href="\/products\/backpack-2"/);
});

test("Custom data rows publish plain values", () => {
  const copy = rowCopy({ type: "benefit-checklist", s: { link_1: "/" } }, { content: { link_1: bag, products: [{ ...bag, link: undefined }] }, translations: {} });
  equal(copy.s.link_1, "/products/classic-backpack");
  deepEqual(copy.s.products, ["classic-backpack"]);
  deepEqual(flatRefs({ collection: { ref: "collection", id: "gid://shopify/Collection/2", handle: "summer" } }), { collection: "summer" });
});

test("a link to one variant opens that variant", async () => {
  const one = { ...bag, variant: "gid://shopify/ProductVariant/42", variantTitle: "2 / white" };
  equal(flatRefs({ link_1: one }).link_1, "/products/classic-backpack?variant=42");
  const html = await previewDocument("benefit-checklist", { settings: { title_1: "Free returns", link_1: one } });
  match(html, /href="\/products\/classic-backpack\?variant=42"/);
});
