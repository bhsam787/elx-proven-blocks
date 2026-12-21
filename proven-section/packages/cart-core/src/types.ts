/**
 * ELX Cart Drawer: design model (the contract every part shares).
 *
 * One `CartDesign` describes a complete slide-out cart: drawer tokens and
 * behavior, a header, a scrolling body, a sticky footer and an empty state,
 * each an ordered list of blocks. The same document is the editor state
 * (Prisma `CartDrawer.draft`) and, after `compileCart()`, the storefront
 * payload (app-data metafield `proven.cart`).
 *
 * Rules:
 * - Texts may hold tokens, replaced at render time: {count} {subtotal}
 *   {total} {savings} {remaining} {goal} {amount} {time} {title}.
 * - Money amounts the merchant types (thresholds, prices) are in the shop's
 *   currency, minor units (cents). The storefront converts with
 *   `Shopify.currency.rate` and formats with the shop's money format.
 * - Every translatable text has a key `"<blockId>.<field>"` (items in lists:
 *   `"<blockId>.<listField>.<itemId>.<field>"`, header: `"header.<field>"`).
 *   See translations.ts.
 * - Optional style fields left unset mean "use the drawer tokens".
 */

export const CART_SCHEMA = 1;

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** CSS color string (hex, rgb[a]) or "" for "inherit / none". */
export type Color = string;

export interface ImageRef {
  url: string;
  alt?: string;
  /** Shopify file GID when picked from Files. */
  fileId?: string;
}

export type FontKey = "theme" | "sans" | "serif" | "rounded" | "mono" | "display";

export interface TextStyle {
  size?: number;
  weight?: 400 | 500 | 600 | 700 | 800;
  color?: Color;
  transform?: "none" | "uppercase";
  letterSpacing?: number;
  italic?: boolean;
  underline?: boolean;
  font?: FontKey;
  align?: "left" | "center" | "right";
  /** Multiple of the font size. */
  lineHeight?: number;
}

/** One number for all sides, or [top, right, bottom, left]. */
export type Spacing = number | [number, number, number, number];

export interface BoxStyle {
  background?: Color;
  /** CSS gradient, wins over background. */
  gradient?: string;
  padding?: Spacing;
  /** Outer spacing inside the drawer column. */
  margin?: Spacing;
  radius?: number;
  borderWidth?: number;
  borderColor?: Color;
  /** Draws only the bottom border (list-style separators). */
  borderBottomOnly?: boolean;
  shadow?: "none" | "soft" | "medium" | "strong";
}

/** A product the merchant picked in the admin (snapshot for the editor). */
export interface ProductRef {
  /** Product GID. */
  id: string;
  handle: string;
  title: string;
  image?: string;
  /** Variant GID; unset = first available variant. */
  variantId?: string;
  /** Snapshot price, minor units, shop currency (editor display only). */
  price?: number;
}

export interface CollectionRef {
  id: string;
  handle: string;
  title: string;
}

export type IconName =
  | "truck"
  | "gift"
  | "percent"
  | "star"
  | "heart"
  | "shield"
  | "lock"
  | "return"
  | "clock"
  | "leaf"
  | "check"
  | "bolt"
  | "box"
  | "tag"
  | "card"
  | "chat"
  | "info"
  | "sparkle"
  | "fire"
  | "bag"
  | "cart"
  | "trash"
  | "plus"
  | "minus"
  | "close"
  | "arrow-right"
  | "chevron-down"
  | "globe"
  | "medal"
  | "none";

/** Which shoppers see a block. */
export interface Visibility {
  device?: "all" | "mobile" | "desktop";
  /** Only when the cart subtotal (shop currency, minor units) is in range. */
  minSubtotal?: number;
  maxSubtotal?: number;
}

// ---------------------------------------------------------------------------
// Drawer-wide settings
// ---------------------------------------------------------------------------

export interface Tokens {
  font: FontKey;
  /** Used when font is "display" or for a custom stack. */
  fontCustom?: string;
  headingFont?: FontKey;
  /** Custom stack for headings (wins over headingFont). */
  headingFontCustom?: string;
  /** Base text size, px (13–18). */
  baseSize: number;
  text: Color;
  muted: Color;
  background: Color;
  /** Cards, upsell rows, footer panel. */
  surface: Color;
  border: Color;
  /** Primary buttons, progress fill, links. */
  accent: Color;
  accentText: Color;
  sale: Color;
  success: Color;
  /** Cards and panels. */
  radius: number;
  buttonRadius: number;
  imageRadius: number;
  /** Background behind product images. */
  imageBackground: Color;
  density: "compact" | "comfortable" | "airy";
}

export interface Behavior {
  side: "right" | "left";
  /** On phones (<750px): slide from the side, a bottom sheet, or full screen. */
  mobile: "side" | "bottom" | "full";
  /** Desktop drawer width, px (340–600). */
  width: number;
  overlay: Color;
  overlayBlur: number;
  animation: "slide" | "fade" | "none";
  closeOnOverlay: boolean;
  /** Open our drawer after any add to cart on the page. */
  openOnAdd: boolean;
  /** Clicking the theme's cart icon opens our drawer instead of the theme's cart. */
  takeoverIcon: boolean;
  /** Extra CSS selector(s) for the theme's cart button. */
  cartSelector?: string;
  /** Hide the theme's own cart drawer / notification popup. */
  hideThemeDrawer: boolean;
  /** Checkout button target. */
  checkoutTarget: "checkout" | "cart";
  /**
   * What an add to cart shows. "drawer" (default) opens the drawer.
   * "popup": a centred "Added" dialog on desktop (item row + 2 CTAs:
   * checkout / view cart; won +11.6% in our tests). Phones use the drawer
   * (or the bottom sheet). "none": only the cart count updates.
   */
  addMode?: "drawer" | "popup" | "none";
  /** Roll the total in the checkout button to its new value on change. */
  animateTotal?: boolean;
}

export interface Header {
  title: string;
  /** How the item count is shown next to the title. */
  count: "none" | "brackets" | "pill" | "text";
  /** Used when count is "text", e.g. "{count} items". */
  countText?: string;
  close: "plain" | "circle" | "square" | "text";
  closeText?: string;
  align: "left" | "center";
  divider: boolean;
  box?: BoxStyle;
  titleStyle?: TextStyle;
  /** Optional sub line under the title (e.g. "Free returns for 30 days"). */
  subtitle?: string;
  subtitleStyle?: TextStyle;
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

export interface BlockBase {
  id: string;
  hidden?: boolean;
  /** Layer name shown in the editor (defaults to the block label). */
  name?: string;
  box?: BoxStyle;
  visibility?: Visibility;
}

/** Promo / message strip. */
export interface AnnouncementBlock extends BlockBase {
  type: "announcement";
  items: { id: string; text: string; icon?: IconName }[];
  mode: "still" | "rotate" | "ticker";
  /** Seconds per message (rotate) or speed (ticker). */
  speed?: number;
  style?: TextStyle;
}

export interface RewardGoal {
  id: string;
  /** Threshold, shop currency minor units. */
  amount: number;
  /** Short label under the milestone, e.g. "Free shipping". */
  label: string;
  icon: IconName;
  /** What reaching it means. "gift" auto-adds `gift` when autoAdd is on. */
  reward: "shipping" | "gift" | "discount" | "none";
  /** @deprecated single gift; use `gifts`. Still read for old designs. */
  gift?: ProductRef;
  /** Gift products of this tier (reward "gift"). The shopper picks from them. */
  gifts?: ProductRef[];
  /** Per-market / currency / language thresholds, minor units, e.g. { "de": 5999, "CHF": 8000, "default": 8000 }. Keys: language ISO, market handle or currency code. Wins over `amount`. */
  amounts?: Record<string, number>;
  /** Before this goal is reached. Token {remaining}. Falls back to the block's progressText. */
  neededText?: string;
  /** Once reached; when more goals remain it prefixes the next goal's neededText. */
  unlockedText?: string;
}

/** Free-shipping / tiered rewards progress bar. */
export interface RewardsBlock extends BlockBase {
  type: "rewards";
  look: "bar" | "milestones" | "steps";
  goals: RewardGoal[];
  /** Before the next goal. Tokens: {remaining} {goal}. */
  progressText: string;
  /** All goals reached. */
  doneText: string;
  /** Small print under the bar, e.g. "Shipping within Germany: €4.90". */
  note?: string;
  basis: "subtotal" | "total";
  /**
   * Add a tier's gift automatically when it unlocks, only for single-variant
   * gifts (multi-variant gifts stay in the picker). If the shopper removes an
   * auto-added gift, show the picker instead of re-adding it (remembered per cart).
   * Gifts are removed again when the cart drops below their tier.
   */
  autoAdd: boolean;
  /** Keep gifts of lower tiers when a higher tier unlocks (else only the highest tier's gift stays). */
  stackGifts?: boolean;
  /** More than one gift from the same tier. */
  multipleGifts?: boolean;
  /** Heading of the gift picker under the bar ("Choose your free gift"). "" hides the picker. */
  giftsHeading?: string;
  /** Gift card button label. */
  giftButton?: string;
  /** Shown instead of the gift price, e.g. "FREE". */
  giftPriceLabel?: string;
  showLabels: boolean;
  barHeight?: number;
  barColor?: Color;
  trackColor?: Color;
  iconStyle?: "filled" | "outline" | "plain";
  textStyle?: TextStyle;
}

/** "Choose your free gift". Free price needs a merchant discount; the editor says so. */
export interface GiftBlock extends BlockBase {
  type: "gift";
  title: string;
  /** Unlocks at, shop currency minor units (0 = always). */
  minAmount: number;
  lockedText?: string;
  products: ProductRef[];
  buttonLabel: string;
  /** Shown instead of the price, e.g. "FREE". */
  priceLabel?: string;
  /** Only one gift may be in the cart at a time. */
  single: boolean;
  layout: "list" | "carousel";
  titleStyle?: TextStyle;
  buttonColor?: Color;
  buttonText?: Color;
}

/** The cart lines. */
export interface ItemsBlock extends BlockBase {
  type: "items";
  imageSize: number;
  imageRatio?: number;
  showVendor: boolean;
  showVariant: boolean;
  /** Line item properties (engraving, bundle info). */
  showProperties: boolean;
  showCompareAt: boolean;
  /** Badge text, token {amount}; "" hides it. */
  savingsBadge: string;
  showUnitPrice: boolean;
  qty: "stepper" | "pill" | "boxed" | "minimal";
  remove: "trash" | "x" | "text" | "none";
  removeText?: string;
  pricePosition: "right" | "below";
  divider: boolean;
  /** Per-line "Subscribe and save" switch (only lines with selling plans). */
  subscribe: { enabled: boolean; text: string };
  titleStyle?: TextStyle;
  variantStyle?: TextStyle;
  priceStyle?: TextStyle;
  vendorStyle?: TextStyle;
  badgeBackground?: Color;
  badgeText?: Color;
  /** Honest low-stock flag when the variant's real inventory is at or below this (0/unset = off). */
  lowStockAt?: number;
  /** Token {qty}. */
  lowStockText?: string;
  /** Small green pill per line, e.g. "In stock · ships today". "" hides it. */
  linePill?: string;
}

/** Recommended products. */
export interface UpsellBlock extends BlockBase {
  type: "upsell";
  title: string;
  source: "recommendations" | "collection" | "products";
  intent?: "related" | "complementary";
  collection?: CollectionRef;
  products: ProductRef[];
  limit: number;
  layout: "carousel" | "list" | "grid";
  card: "row" | "stack";
  /** Variant select on cards with several variants. */
  variantPicker: boolean;
  /** Skip products already in the cart. */
  hideInCart: boolean;
  button: "text" | "plus" | "bag" | "arrow";
  buttonLabel: string;
  arrows: boolean;
  showCompareAt: boolean;
  titleStyle?: TextStyle;
  cardBackground?: Color;
  buttonColor?: Color;
  buttonText?: Color;
}

/** One-click extra: gift wrap, shipping protection, priority handling… */
export interface AddonBlock extends BlockBase {
  type: "addon";
  product?: ProductRef;
  title: string;
  text?: string;
  icon?: IconName;
  image?: ImageRef;
  control: "toggle" | "checkbox" | "button";
  /** Pre-checked for new carts (only with a clear label; off by default). */
  defaultOn: boolean;
  /** Shown price, e.g. "+{amount}" (from the product). */
  priceText?: string;
  accent?: Color;
}

export interface DiscountBlock extends BlockBase {
  type: "discount";
  look: "field" | "collapsed" | "inline";
  label: string;
  placeholder: string;
  buttonLabel: string;
  /** Shown when the code is not valid for this cart. */
  errorText: string;
  /** Applied codes as removable chips. */
  showApplied: boolean;
  buttonColor?: Color;
  buttonText?: Color;
}

export interface NoteBlock extends BlockBase {
  type: "note";
  label: string;
  placeholder: string;
  collapsed: boolean;
}

export interface SavingsBlock extends BlockBase {
  type: "savings";
  /** Token {amount}. Hidden when there are no savings. */
  text: string;
  /** Count compare-at savings, not only discounts. */
  includeCompareAt: boolean;
  style?: TextStyle;
  amountColor?: Color;
}

export interface TotalsBlock extends BlockBase {
  type: "totals";
  showSubtotal: boolean;
  subtotalLabel: string;
  showDiscounts: boolean;
  discountsLabel: string;
  /** Free text row, e.g. "Shipping" / "Free from €50". "" hides it. */
  shippingLabel: string;
  shippingText: string;
  /** Shown instead of shippingText once the rewards "shipping" goal is reached (success colour). */
  shippingDoneText?: string;
  showTotal: boolean;
  totalLabel: string;
  /** Small print, e.g. "Taxes and shipping calculated at checkout". */
  taxNote: string;
  labelStyle?: TextStyle;
  valueStyle?: TextStyle;
}

export interface CheckoutBlock extends BlockBase {
  type: "checkout";
  /** Token {total}. */
  label: string;
  /** Where the total sits: in the label, on the right, or nowhere. */
  totalPosition: "none" | "label" | "right";
  icon: IconName;
  height: number;
  background?: Color;
  color?: Color;
  radius?: number;
  style?: TextStyle;
  /** Secondary link under the button. "" hides it. */
  continueLabel: string;
  /** Small savings chip inside the button, token {amount}; hidden without savings. */
  savingsChip?: string;
  /** Show a "View cart" link. "" hides it. */
  viewCartLabel: string;
}

/** Shopify's express buttons (Shop Pay, PayPal, Apple Pay…) when the store has them. */
export interface ExpressBlock extends BlockBase {
  type: "express";
  dividerText?: string;
}

export interface PaymentsBlock extends BlockBase {
  type: "payments";
  /** "auto" = the store's enabled payment types. */
  source: "auto" | "custom";
  custom: string[];
  size: number;
  align: "left" | "center" | "right";
  grayscale: boolean;
}

export interface TrustBlock extends BlockBase {
  type: "trust";
  items: { id: string; icon: IconName; title: string; text?: string }[];
  layout: "row" | "columns" | "list" | "inline";
  dividers: boolean;
  iconColor?: Color;
  titleStyle?: TextStyle;
  textStyle?: TextStyle;
}

export interface BannerBlock extends BlockBase {
  type: "banner";
  title: string;
  text?: string;
  image?: ImageRef;
  imagePosition: "right" | "left" | "background" | "none";
  link?: string;
  cta?: string;
  titleStyle?: TextStyle;
  textStyle?: TextStyle;
}

/** Info row with a link or a popover, e.g. "EU warranty notice · View". */
export interface NoticeBlock extends BlockBase {
  type: "notice";
  icon: IconName;
  text: string;
  linkLabel?: string;
  link?: string;
  /** Opens as a popover inside the drawer when set (instead of a link). */
  popover?: string;
}

export interface CountdownBlock extends BlockBase {
  type: "countdown";
  /** "reserve": a per-visit timer (minutes); "deadline": a fixed date. */
  mode: "reserve" | "deadline";
  minutes: number;
  endsAt?: string;
  /** Token {time}. */
  text: string;
  endedText: string;
  icon: IconName;
  style?: TextStyle;
}

export interface TextBlock extends BlockBase {
  type: "text";
  text: string;
  variant: "heading" | "body" | "small";
  style?: TextStyle;
}

export interface ImageBlock extends BlockBase {
  type: "image";
  image?: ImageRef;
  ratio?: number;
  link?: string;
}

export interface ButtonBlock extends BlockBase {
  type: "button";
  label: string;
  action: "link" | "close" | "checkout" | "cart";
  link?: string;
  variant: "filled" | "outline" | "text";
  background?: Color;
  color?: Color;
  style?: TextStyle;
}

export interface SpacerBlock extends BlockBase {
  type: "spacer";
  height: number;
}

export interface DividerBlock extends BlockBase {
  type: "divider";
  color?: Color;
  thickness: number;
}

/** Free-form canvas (Figma-like), elements in canvas.ts. */
export interface CanvasBlock extends BlockBase {
  type: "canvas";
  /** Height at the reference width CANVAS_WIDTH. Scales with the drawer width. */
  height: number;
  background?: Color;
  children: import("./canvas").CanvasElement[];
}

export type Block =
  | AnnouncementBlock
  | RewardsBlock
  | GiftBlock
  | ItemsBlock
  | UpsellBlock
  | AddonBlock
  | DiscountBlock
  | NoteBlock
  | SavingsBlock
  | TotalsBlock
  | CheckoutBlock
  | ExpressBlock
  | PaymentsBlock
  | TrustBlock
  | BannerBlock
  | NoticeBlock
  | CountdownBlock
  | TextBlock
  | ImageBlock
  | ButtonBlock
  | SpacerBlock
  | DividerBlock
  | CanvasBlock;

export type BlockType = Block["type"];

export type Zone = "body" | "footer" | "empty";

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

export interface CartDesign {
  v: number;
  tokens: Tokens;
  behavior: Behavior;
  header: Header;
  /** Scrolls. */
  body: Block[];
  /** Sticky at the bottom (hidden while the cart is empty). */
  footer: Block[];
  /** Replaces body + footer while the cart is empty. */
  empty: Block[];
  /** Footer panel look. */
  footerBox?: BoxStyle;
  /** The merchant's own CSS, scoped to the drawer (shadow root). */
  customCss?: string;
  /** Values that differ on phones (see phone.ts). */
  phone?: import("./phone").PhoneOverrides;
  /** { "de": { "<key>": "text" } }. */
  translations?: Record<string, Record<string, string>>;
  meta?: { template?: string };
}

// ---------------------------------------------------------------------------
// Runtime cart (the subset of /cart.js the renderer uses)
// ---------------------------------------------------------------------------

export interface CartLine {
  key: string;
  id: number;
  product_id: number;
  variant_id: number;
  title: string;
  product_title: string;
  variant_title: string | null;
  vendor?: string;
  url: string;
  image: string | null;
  quantity: number;
  /** Presentment currency, minor units. */
  price: number;
  original_price: number;
  final_price: number;
  line_price: number;
  final_line_price: number;
  original_line_price: number;
  /** Compare-at of the variant (filled by the renderer from product data when known). */
  compare_at_price?: number | null;
  unit_price?: number;
  unit_price_measurement?: { reference_value: number; reference_unit: string };
  properties?: Record<string, string> | null;
  selling_plan_allocation?: { selling_plan: { id: number; name: string } } | null;
  /** Filled by the renderer: selling plans the shopper could switch to. */
  selling_plans?: { id: number; name: string; price: number }[];
  line_level_discount_allocations?: { amount: number; discount_application: { title: string } }[];
  options_with_values?: { name: string; value: string }[];
}

export interface Cart {
  token?: string;
  item_count: number;
  items: CartLine[];
  currency: string;
  items_subtotal_price: number;
  total_price: number;
  original_total_price: number;
  total_discount: number;
  note: string | null;
  attributes?: Record<string, string>;
  cart_level_discount_applications?: { title: string; total_allocated_amount: number }[];
  discount_codes?: { code: string; applicable: boolean }[];
}

/** Product card data for upsells and gifts (from /products/<handle>.js or recommendations). */
export interface CardProduct {
  id: number;
  handle: string;
  title: string;
  url: string;
  image: string | null;
  price: number;
  compare_at_price: number | null;
  available: boolean;
  variants: { id: number; title: string; price: number; compare_at_price: number | null; available: boolean }[];
}
