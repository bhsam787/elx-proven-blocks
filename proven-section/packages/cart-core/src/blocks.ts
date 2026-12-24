/**
 * Block catalog: what each block is called in the editor, where it may go,
 * and the defaults a new block starts with. `defaultDesign()` is a clean,
 * honest drawer every template can start from.
 */
import type {
  Block,
  BlockType,
  CartDesign,
  Header,
  Behavior,
  Tokens,
  Zone,
} from "./types";
import { CART_SCHEMA } from "./types";

export interface BlockMeta {
  label: string;
  /** Polaris icon name (`<s-icon type>`). */
  icon: string;
  description: string;
  /** Zones the block may be added to. */
  zones: Zone[];
  /** At most one per design. */
  single?: boolean;
  /** Shown under "Cart essentials" in the add menu. */
  group: "cart" | "grow" | "trust" | "content";
}

const ALL: Zone[] = ["body", "footer", "empty"];
const CART: Zone[] = ["body", "footer"];

export const BLOCK_META: Record<BlockType, BlockMeta> = {
  announcement: {
    label: "Announcement",
    icon: "megaphone",
    description: "A message strip: still, rotating or scrolling.",
    zones: ALL,
    group: "content",
  },
  rewards: {
    label: "Rewards bar",
    icon: "reward",
    description: "Free shipping and tiered rewards progress.",
    zones: CART,
    single: true,
    group: "grow",
  },
  gift: {
    label: "Free gift",
    icon: "gift-card",
    description: "Let shoppers pick a gift. The free price needs a discount you create in Shopify.",
    zones: CART,
    group: "grow",
  },
  items: {
    label: "Cart items",
    icon: "cart",
    description: "The products in the cart, with quantity and remove.",
    zones: ["body"],
    single: true,
    group: "cart",
  },
  upsell: {
    label: "Upsell products",
    icon: "product-add",
    description: "Recommended products with a quick add.",
    zones: ALL,
    group: "grow",
  },
  addon: {
    label: "One-click add-on",
    icon: "plus-circle",
    description: "Gift wrap, shipping protection or another extra, as a switch.",
    zones: CART,
    group: "grow",
  },
  discount: {
    label: "Discount code",
    icon: "discount",
    description: "A field to apply discount codes.",
    zones: CART,
    single: true,
    group: "cart",
  },
  note: {
    label: "Order note",
    icon: "note",
    description: "A note for the order (gift message, delivery notes).",
    zones: CART,
    single: true,
    group: "cart",
  },
  savings: {
    label: "Savings",
    icon: "cart-sale",
    description: "\"You save €12\", hidden when there are no savings.",
    zones: CART,
    group: "grow",
  },
  totals: {
    label: "Totals",
    icon: "receipt",
    description: "Subtotal, discounts, shipping note and total.",
    zones: CART,
    single: true,
    group: "cart",
  },
  checkout: {
    label: "Checkout button",
    icon: "credit-card",
    description: "The checkout button, with optional links under it.",
    zones: CART,
    single: true,
    group: "cart",
  },
  express: {
    label: "Express checkout",
    icon: "wallet",
    description: "Shop Pay, PayPal, Apple Pay… when the store offers them.",
    zones: CART,
    single: true,
    group: "cart",
  },
  payments: {
    label: "Payment icons",
    icon: "payment",
    description: "The card and wallet logos your store accepts.",
    zones: ALL,
    single: true,
    group: "trust",
  },
  trust: {
    label: "Trust badges",
    icon: "shield-check-mark",
    description: "Short promises: delivery, returns, secure checkout.",
    zones: ALL,
    group: "trust",
  },
  banner: {
    label: "Banner",
    icon: "image",
    description: "An image with a title and an optional button.",
    zones: ALL,
    group: "content",
  },
  notice: {
    label: "Info notice",
    icon: "info",
    description: "A small info line with a link or a popover.",
    zones: ALL,
    group: "trust",
  },
  countdown: {
    label: "Countdown",
    icon: "clock",
    description: "A cart reservation note or a real sale deadline.",
    zones: CART,
    group: "grow",
  },
  text: {
    label: "Text",
    icon: "text-block",
    description: "A heading or a paragraph.",
    zones: ALL,
    group: "content",
  },
  image: {
    label: "Image",
    icon: "image",
    description: "An image with an optional link.",
    zones: ALL,
    group: "content",
  },
  button: {
    label: "Button",
    icon: "button",
    description: "A link, close, view cart or checkout button.",
    zones: ALL,
    group: "content",
  },
  spacer: {
    label: "Spacer",
    icon: "minimize",
    description: "Empty space.",
    zones: ALL,
    group: "content",
  },
  divider: {
    label: "Divider",
    icon: "separator",
    description: "A thin line.",
    zones: ALL,
    group: "content",
  },
  canvas: {
    label: "Canvas",
    icon: "paint-brush-flat",
    description: "A free-form area: place text, images and shapes anywhere.",
    zones: ALL,
    group: "content",
  },
};

/** Short random id (letters + digits). */
export function uid(prefix = "b"): string {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`;
}

/** A new block of `type` with sensible defaults. */
export function newBlock(type: BlockType, id: string = uid()): Block {
  switch (type) {
    case "announcement":
      return {
        id,
        type,
        items: [
          { id: uid("i"), text: "Free delivery on qualifying orders", icon: "truck" },
          { id: uid("i"), text: "Free 30-day returns", icon: "return" },
        ],
        mode: "rotate",
        speed: 4,
        box: { background: "#f3f3f3", padding: [8, 16, 8, 16] },
        style: { size: 13, weight: 500, align: "center" },
      };
    case "rewards":
      return {
        id,
        type,
        look: "bar",
        goals: [
          { id: uid("g"), amount: 5000, label: "Free shipping", icon: "truck", reward: "shipping" },
        ],
        progressText: "You're {remaining} away from free shipping",
        doneText: "You've unlocked free shipping!",
        basis: "subtotal",
        autoAdd: false,
        stackGifts: true,
        multipleGifts: false,
        giftsHeading: "Choose your free gift",
        giftButton: "Add free gift",
        giftPriceLabel: "FREE",
        showLabels: true,
        barHeight: 6,
        iconStyle: "filled",
      };
    case "gift":
      return {
        id,
        type,
        title: "Choose your free gift",
        minAmount: 7500,
        lockedText: "Spend {remaining} more to unlock a free gift",
        products: [],
        buttonLabel: "Add",
        priceLabel: "FREE",
        single: true,
        layout: "list",
      };
    case "items":
      return {
        id,
        type,
        imageSize: 80,
        imageRatio: 1,
        showVendor: false,
        showVariant: true,
        showProperties: true,
        showCompareAt: true,
        savingsBadge: "Save {amount}",
        showUnitPrice: false,
        qty: "stepper",
        remove: "trash",
        removeText: "Remove",
        pricePosition: "right",
        divider: true,
        subscribe: { enabled: false, text: "Subscribe and save" },
        // Off until a threshold is set; uses real inventory only.
        lowStockText: "Only {qty} left",
        linePill: "",
      };
    case "upsell":
      return {
        id,
        type,
        title: "You may also like",
        source: "recommendations",
        intent: "complementary",
        products: [],
        limit: 1,
        layout: "list",
        card: "row",
        variantPicker: true,
        hideInCart: true,
        button: "text",
        buttonLabel: "Add",
        arrows: true,
        showCompareAt: true,
      };
    case "addon":
      return {
        id,
        type,
        title: "Add gift wrapping",
        text: "Wrapped by hand, with a card.",
        icon: "gift",
        control: "toggle",
        defaultOn: false,
        priceText: "+{amount}",
      };
    case "discount":
      return {
        id,
        type,
        look: "collapsed",
        label: "Discount code",
        placeholder: "Enter code",
        buttonLabel: "Apply",
        errorText: "This code isn't valid for your cart.",
        showApplied: true,
      };
    case "note":
      return {
        id,
        type,
        label: "Add a note to your order",
        placeholder: "Gift message, delivery notes…",
        collapsed: true,
      };
    case "savings":
      return {
        id,
        type,
        text: "You're saving {amount} on this order",
        includeCompareAt: true,
        style: { size: 13, weight: 600, align: "center" },
      };
    case "totals":
      return {
        id,
        type,
        showSubtotal: true,
        subtotalLabel: "Subtotal",
        showDiscounts: true,
        discountsLabel: "Discounts",
        shippingLabel: "",
        shippingText: "",
        shippingDoneText: "Free",
        showTotal: true,
        totalLabel: "Total",
        taxNote: "Taxes and shipping calculated at checkout",
      };
    case "checkout":
      return {
        id,
        type,
        label: "Checkout · {total}",
        totalPosition: "label",
        icon: "lock",
        height: 56,
        continueLabel: "Continue shopping",
        viewCartLabel: "",
        savingsChip: "",
      };
    case "express":
      return { id, type, dividerText: "or pay with" };
    case "payments":
      return { id, type, source: "auto", custom: [], size: 28, align: "center", grayscale: false };
    case "trust":
      return {
        id,
        type,
        items: [
          { id: uid("i"), icon: "truck", title: "Fast delivery" },
          { id: uid("i"), icon: "return", title: "Free returns" },
          { id: uid("i"), icon: "lock", title: "Secure checkout" },
        ],
        layout: "row",
        dividers: false,
      };
    case "banner":
      return {
        id,
        type,
        title: "New season, new layers",
        text: "Discover the latest arrivals.",
        imagePosition: "right",
        cta: "Shop now",
        link: "/collections/all",
      };
    case "notice":
      return { id, type, icon: "info", text: "Need help? We reply within a day.", linkLabel: "Contact us", link: "/pages/contact" };
    case "countdown":
      return {
        id,
        type,
        mode: "reserve",
        minutes: 10,
        text: "Your cart is reserved for {time}",
        endedText: "Items in your cart aren't reserved.",
        icon: "clock",
        style: { size: 13, align: "center" },
      };
    case "text":
      return { id, type, text: "Add your text here", variant: "body" };
    case "image":
      return { id, type, ratio: 2 };
    case "button":
      return { id, type, label: "Continue shopping", action: "close", variant: "outline" };
    case "spacer":
      return { id, type, height: 16 };
    case "divider":
      return { id, type, thickness: 1 };
    case "canvas":
      return { id, type, height: 160, children: [] };
  }
}

export function defaultTokens(): Tokens {
  return {
    font: "theme",
    baseSize: 14,
    text: "#1a1a1a",
    muted: "#6b6b6b",
    background: "#ffffff",
    surface: "#f6f6f6",
    border: "#e6e6e6",
    accent: "#1a1a1a",
    accentText: "#ffffff",
    sale: "#c4302b",
    success: "#1f7a4d",
    radius: 10,
    buttonRadius: 8,
    imageRadius: 8,
    imageBackground: "#f3f3f3",
    density: "comfortable",
  };
}

export function defaultBehavior(): Behavior {
  return {
    side: "right",
    mobile: "side",
    width: 400,
    overlay: "rgba(0,0,0,0.45)",
    overlayBlur: 0,
    animation: "slide",
    closeOnOverlay: true,
    openOnAdd: true,
    takeoverIcon: true,
    hideThemeDrawer: true,
    checkoutTarget: "checkout",
    addMode: "drawer",
    animateTotal: false,
  };
}

export function defaultHeader(): Header {
  return {
    title: "Your cart",
    count: "pill",
    countText: "{count} items",
    close: "plain",
    closeText: "Close",
    align: "left",
    divider: true,
  };
}

/** A clean drawer: rewards, items, upsell, totals, checkout, payments, trust, empty state. */
export function defaultDesign(): CartDesign {
  const announcement = newBlock("announcement", "announcement");
  announcement.hidden = true;
  const reserve = newBlock("notice", "reserve-note");
  if (reserve.type === "notice") {
    // Honest: Shopify carts don't hold stock, so no fake timer.
    reserve.icon = "clock";
    reserve.text = "Items in your cart aren't reserved until checkout.";
    reserve.linkLabel = "";
    reserve.link = "";
    reserve.box = { background: "#f6f6f6", padding: [8, 12, 8, 12], radius: 8 };
  }
  const payments = newBlock("payments", "payments");
  payments.hidden = true;
  const benefits = newBlock("trust", "trust");
  if (benefits.type === "trust") {
    benefits.layout = "inline";
    benefits.items = [
      { id: "i-returns", icon: "return", title: "Free 30-day returns" },
      { id: "i-secure", icon: "lock", title: "Secure checkout" },
    ];
  }
  const emptyText = newBlock("text", "empty-title");
  if (emptyText.type === "text") {
    emptyText.text = "Your cart is empty";
    emptyText.variant = "heading";
    emptyText.style = { align: "center" };
    emptyText.box = { padding: [32, 0, 4, 0] };
  }
  const emptyBody = newBlock("text", "empty-text");
  if (emptyBody.type === "text") {
    emptyBody.text = "Find something you love. Free returns on every order.";
    emptyBody.style = { align: "center" };
    emptyBody.box = { padding: [0, 0, 8, 0] };
  }
  const emptyButton = newBlock("button", "empty-button");
  if (emptyButton.type === "button") {
    emptyButton.label = "Start shopping";
    emptyButton.action = "link";
    emptyButton.link = "/collections/all";
    emptyButton.variant = "filled";
  }
  const emptyUpsell = newBlock("upsell", "empty-upsell");
  if (emptyUpsell.type === "upsell") {
    emptyUpsell.title = "Popular right now";
    emptyUpsell.source = "collection";
    emptyUpsell.layout = "grid";
    emptyUpsell.card = "stack";
    emptyUpsell.hidden = true;
  }
  return {
    v: CART_SCHEMA,
    tokens: defaultTokens(),
    behavior: defaultBehavior(),
    header: defaultHeader(),
    body: [
      announcement,
      newBlock("rewards", "rewards"),
      reserve,
      newBlock("items", "items"),
      newBlock("upsell", "upsell"),
    ],
    footer: [
      newBlock("discount", "discount"),
      newBlock("totals", "totals"),
      newBlock("checkout", "checkout"),
      benefits,
      payments,
    ],
    empty: [emptyText, emptyBody, emptyButton, emptyUpsell],
    footerBox: { padding: 16 },
  };
}

/** Whether `type` may be added to `zone` (respects `single`). */
export function canAdd(design: CartDesign, type: BlockType, zone: Zone): boolean {
  const meta = BLOCK_META[type];
  if (!meta.zones.includes(zone)) return false;
  if (!meta.single) return true;
  return ![...design.body, ...design.footer].some((block) => block.type === type) || zone === "empty";
}

/** Deep copy of a block with fresh ids (block and list items). */
export function duplicateBlock(block: Block): Block {
  const copy = JSON.parse(JSON.stringify(block)) as Block & Record<string, unknown>;
  copy.id = uid();
  const renew = (owner: Record<string, unknown>) => {
    for (const list of ["items", "goals", "children"]) {
      const value = owner[list];
      if (!Array.isArray(value)) continue;
      for (const item of value) {
        if (!item || typeof item !== "object" || !("id" in item)) continue;
        item.id = uid(list === "children" ? "e" : "i");
        // Layers inside a canvas frame.
        if (list === "children") renew(item);
      }
    }
  };
  renew(copy);
  return copy;
}
