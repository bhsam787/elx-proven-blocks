/**
 * Building blocks for the cart drawer templates. Every template starts from
 * the proven baseline (FIGMA_INSIGHTS section C):
 *
 * - sticky footer: collapsed code row → shipping line → "Checkout · {total}"
 *   → a 2-benefit line (benefits, not payment logos);
 * - an honest "not reserved" note instead of a timer;
 * - at most one upsell, a single item, never a carousel by default.
 *
 * Block ids are fixed per template (not random) so translation keys stay
 * stable when a merchant starts from the same template twice.
 */
import type { Behavior, Block, BlockType, BoxStyle, CartDesign, Header, IconName, Tokens } from "../types";
import { CART_SCHEMA } from "../types";
import { defaultBehavior, defaultHeader, defaultTokens, newBlock } from "../blocks";

export type BlockOf<T extends BlockType> = Extract<Block, { type: T }>;

/** A block of `type` with the catalog defaults, then `patch` on top. */
export function block<T extends BlockType>(type: T, id: string, patch: Partial<Omit<BlockOf<T>, "type" | "id">> = {}): BlockOf<T> {
  return { ...(newBlock(type, id) as BlockOf<T>), ...patch } as BlockOf<T>;
}

/** A font stack for `tokens.fontCustom` / custom CSS (system fallbacks first-class: the drawer loads no web fonts). */
export const STACKS = {
  inter: 'Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
  condensed: '"Barlow Condensed","Arial Narrow","Helvetica Neue Condensed",sans-serif',
  garamond: '"Cormorant Garamond","Cormorant",Garamond,Georgia,serif',
  rounded: 'Nunito,ui-rounded,"SF Pro Rounded","Varela Round",sans-serif',
  geometric: 'Outfit,"Avenir Next",Avenir,Futura,"Century Gothic",sans-serif',
  humanist: '"Source Sans 3","Source Sans Pro","Segoe UI",Frutiger,Calibri,sans-serif',
  grotesk: '"Space Grotesk","Helvetica Neue",Arial,sans-serif',
  mono: '"JetBrains Mono","IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace',
  softSerif: 'Fraunces,"Iowan Old Style","Palatino Linotype",Georgia,serif',
  oswald: 'Oswald,"Arial Narrow",Impact,sans-serif',
  plexMono: '"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace',
  dmSans: '"DM Sans",-apple-system,"Segoe UI",sans-serif',
};

export interface DesignParts {
  template: string;
  tokens: Partial<Tokens>;
  behavior?: Partial<Behavior>;
  header?: Partial<Header>;
  body: Block[];
  footer: Block[];
  empty?: Block[];
  footerBox?: BoxStyle;
  customCss?: string;
}

export function design(parts: DesignParts): CartDesign {
  return {
    v: CART_SCHEMA,
    tokens: { ...defaultTokens(), ...parts.tokens },
    behavior: { ...defaultBehavior(), mobile: "full", ...parts.behavior },
    header: { ...defaultHeader(), ...parts.header },
    body: parts.body,
    footer: parts.footer,
    empty: parts.empty ?? emptyState({}),
    footerBox: parts.footerBox ?? { padding: 16 },
    customCss: parts.customCss?.trim() || undefined,
    meta: { template: parts.template },
  };
}

// ---------------------------------------------------------------------------
// Proven pieces
// ---------------------------------------------------------------------------

/** "Items in your cart aren't reserved" (honest urgency, no timer). */
export function reservationNote(id = "reserve", patch: Partial<BlockOf<"notice">> = {}, box: BoxStyle = {}): BlockOf<"notice"> {
  return block("notice", id, {
    name: "Reservation note",
    icon: "clock",
    text: "**Items in your cart aren't reserved.** They're reserved only when you check out.",
    linkLabel: "",
    link: "",
    box: { background: "#f4f2ee", padding: [10, 12, 10, 12], radius: 8, ...box },
    ...patch,
  });
}

export interface FooterOptions {
  /** Collapsed code row label. */
  codeLabel?: string;
  /** Shipping line ("" hides it). */
  shippingLabel?: string;
  shippingText?: string;
  checkoutLabel?: string;
  checkoutHeight?: number;
  checkoutIcon?: IconName;
  checkoutStyle?: BlockOf<"checkout">["style"];
  checkoutRadius?: number;
  continueLabel?: string;
  viewCartLabel?: string;
  /** The 2-benefit line under the button. */
  benefits?: [IconName, string][];
  benefitIcons?: boolean;
  /** Show a subtotal row above the shipping line. */
  subtotal?: boolean;
  /** Extra blocks between the shipping line and the button. */
  beforeCheckout?: Block[];
  /** Extra blocks before the code row. */
  first?: Block[];
  totalsStyle?: { label?: BlockOf<"totals">["labelStyle"]; value?: BlockOf<"totals">["valueStyle"] };
  discountLook?: BlockOf<"discount">["look"];
}

/** The proven sticky footer: code row → shipping line → CTA with total → benefits. */
export function provenFooter(o: FooterOptions = {}): Block[] {
  const benefits = o.benefits ?? [
    ["return", "Free returns for 30 days"],
    ["truck", "Ships in 1–2 days"],
  ];
  return [
    ...(o.first ?? []),
    block("discount", "discount", {
      look: o.discountLook ?? "collapsed",
      label: o.codeLabel ?? "Have a discount code?",
      placeholder: "Enter code",
      buttonLabel: "Apply",
      errorText: "This code isn't valid for your cart.",
      showApplied: true,
    }),
    block("totals", "totals", {
      showSubtotal: Boolean(o.subtotal),
      subtotalLabel: "Subtotal",
      showDiscounts: true,
      discountsLabel: "Discount",
      shippingLabel: o.shippingLabel ?? "Shipping",
      shippingText: o.shippingText ?? "Calculated at checkout",
      showTotal: false,
      totalLabel: "Total",
      taxNote: "",
      labelStyle: o.totalsStyle?.label,
      valueStyle: o.totalsStyle?.value,
    }),
    ...(o.beforeCheckout ?? []),
    block("checkout", "checkout", {
      label: o.checkoutLabel ?? "Checkout · {total}",
      totalPosition: "label",
      icon: o.checkoutIcon ?? "none",
      height: o.checkoutHeight ?? 56,
      radius: o.checkoutRadius,
      style: o.checkoutStyle,
      continueLabel: o.continueLabel ?? "",
      viewCartLabel: o.viewCartLabel ?? "",
    }),
    block("trust", "benefits", {
      name: "Benefits line",
      items: benefits.map(([icon, title], index) => ({ id: `benefit-${index + 1}`, icon: o.benefitIcons ? icon : "none", title })),
      layout: "inline",
      dividers: false,
    }),
  ];
}

export interface EmptyOptions {
  title?: string;
  text?: string;
  button?: string;
  link?: string;
  variant?: BlockOf<"button">["variant"];
  /** Small line under the button (e.g. "Continue shopping" as text). */
  extra?: Block[];
  titleStyle?: BlockOf<"text">["style"];
}

export function emptyState(o: EmptyOptions): Block[] {
  return [
    block("spacer", "empty-space", { height: 72 }),
    block("text", "empty-title", {
      text: o.title ?? "Your cart is empty",
      variant: "heading",
      style: { align: "center", ...o.titleStyle },
      box: { padding: [0, 0, 4, 0] },
    }),
    block("text", "empty-text", {
      text: o.text ?? "Free shipping and free returns on every order.",
      variant: "body",
      style: { align: "center", color: "" },
      box: { padding: [0, 24, 12, 24] },
    }),
    block("button", "empty-button", {
      label: o.button ?? "Start shopping",
      action: "link",
      link: o.link ?? "/collections/all",
      variant: o.variant ?? "filled",
      box: { padding: [0, 48, 0, 48] },
    }),
    ...(o.extra ?? []),
  ];
}

/** One relevant add-on, single item (never a carousel by default). */
export function singleUpsell(id: string, patch: Partial<BlockOf<"upsell">> = {}): BlockOf<"upsell"> {
  return block("upsell", id, {
    title: "Goes well with it",
    source: "recommendations",
    intent: "complementary",
    limit: 1,
    layout: "list",
    card: "row",
    variantPicker: true,
    hideInCart: true,
    button: "text",
    buttonLabel: "Add",
    arrows: false,
    showCompareAt: true,
    ...patch,
  });
}
