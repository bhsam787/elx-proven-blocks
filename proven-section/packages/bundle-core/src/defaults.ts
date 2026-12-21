/**
 * Starting points for a new bundle, one per engine. Evidence (our winning
 * tests + market research): tier cards (not a dropdown), the honest larger
 * pack preselected, saving shown as money, unit price on, total above the
 * add-to-cart, badges small. No made-up scarcity or counts.
 */
import { BUNDLE_SCHEMA } from "./types";
import type { Bundle, BundleDesign, BundleKind, Tier } from "./types";

export const DEFAULT_DESIGN: BundleDesign = {
  layout: "cards",
  radius: 12,
  savingAs: "money",
  showUnitPrice: true,
  unitLabel: "each",
  showCompareAt: true,
  showImages: true,
  showTotal: true,
  addButton: "theme",
};

const tier = (id: string, qty: number, percent: number, title: string, extra: Partial<Tier> = {}): Tier => ({
  id,
  qty,
  deal: percent > 0 ? { type: "percent", value: percent } : { type: "none", value: 0 },
  title,
  ...extra,
});

export function defaultBundle(kind: BundleKind): Bundle {
  const base = {
    v: BUNDLE_SCHEMA,
    kind,
    target: { mode: "products" as const, productIds: [], collectionIds: [] },
    rules: {
      onlyViaWidget: kind === "set" || kind === "box",
      combinesWith: { order: true, product: false, shipping: true },
    },
    design: { ...DEFAULT_DESIGN },
  };
  switch (kind) {
    case "tiers":
      return {
        ...base,
        name: "Quantity breaks",
        tiers: [
          tier("t1", 1, 0, "Single", { subtitle: "Standard price" }),
          tier("t2", 2, 10, "Buy 2", { subtitle: "You save {saved}", badge: "Most popular", preselect: true }),
          tier("t3", 3, 15, "Buy 3", { subtitle: "You save {saved}", badge: "Best value" }),
        ],
        copy: { heading: "Buy more, save more" },
      };
    case "set":
      return {
        ...base,
        name: "Complete the set",
        items: [],
        // The set's deal: one tier (qty 1 = one full set). `Bundle.deal` also works and wins.
        tiers: [tier("set", 1, 10, "The set")],
        copy: { heading: "Complete the set", subheading: "Save {saved} when you buy them together" },
        design: { ...base.design, layout: "list", addButton: "own", buttonLabel: "Add set to cart" },
      };
    case "bxgy":
      return {
        ...base,
        name: "Buy 2, get 1 free",
        bxgy: {
          buy: { productIds: [], qty: 2 },
          get: { productIds: [], qty: 1, deal: { type: "percent", value: 100 } },
          repeat: true,
        },
        copy: { heading: "Buy 2, get 1 free", progress: "Add {left} more to get one free", done: "You unlocked a free item" },
      };
    case "box":
      return {
        ...base,
        name: "Build your own box",
        box: {
          steps: [{ id: "s1", title: "Pick your items", productIds: [], min: 0, max: 0 }],
          tiers: [
            tier("b3", 3, 10, "Box of 3"),
            tier("b6", 6, 15, "Box of 6", { preselect: true, badge: "Best value" }),
          ],
        },
        copy: { heading: "Build your box", progress: "Pick {left} more", done: "Your box is ready" },
        design: { ...base.design, layout: "grid", addButton: "own", buttonLabel: "Add box to cart" },
      };
  }
}
