/**
 * ELX Bundles: the template gallery (admin `/app/bundles`).
 *
 * "Proven" templates rebuild what won in our own A/B tests (EVIDENCE.md in the
 * research notes); every `proven` line names the industry only, never a brand,
 * and quotes the measured result as it was recorded. "Style" templates are
 * looks and offer types without their own test evidence.
 *
 * Products are always empty: the merchant picks them after choosing a template
 * (the admin fills sample products in for the gallery previews). No template
 * sets a countdown, a stock count or a "sold out" tier.
 */
import { BUNDLE_SCHEMA, type Bundle, type BundleDesign, type BundleKind, type Tier } from "./types";

export interface BundleTemplate {
  id: string;
  name: string;
  tagline: string;
  kind: BundleKind;
  group: "proven" | "style";
  /** Evidence lines (industry only, honest wording). Proven templates only. */
  proven?: string[];
  /** "Supplements, pet care, anything bought again". */
  bestFor: string;
  bundle: Bundle;
}

const DESIGN: BundleDesign = {
  layout: "cards",
  savingAs: "money",
  showUnitPrice: true,
  unitLabel: "each",
  showCompareAt: true,
  showImages: true,
  showTotal: true,
  addButton: "theme",
};

function base(kind: BundleKind, name: string, template: string, design: Partial<BundleDesign> = {}): Bundle {
  return {
    v: BUNDLE_SCHEMA,
    kind,
    name,
    template,
    target: { mode: "products", productIds: [], collectionIds: [] },
    rules: {
      // Tiers price any qualifying line; sets, boxes and BXGY only lines added through the widget.
      onlyViaWidget: kind !== "tiers",
      combinesWith: { order: true, product: false, shipping: true },
    },
    design: { ...DESIGN, ...(kind === "tiers" ? {} : { addButton: "own" as const }), ...design },
    copy: {},
  };
}

const tier = (id: string, qty: number, percent: number, title: string, extra: Partial<Tier> = {}): Tier => ({
  id,
  qty,
  deal: percent > 0 ? { type: "percent", value: percent } : { type: "none", value: 0 },
  title,
  ...extra,
});

export function bundleTemplates(): BundleTemplate[] {
  return [
    /* ---------------------------------------------------------------- proven */
    {
      id: "pack-cards",
      name: "Pack cards",
      tagline: "Every pack on its own card, with the price per item and the saving in money.",
      kind: "tiers",
      group: "proven",
      proven: [
        "+11.1% · Pack tiles with the price per item instead of a dropdown (pet health)",
        "Tier cards instead of a dropdown won 8 tests at 5 brands, up to +11.1% revenue per visitor",
        "Showing the saving as a minus amount beat “Save $X” twice (supplements, two markets)",
      ],
      bestFor: "Supplements, pet care, basics: anything people buy more than one of",
      bundle: {
        ...base("tiers", "Pack cards", "pack-cards"),
        copy: { heading: "Choose your pack" },
        tiers: [
          tier("t1", 1, 0, "1 pack", { subtitle: "{unit} each" }),
          tier("t2", 2, 10, "2 packs", { subtitle: "{unit} each", badge: "Most popular", preselect: true }),
          tier("t3", 3, 15, "3 packs", { subtitle: "{unit} each" }),
        ],
      },
    },
    {
      id: "savings-ladder",
      name: "Savings ladder",
      tagline: "Four packs, a small % badge on each and a total line above the buy button.",
      kind: "tiers",
      group: "proven",
      proven: [
        "Won twice with 4 packs, small % badges, price per pack and a total line above the button (supplements)",
        "+7.19% · A clearer quantity selector (supplements, 97.8% confidence)",
      ],
      bestFor: "Consumables sold in 1 to 4 packs",
      bundle: {
        ...base("tiers", "Savings ladder", "savings-ladder", { layout: "list", savingAs: "percent" }),
        copy: { heading: "Buying options" },
        tiers: [
          tier("t1", 1, 0, "1 pack", { subtitle: "{unit} per pack" }),
          tier("t2", 2, 3, "2 packs", { subtitle: "{unit} per pack" }),
          tier("t3", 3, 6, "3 packs", { subtitle: "{unit} per pack", preselect: true }),
          tier("t4", 4, 7.5, "4 packs", { subtitle: "{unit} per pack" }),
        ],
      },
    },
    {
      id: "step-up",
      name: "Small step up",
      tagline: "The middle pack is picked, and each bigger pack shows how little more it costs.",
      kind: "tiers",
      group: "proven",
      proven: [
        "+12.93% · Showing only the small price step up to the bigger size (fitness equipment)",
        "+4.20% · Middle option preselected, with what's inside each option (food & drink)",
      ],
      bestFor: "Sizes or pack counts where the bigger one is the better deal",
      bundle: {
        ...base("tiers", "Small step up", "step-up"),
        copy: { heading: "How many do you need?" },
        tiers: [
          tier("t1", 1, 0, "Starter", { subtitle: "1 item · {total}" }),
          tier("t2", 2, 10, "Duo", { subtitle: "2 items · {unit} each", preselect: true }),
          tier("t3", 4, 20, "Family", { subtitle: "4 items · {unit} each · you save {saved}" }),
        ],
      },
    },
    {
      id: "pick-more-box",
      name: "Pick-more box",
      tagline: "A build-your-own box whose button says how many are left to pick.",
      kind: "box",
      group: "proven",
      proven: [
        "+7.13% · Configurator button saying how many items are left to pick (food & drink)",
        "+1.60% · Contents spelled out and picked step by step (apparel basics)",
      ],
      bestFor: "Snacks, drinks, socks, samplers: anything people mix",
      bundle: {
        ...base("box", "Pick-more box", "pick-more-box", { layout: "grid", showUnitPrice: false }),
        copy: { heading: "Build your box", progress: "Pick {left} more", done: "Your box is ready" },
        box: {
          steps: [{ id: "s1", title: "Choose your favourites", productIds: [], min: 0, max: 0 }],
          tiers: [tier("b3", 3, 10, "Box of 3", { subtitle: "10% off everything" }), tier("b6", 6, 15, "Box of 6", { subtitle: "15% off everything", preselect: true })],
        },
      },
    },
    {
      id: "inline-set",
      name: "Complete the set",
      tagline: "This product and the pieces that go with it, right under the buy box, added in one click.",
      kind: "set",
      group: "proven",
      proven: [
        "+4.85% · Switch between the single items and the set on the product page (activewear)",
        "About +3% · A one-click “goes with it” right under the product (fitness equipment)",
        "Sets inline under the buy box won 6 tests at 5 brands (median about +1.5%); a pop-up step lost",
      ],
      bestFor: "Outfits, sets, product + accessory",
      bundle: {
        ...base("set", "Complete the set", "inline-set"),
        copy: { heading: "Complete the set", subheading: "Save {saved} when you buy them together" },
        items: [],
        deal: { type: "percent", value: 10 },
        tiers: [tier("set", 1, 10, "The set")],
      },
    },
    {
      id: "second-item",
      name: "Second one % off",
      tagline: "Buy one, get the second one at a discount: same product, any size or colour.",
      kind: "bxgy",
      group: "proven",
      proven: [
        "+2.78% · “Save X% when you buy two”, one click to add a second (apparel basics, re-test)",
        "The second-item offer won 3 tests at 2 brands (median +4.5%)",
      ],
      bestFor: "Clothing basics, refills, gifts",
      bundle: {
        ...base("bxgy", "Second one % off", "second-item", { layout: "list" }),
        copy: { heading: "Buy 2, save 20% on the second", done: "20% off your second one is on" },
        bxgy: { buy: { productIds: [], qty: 1 }, get: { productIds: [], qty: 1, deal: { type: "percent", value: 20 } }, repeat: true },
      },
    },
    {
      id: "gift-pack",
      name: "Gift with the big pack",
      tagline: "Pack cards where the largest pack comes with a free gift you choose.",
      kind: "tiers",
      group: "proven",
      proven: ["Free gifts at a goal won 7 tests at 4 brands (median +3.3%)", "+11.1% · Pack tiles with the price per item (pet health)"],
      bestFor: "Beauty, care, supplements with a sample or accessory to give",
      bundle: {
        ...base("tiers", "Gift with the big pack", "gift-pack"),
        copy: { heading: "Pick your bundle" },
        tiers: [
          tier("t1", 1, 0, "1 item", { subtitle: "{unit} each" }),
          tier("t2", 2, 10, "2 items", { subtitle: "{unit} each · save {saved}", preselect: true }),
          tier("t3", 3, 15, "3 items + gift", { subtitle: "{unit} each · free gift included", badge: "Best value" }),
        ],
      },
    },

    /* ----------------------------------------------------------------- style */
    {
      id: "compact-list",
      name: "Compact list",
      tagline: "A slim radio list that fits small buy boxes.",
      kind: "tiers",
      group: "style",
      bestFor: "Busy product pages and themes with a narrow buy box",
      bundle: {
        ...base("tiers", "Compact list", "compact-list", { layout: "compact", showImages: false, radius: 8 }),
        copy: { heading: "Buy more, save more" },
        tiers: [tier("t1", 1, 0, "1 item"), tier("t2", 2, 10, "2 items", { preselect: true }), tier("t3", 3, 15, "3 items")],
      },
    },
    {
      id: "grid-tiles",
      name: "Night tiles",
      tagline: "Square tiles on a dark card, bold and simple.",
      kind: "tiers",
      group: "style",
      bestFor: "Dark themes, tech, sports",
      bundle: {
        ...base("tiers", "Night tiles", "grid-tiles", {
          layout: "grid",
          background: "#111418",
          cardBackground: "#1b2027",
          selectedBackground: "#232a33",
          text: "#f2f4f7",
          border: "#2e3640",
          accent: "#7cc4ff",
          radius: 14,
        }),
        copy: { heading: "Stock up" },
        tiers: [tier("t1", 1, 0, "Single"), tier("t2", 2, 10, "Double", { preselect: true }), tier("t3", 3, 15, "Triple")],
      },
    },
    {
      id: "free-shipping-packs",
      name: "Free shipping packs",
      tagline: "Bigger packs ship free, shown as a quiet note on the card.",
      kind: "tiers",
      group: "style",
      bestFor: "Low-priced products under your free-shipping goal",
      bundle: {
        ...base("tiers", "Free shipping packs", "free-shipping-packs", { layout: "list", accent: "#29845a" }),
        copy: { heading: "Choose a pack" },
        tiers: [
          tier("t1", 1, 0, "1 item", { subtitle: "{unit} each" }),
          tier("t2", 2, 5, "2 items", { subtitle: "Free shipping", freeShipping: true, preselect: true }),
          tier("t3", 3, 10, "3 items", { subtitle: "Free shipping", freeShipping: true }),
        ],
      },
    },
    {
      id: "bogo",
      name: "Buy 2, get 1 free",
      tagline: "The classic: every third one is free, again and again.",
      kind: "bxgy",
      group: "style",
      bestFor: "Socks, snacks, cosmetics: low-cost items",
      bundle: {
        ...base("bxgy", "Buy 2, get 1 free", "bogo", { layout: "cards", savingAs: "percent" }),
        copy: { heading: "Buy 2, get 1 free", done: "Your free one is in the cart" },
        bxgy: { buy: { productIds: [], qty: 2 }, get: { productIds: [], qty: 1, deal: { type: "percent", value: 100 } }, repeat: true },
      },
    },
    {
      id: "fbt",
      name: "Frequently bought together",
      tagline: "Ticked boxes the shopper can untick, with one total and one button.",
      kind: "set",
      group: "style",
      bestFor: "Products with obvious companions (refills, cases, care)",
      bundle: {
        ...base("set", "Frequently bought together", "fbt", { layout: "list", showUnitPrice: false }),
        copy: { heading: "Frequently bought together" },
        items: [],
        deal: { type: "percent", value: 5 },
        tiers: [tier("set", 1, 5, "Together")],
      },
    },
    {
      id: "mix-match",
      name: "Mix & match sizes",
      tagline: "A box with three sizes: the more you pick, the more everything costs less.",
      kind: "box",
      group: "style",
      bestFor: "Collections of similar products (flavours, scents, colours)",
      bundle: {
        ...base("box", "Mix & match sizes", "mix-match", { layout: "grid", radius: 16, accent: "#8051ff" }),
        copy: { heading: "Mix & match", progress: "Add {left} more to save", done: "Best price unlocked" },
        box: {
          steps: [{ id: "s1", title: "Pick any", productIds: [], min: 0, max: 0 }],
          tiers: [tier("b3", 3, 5, "3 items"), tier("b6", 6, 10, "6 items"), tier("b9", 9, 15, "9 items", { preselect: true })],
        },
      },
    },
  ];
}

export function bundleTemplate(id: string): BundleTemplate | undefined {
  return bundleTemplates().find((template) => template.id === id);
}
