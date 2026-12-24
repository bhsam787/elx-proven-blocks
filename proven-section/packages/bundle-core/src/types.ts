/**
 * ELX Bundles: the shared contract.
 *
 * One `Bundle` (admin + DB, `Bundle.draft` / `Bundle.published` JSON) is
 * compiled two ways:
 *  - `CompiledBundle` for the storefront block (app-data metafield
 *    `proven.bundles`, like `proven.widgets`): what to show and the prices;
 *  - `FnBundle` for the discount Function (metafield `$app:bundles/config` on
 *    the shop's one automatic app discount "ELX Bundles"): only what is needed
 *    to price a cart.
 * Both use `evaluate()` (evaluate.ts), so the price on the page is the price
 * at checkout.
 *
 * Money: integers in the shop currency's minor units (cents). The Function
 * converts fixed amounts with `presentmentCurrencyRate`.
 * Product / variant ids: numeric strings ("8123456789"), not GIDs.
 *
 * Pure TS, no DOM, no Node: shared by admin, storefront and the Function.
 */

export const BUNDLE_SCHEMA = 1;

/** The four engines. Every offer type in the gallery maps onto one of them. */
export type BundleKind =
  /** Quantity breaks: 1 / 2 / 3-pack of one product (or any qualifying product). */
  | "tiers"
  /** A fixed set ("Complete the set", frequently bought together): these products together. */
  | "set"
  /** Buy X get Y (BOGO, 2nd item % off, free gift with purchase). */
  | "bxgy"
  /** Build your own box: pick N from steps; the price depends on how many. */
  | "box";

export type BundleStatus = "draft" | "active" | "paused" | "scheduled";

/** What a tier / set / box saves. "price": the bundle costs exactly `value` (minor units). */
export interface Deal {
  type: "percent" | "amount" | "price" | "none";
  /** percent: 0–100; amount / price: minor units for the whole bundle. */
  value: number;
}

export interface ImageRef {
  url: string;
  alt?: string;
  width?: number;
  height?: number;
}

/** A gift added (free) when a tier is chosen / a threshold is reached. */
export interface Gift {
  productId: string;
  variantId: string;
  /** Shown name and image (filled by the admin picker). */
  title?: string;
  image?: ImageRef;
}

/** One card of a "tiers" bundle (or a size step of a "box"). */
export interface Tier {
  id: string;
  /** Units of the product (tiers) or number of picked items (box). */
  qty: number;
  deal: Deal;
  /** "Single", "Duo", "Family pack". Tokens: {qty} {saved} {percent} {unit} {total}. */
  title: string;
  subtitle?: string;
  /** "Most popular", "Best value". Shown small; evidence says keep badges secondary. */
  badge?: string;
  image?: ImageRef;
  /** The honest default choice (one per bundle). */
  preselect?: boolean;
  gift?: Gift;
  freeShipping?: boolean;
}

/** A product of a "set" bundle, or the buy / get side of "bxgy". */
export interface BundleItem {
  id: string;
  productId: string;
  /** Allowed variants; empty = all variants of the product. */
  variantIds?: string[];
  /** Units of this product in the set. */
  qty: number;
  /** The shopper can untick it (frequently-bought-together style); the deal needs all required items. */
  optional?: boolean;
  /** Cached for the admin + preview. */
  title?: string;
  image?: ImageRef;
  handle?: string;
}

export interface BoxStep {
  id: string;
  title: string;
  /** Products to pick from in this step. */
  productIds: string[];
  /** Picks needed in this step (0 = optional). */
  min: number;
  /** Max picks in this step (0 = no limit). */
  max: number;
}

export interface BxgyRule {
  /** Products that count as "buy" (empty = the trigger product of the page). */
  buy: { productIds: string[]; qty: number };
  /** Products that get the deal (empty = same as buy). */
  get: { productIds: string[]; qty: number; deal: Deal };
  /** Repeat for every full buy+get group in the cart (Buy 2 get 1, 4 get 2…). */
  repeat: boolean;
}

/** Where the block shows and which products a "tiers" bundle applies to. */
export interface BundleTarget {
  /** "products": productIds; "collections": products in collectionIds; "all": every product. */
  mode: "products" | "collections" | "all";
  productIds: string[];
  collectionIds: string[];
  /**
   * Product ids resolved from collectionIds at publish time (the Function
   * can't read collections without an extra query per line).
   */
  resolvedProductIds?: string[];
}

export interface BundleRules {
  /** Only lines added through the widget get the deal (line attribute `_elx_b`). Default false for tiers, true for set/box. */
  onlyViaWidget: boolean;
  /** Combines with other order / product / shipping discounts (Shopify combinesWith). */
  combinesWith: { order: boolean; product: boolean; shipping: boolean };
  /** The discount's name in the cart and at checkout; blank = the widget heading. */
  discountName?: string;
  /** ISO dates; empty = always. */
  startsAt?: string;
  endsAt?: string;
}

/** Per-part styles: values are plain strings, numbers or booleans (see app/widgets/design.ts). */
export interface BundleStyle {
  root?: Record<string, unknown>;
  parts?: Record<string, Record<string, unknown>>;
}

/** The look of the widget. Blank = theme-like default. */
export interface BundleDesign {
  layout: "cards" | "list" | "grid" | "compact";
  accent?: string;
  text?: string;
  background?: string;
  cardBackground?: string;
  selectedBackground?: string;
  border?: string;
  radius?: number;
  /** Saving shown as money ("−$12") or percent ("Save 20%"). Evidence: money won. */
  savingAs: "money" | "percent";
  showUnitPrice: boolean;
  /** "per item", "per pair", "per portion" (evidence: unit price won). */
  unitLabel?: string;
  showCompareAt: boolean;
  showImages: boolean;
  /** Total line above the add-to-cart. */
  showTotal: boolean;
  /**
   * The theme's own Add to cart button adds the bundle (default; on a set or Buy X get Y the shopper
   * then chooses "just this item" or the offer), or the widget shows its own. A box always has its own.
   */
  addButton: "theme" | "own";
  /** The merchant chose "own" themselves: sets and Buy X get Y saved before 2026-12-24 all said "own" without a choice. */
  ownPicked?: boolean;
  buttonLabel?: string;
  /** Scoped to [data-elx-bundle="CODE"]. */
  customCss?: string;
  /**
   * The Design tab's per-part styles (like a section's `__design`): `root` = the
   * whole bundle, `parts` keyed by `.elx-bd__x` class, `m` = phone overrides.
   * Compiled to CSS by the app (before the custom CSS) and never sent as is.
   */
  style?: BundleStyle;
  /**
   * Added by the storefront work (optional, default off): on tiers bigger than
   * the chosen one, show the small step up ("+$8 for 3") instead of their
   * saving (evidence A14 +12.9%, A9).
   */
  showUpgrade?: boolean;
}

/** Copy outside the tiers. Tokens as in Tier.title. */
export interface BundleCopy {
  heading?: string;
  subheading?: string;
  /** Box: "Pick {left} more". */
  progress?: string;
  /** Shown once the deal is reached (box / bxgy). */
  done?: string;
  /** Translations only: the button label and unit word in that language (design.buttonLabel / unitLabel). */
  button?: string;
  unit?: string;
  /** Set / Buy X get Y with the theme's button: the words for the page's product alone, and for the offer. */
  single?: string;
  full?: string;
}

/** A/B test of offers (holdout = shoppers who don't see the bundle). */
export interface BundleTest {
  status: "off" | "running" | "ended";
  /** Variants other than the main one (each a partial Bundle: tiers / items / deal / design / copy). */
  variants: { id: string; name: string; share: number; patch: Partial<Pick<Bundle, "tiers" | "items" | "deal" | "bxgy" | "box" | "design" | "copy">> }[];
  /** % of shoppers who see no bundle (0 = no holdout). */
  holdout: number;
  startedAt?: string;
  /** Ended with a choice: the version every shopper gets now ("main" or a variant id, already merged into the bundle). */
  winner?: string;
}

export interface Bundle {
  v: number;
  kind: BundleKind;
  /** Admin name. */
  name: string;
  target: BundleTarget;
  tiers?: Tier[];
  items?: BundleItem[];
  /** Added (engine): the deal of a "set" bundle (all required items together). */
  deal?: Deal;
  bxgy?: BxgyRule;
  box?: { steps: BoxStep[]; tiers: Tier[] };
  /** Optional add-ons (checkbox upsells) shown with any kind. */
  addons?: BundleItem[];
  rules: BundleRules;
  design: BundleDesign;
  copy: BundleCopy;
  /** locale -> partial copy (tier titles by tier id under `tiers`). */
  translations?: Record<string, { copy?: BundleCopy; tiers?: Record<string, Partial<Pick<Tier, "title" | "subtitle" | "badge">>> }>;
  test?: BundleTest;
  /** Proven template it started from. */
  template?: string;
}

/* ------------------------------------------------------------------ */
/* Storefront: metafield `proven.bundles` (app data). */

export interface CompiledBundle extends Omit<Bundle, "test" | "translations"> {
  code: string;
  /** Only the current locale's copy is picked in Liquid: `l[iso] | default: …`. */
  l?: Bundle["translations"];
  /** Running test: the block picks a variant per visitor (sticky, by cookie). */
  t?: { holdout: number; variants: { id: string; share: number; patch: BundleTest["variants"][number]["patch"] }[] };
  /**
   * Added by the storefront work: product id -> handle for every product the
   * bundle refers to (set items, add-ons, gifts, bxgy get side, box steps).
   * The block loads them with `all_products[handle]` (first 20) and the widget
   * fetches the rest from `/products/<handle>.js`. Filled by the compiler.
   */
  handles?: Record<string, string>;
}

export interface CompiledBundles {
  v: number;
  /** code -> bundle. */
  bundles: Record<string, CompiledBundle>;
  /** product id -> codes shown on that product page automatically (by target), in priority order. */
  byProduct: Record<string, string[]>;
  /** Codes for "all products". */
  all: string[];
}

/* ------------------------------------------------------------------ */
/* Discount Function: metafield `$app:bundles` / `config` on the discount. */

/** A deal in the Function config. t: p = percent, a = amount, x = exact price, n = none. */
export interface FnDeal {
  t: "p" | "a" | "x" | "n";
  v: number;
}

export interface FnBundle {
  /** Bundle code (matches the `_elx_b` line attribute). */
  c: string;
  k: BundleKind;
  /** Only lines carrying `_elx_b` = c (and, for tests, `_elx_v`). */
  w: boolean;
  /** Qualifying product ids (tiers: target; set: items; box: all step products). */
  p: string[];
  /** Added (engine): any product qualifies (tiers target "all"); `p` is then empty. */
  a?: boolean;
  /** Tiers (tiers / box): qty -> deal, ascending; gift variant id. */
  q?: { n: number; d: FnDeal; g?: string; s?: boolean }[];
  /** Set items: product id -> qty (required only). */
  i?: { p: string; n: number }[];
  /** Set deal. */
  d?: FnDeal;
  /** bxgy. */
  x?: { bp: string[]; bn: number; gp: string[]; gn: number; d: FnDeal; r: boolean };
  /** ISO dates. */
  from?: string;
  to?: string;
  /** Test variants: variant id -> overrides of q / d / x / i. */
  tv?: Record<string, Partial<Pick<FnBundle, "q" | "d" | "x" | "i">>>;
  /** Discount message at checkout ("Bundle · Duo −20%"). */
  m: string;
}

export interface FnConfig {
  v: number;
  b: FnBundle[];
  /** Section offers (store sections whose saving the same discount applies), newest widget first. */
  o?: FnOffer[];
}

/**
 * Free gift progress (k "gift"): 100% off ONE unit of a line of product `p`
 * that carries `_gift` (and `_elx_s` = c, when present) while the cart's other
 * lines reach `t` (minor units of the shop currency, × presentment rate).
 */
export interface FnGiftOffer {
  k: "gift";
  c: string;
  t: number;
  p: string;
  m: string;
}

/**
 * Second-item offer (k "second"), only in carts whose attribute `_elx_s` lists
 * c (set by the section when it runs), per cart line with quantity ≥ 2:
 *  - "s" (percent_second): v % off every second unit (floor(qty / 2) units);
 *  - "b" (percent_both): v % off every unit;
 *  - "a" (amount): v minor units (shop currency, × rate) off per pair, at most the pair's price.
 * `p`: product ids it covers (the section's tag, resolved); absent = every product.
 */
export interface FnSecondOffer {
  k: "second";
  c: string;
  ty: "s" | "b" | "a";
  v: number;
  p?: string[];
  m: string;
}

export type FnOffer = FnGiftOffer | FnSecondOffer;

/** Line property (gift line) and cart attribute (offers seen) with section codes. */
export const ATTR_SECTION = "_elx_s";

/* ------------------------------------------------------------------ */
/* Cart line attributes written by the widget (hidden: leading underscore). */

export const ATTR_BUNDLE = "_elx_b"; // bundle code
export const ATTR_VARIANT = "_elx_v"; // test variant id ("main" when none)
export const ATTR_GROUP = "_elx_g"; // one id per added bundle instance (set / box), so two boxes price separately
export const ATTR_GIFT = "_elx_gift"; // "1" on a gift line

/* ------------------------------------------------------------------ */
/* evaluate(): one pricing engine for the Function, the widget and the admin simulator. */

export interface EvalLine {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  /** Unit price, minor units (presentment). */
  unitPrice: number;
  attrs: Partial<Record<typeof ATTR_BUNDLE | typeof ATTR_VARIANT | typeof ATTR_GROUP | typeof ATTR_GIFT, string>>;
}

export interface EvalDiscount {
  bundle: string;
  /** Lines and how many units of each get the discount. */
  targets: { lineId: string; quantity: number }[];
  /** Percent of those units, or a fixed amount spread over them (minor units, presentment). */
  value: { percent: number } | { amount: number };
  message: string;
  /** Free shipping unlocked by this bundle. */
  freeShipping?: boolean;
}
