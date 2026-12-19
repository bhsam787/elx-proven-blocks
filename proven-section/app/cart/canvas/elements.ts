import {
  CANVAS_WIDTH,
  canvasId,
  type CanvasElement,
  type Frame,
  type ShapeElement,
  type TextElement,
} from "../../../packages/cart-core/src/canvas";
import { layoutList, type ListFrame } from "./lists";

type Group = "Text" | "Shapes & media" | "Buttons" | "Cart" | "Promotion" | "Layouts";
const GROUP_ORDER: Group[] = ["Text", "Shapes & media", "Buttons", "Cart", "Promotion", "Layouts"];

/** An element merchants drag onto the canvas from the Elements panel. */
export interface PaletteElement {
  key: string;
  label: string;
  group: Group;
  /** Shown in the hover card and searched. */
  description: string;
  /** Extra search words. */
  keywords?: string;
  size: { w: number; h: number };
  /** A new layer at (0, 0) with `size`. */
  create: () => CanvasElement;
}

const INK = "#1a1a1a";
const at = (w: number, h: number): Frame => ({ x: 0, y: 0, w, h });

function benefitRow(text: string, icon: "truck" | "return" | "lock"): ShapeElement {
  return {
    id: canvasId("sh"),
    type: "shape",
    name: text,
    frame: at(326, 28),
    children: [
      { id: canvasId("ic"), type: "icon", icon, color: INK, frame: { x: 0, y: 3, w: 22, h: 22 } },
      { id: canvasId("tx"), type: "text", text, frame: { x: 32, y: 4, w: 294, h: 20 }, style: { size: 14, color: INK } },
    ],
  };
}

const BASE: PaletteElement[] = [
  {
    key: "heading",
    label: "Heading",
    group: "Text",
    description: "A bold title. Use tokens like {remaining} or {count} for live cart values.",
    keywords: "title headline",
    size: { w: 300, h: 30 },
    create: () => ({ id: canvasId("tx"), type: "text", heading: true, text: "Treat yourself", frame: at(300, 30), style: { size: 22, weight: 700 } }),
  },
  {
    key: "text",
    label: "Text",
    group: "Text",
    description: "A line or paragraph. Shift+Enter makes a new line; **bold** works.",
    keywords: "paragraph body copy",
    size: { w: 300, h: 40 },
    create: () => ({
      id: canvasId("tx"),
      type: "text",
      text: "You're {remaining} away from free shipping.",
      frame: at(300, 40),
      style: { size: 14 },
    }),
  },
  {
    key: "badge",
    label: "Badge",
    group: "Text",
    description: "A small pill label, e.g. “New” or “Members' price”.",
    keywords: "pill tag label",
    size: { w: 96, h: 24 },
    create: () => ({ id: canvasId("bd"), type: "badge", text: "New", frame: at(96, 24), radius: 999, style: { size: 12, weight: 600 } }),
  },
  {
    key: "rectangle",
    label: "Rectangle",
    group: "Shapes & media",
    description: "A box with fill, corners and border. Drop layers into it to make a frame.",
    keywords: "box frame card shape container",
    size: { w: 358, h: 120 },
    create: () => ({ id: canvasId("sh"), type: "shape", frame: at(358, 120), fill: "#f3f3f3", radius: 12 }),
  },
  {
    key: "ellipse",
    label: "Circle",
    group: "Shapes & media",
    description: "A circle or ellipse.",
    keywords: "round dot ellipse",
    size: { w: 64, h: 64 },
    create: () => ({ id: canvasId("sh"), type: "shape", ellipse: true, frame: at(64, 64), fill: "#e3e3e3" }),
  },
  {
    key: "image",
    label: "Image",
    group: "Shapes & media",
    description: "A picture from your Files or a URL.",
    keywords: "photo picture banner",
    size: { w: 358, h: 160 },
    create: () => ({ id: canvasId("im"), type: "image", frame: at(358, 160), fit: "cover", radius: 12 }),
  },
  {
    key: "icon",
    label: "Icon",
    group: "Shapes & media",
    description: "A simple line icon (truck, gift, lock…).",
    keywords: "symbol glyph",
    size: { w: 28, h: 28 },
    create: () => ({ id: canvasId("ic"), type: "icon", icon: "gift", frame: at(28, 28) }),
  },
  {
    key: "divider",
    label: "Divider",
    group: "Shapes & media",
    description: "A thin line between parts.",
    keywords: "line separator rule",
    size: { w: 358, h: 9 },
    create: () => ({ id: canvasId("dv"), type: "divider", thickness: 1, frame: at(358, 9) }),
  },
  {
    key: "button",
    label: "Button",
    group: "Buttons",
    description: "Goes to a link, closes the drawer, opens checkout or the cart page.",
    keywords: "cta link action",
    size: { w: 180, h: 44 },
    create: () => ({ id: canvasId("bt"), type: "button", label: "Shop the sale", variant: "filled", action: "link", link: "/collections/all", frame: at(180, 44) }),
  },
  {
    key: "checkout-button",
    label: "Checkout button",
    group: "Buttons",
    description: "Sends the shopper to checkout. Shows the total with {total}.",
    keywords: "pay buy",
    size: { w: 358, h: 48 },
    create: () => ({ id: canvasId("bt"), type: "button", label: "Checkout · {total}", variant: "filled", action: "checkout", icon: "lock", frame: at(358, 48) }),
  },
  {
    key: "close-link",
    label: "Keep shopping",
    group: "Buttons",
    description: "A text button that closes the drawer.",
    keywords: "continue close dismiss",
    size: { w: 160, h: 44 },
    create: () => ({ id: canvasId("bt"), type: "button", label: "Keep shopping", variant: "text", action: "close", frame: at(160, 44) }),
  },
  {
    key: "progress",
    label: "Progress bar",
    group: "Cart",
    description: "Fills up towards the next goal of your Rewards block (or its own amount).",
    keywords: "free shipping goal reward bar threshold",
    size: { w: 326, h: 40 },
    create: () => ({
      id: canvasId("pg"),
      type: "progress",
      source: "rewards",
      amount: 5000,
      label: "Spend {remaining} more for free shipping",
      doneLabel: "You've unlocked free shipping",
      barHeight: 8,
      radius: 999,
      frame: at(326, 40),
    }),
  },
  {
    key: "countdown",
    label: "Countdown",
    group: "Cart",
    description: "A timer to a real deadline, or a per-visit reservation note. Only use real deadlines.",
    keywords: "timer clock urgency sale ends",
    size: { w: 300, h: 32 },
    create: () => ({
      id: canvasId("cd"),
      type: "countdown",
      mode: "deadline",
      minutes: 10,
      endsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      text: "Sale ends in {time}",
      endedText: "The sale has ended",
      look: "text",
      frame: at(300, 32),
      style: { size: 14, weight: 600 },
    }),
  },
  {
    key: "payments",
    label: "Payment icons",
    group: "Cart",
    description: "Your store's payment methods (filled in automatically on the store).",
    keywords: "visa mastercard paypal trust cards",
    size: { w: 300, h: 28 },
    create: () => ({ id: canvasId("py"), type: "payments", source: "auto", custom: [], size: 22, align: "center", grayscale: false, frame: at(300, 28) }),
  },
  {
    key: "discount",
    label: "Discount chip",
    group: "Cart",
    description: "A tap applies a discount code to the cart. Create the code in Shopify first.",
    keywords: "coupon code promo voucher",
    size: { w: 200, h: 40 },
    create: () => ({
      id: canvasId("dc"),
      type: "discount",
      code: "",
      label: "Tap to use {code}",
      appliedLabel: "{code} applied",
      icon: "tag",
      dashed: true,
      frame: at(200, 40),
    }),
  },
  {
    key: "product",
    label: "Product card",
    group: "Cart",
    description: "A product you pick, with an add button.",
    keywords: "upsell add item recommend",
    size: { w: 358, h: 84 },
    create: () => ({
      id: canvasId("pd"),
      type: "product",
      layout: "row",
      buttonLabel: "Add",
      showPrice: true,
      showImage: true,
      background: "#f6f6f6",
      radius: 12,
      frame: at(358, 84),
    }),
  },
  {
    key: "benefits",
    label: "Benefit list",
    group: "Layouts",
    description: "A smart list of icon + text rows. Add, reorder and restyle items together.",
    keywords: "list perks usp features rows",
    size: { w: 326, h: 100 },
    create: () => {
      const list: ListFrame = {
        id: canvasId("ls"),
        type: "shape",
        name: "Benefits",
        frame: at(326, 100),
        list: { direction: "column", gap: 8 },
        children: [benefitRow("Free shipping over {goal}", "truck"), benefitRow("30-day free returns", "return"), benefitRow("Secure checkout", "lock")],
      };
      return layoutList(list);
    },
  },
  {
    key: "chips",
    label: "Chip row",
    group: "Layouts",
    description: "A row of badges laid out side by side.",
    keywords: "tags row list",
    size: { w: 300, h: 28 },
    create: () =>
      layoutList({
        id: canvasId("ls"),
        type: "shape",
        name: "Chips",
        frame: at(300, 28),
        list: { direction: "row", gap: 8 },
        children: ["Vegan", "Recyclable", "Made in EU"].map((text) => ({
          id: canvasId("bd"),
          type: "badge" as const,
          text,
          frame: at(text.length * 8 + 28, 28),
          radius: 999,
          background: "#f1f1f1",
          color: INK,
          style: { size: 12, weight: 600 },
        })),
      }),
  },
];

const MUTED = "#616161";
const id = canvasId;
const text = (value: string, frame: Frame, style: TextElement["style"], heading = false): TextElement => ({ id: id("tx"), type: "text", text: value, heading, frame, style });

/** More ready-made layers (Chopi's element set, picked for a cart drawer). */
const MORE: PaletteElement[] = [
  // Text
  {
    key: "big-title",
    label: "Big title",
    group: "Text",
    description: "A large, tight headline for a hero.",
    keywords: "hero headline large",
    size: { w: 326, h: 64 },
    create: () => text("Almost there", at(326, 64), { size: 34, weight: 800, lineHeight: 1.05, letterSpacing: -0.5 }, true),
  },
  {
    key: "small-label",
    label: "Small label",
    group: "Text",
    description: "A small upper-case eyebrow above a title.",
    keywords: "eyebrow kicker caps overline",
    size: { w: 200, h: 16 },
    create: () => text("Members' week", at(200, 16), { size: 11, weight: 700, transform: "uppercase", letterSpacing: 1.2, color: MUTED }),
  },
  {
    key: "cart-total",
    label: "Cart total",
    group: "Text",
    description: "The live cart total (or {subtotal}, {count}, {savings}).",
    keywords: "price total subtotal amount money",
    size: { w: 200, h: 30 },
    create: () => text("{total}", at(200, 30), { size: 24, weight: 700 }),
  },
  {
    key: "savings-line",
    label: "Savings line",
    group: "Text",
    description: "What the shopper saves with discounts, live.",
    keywords: "save discount you save",
    size: { w: 240, h: 20 },
    create: () => text("You save {savings} today", at(240, 20), { size: 14, weight: 600, color: "#29845a" }),
  },
  {
    key: "check-list",
    label: "Check list",
    group: "Text",
    description: "A smart list of ticked lines.",
    keywords: "ticks bullets list usp",
    size: { w: 326, h: 76 },
    create: () =>
      layoutList({
        id: id("ls"),
        type: "shape",
        name: "Check list",
        frame: at(326, 76),
        list: { direction: "column", gap: 6 },
        children: ["Free returns for 30 days", "Ships in 1–2 days", "Secure checkout"].map((line) => ({
          id: id("sh"),
          type: "shape" as const,
          name: line,
          frame: at(326, 20),
          children: [
            { id: id("ic"), type: "icon" as const, icon: "check" as const, color: "#29845a", frame: { x: 0, y: 1, w: 18, h: 18 } },
            text(line, { x: 26, y: 1, w: 300, h: 18 }, { size: 14 }),
          ],
        })),
      }),
  },
  // Shapes & media
  {
    key: "outline-box",
    label: "Outline box",
    group: "Shapes & media",
    description: "A rounded box with a border, no fill.",
    keywords: "border frame card",
    size: { w: 326, h: 96 },
    create: () => ({ id: id("sh"), type: "shape", frame: at(326, 96), radius: 14, borderWidth: 1, borderColor: "#d4d4d4" }),
  },
  {
    key: "gradient",
    label: "Gradient",
    group: "Shapes & media",
    description: "A box filled with a two-colour gradient.",
    keywords: "background fill colour",
    size: { w: 358, h: 120 },
    create: () => ({ id: id("sh"), type: "shape", frame: at(358, 120), radius: 16, gradient: { from: "#1f2a44", to: "#3b5bdb", angle: 135 } }),
  },
  {
    key: "photo-shade",
    label: "Photo shade",
    group: "Shapes & media",
    description: "A dark fade to put over a photo so white text reads well.",
    keywords: "overlay darken scrim",
    size: { w: 358, h: 160 },
    create: () => ({ id: id("sh"), type: "shape", frame: at(358, 160), radius: 16, gradient: { from: "rgba(0,0,0,0)", to: "rgba(0,0,0,0.6)", angle: 180 } }),
  },
  {
    key: "vline",
    label: "Vertical line",
    group: "Shapes & media",
    description: "A thin upright line between two things.",
    keywords: "divider separator",
    size: { w: 1, h: 40 },
    create: () => ({ id: id("dv"), type: "divider", thickness: 1, vertical: true, color: "#e3e3e3", frame: at(1, 40) }),
  },
  {
    key: "round-photo",
    label: "Round photo",
    group: "Shapes & media",
    description: "A circular image, e.g. a face or a product.",
    keywords: "avatar circle image",
    size: { w: 72, h: 72 },
    create: () => ({ id: id("im"), type: "image", fit: "cover", radius: 999, frame: at(72, 72) }),
  },
  {
    key: "icon-circle",
    label: "Icon in circle",
    group: "Shapes & media",
    description: "An icon on a soft round background.",
    keywords: "badge icon round",
    size: { w: 44, h: 44 },
    create: () => ({
      id: id("sh"),
      type: "shape",
      name: "Icon in circle",
      ellipse: true,
      fill: "#f1f1f1",
      frame: at(44, 44),
      children: [{ id: id("ic"), type: "icon", icon: "gift", color: INK, frame: { x: 11, y: 11, w: 22, h: 22 } }],
    }),
  },
  // Buttons
  {
    key: "outline-button",
    label: "Outline button",
    group: "Buttons",
    description: "A button with a border and no fill.",
    keywords: "secondary ghost",
    size: { w: 180, h: 44 },
    create: () => ({ id: id("bt"), type: "button", label: "Shop now", variant: "outline", action: "link", link: "/collections/all", frame: at(180, 44) }),
  },
  {
    key: "small-button",
    label: "Small button",
    group: "Buttons",
    description: "A compact pill button.",
    keywords: "pill mini",
    size: { w: 110, h: 32 },
    create: () => ({ id: id("bt"), type: "button", label: "View all", variant: "filled", action: "link", link: "/collections/all", radius: 999, frame: at(110, 32), style: { size: 13, weight: 600 } }),
  },
  {
    key: "text-link",
    label: "Text link",
    group: "Buttons",
    description: "Underlined text that opens a page.",
    keywords: "link url underline",
    size: { w: 160, h: 24 },
    create: () => ({ id: id("bt"), type: "button", label: "See delivery times", variant: "text", action: "link", link: "/policies/shipping-policy", frame: at(160, 24), style: { size: 13, underline: true } }),
  },
  {
    key: "arrow-button",
    label: "Arrow button",
    group: "Buttons",
    description: "A button with an arrow.",
    keywords: "next continue cta",
    size: { w: 180, h: 44 },
    create: () => ({ id: id("bt"), type: "button", label: "Shop the sale", variant: "filled", action: "link", link: "/collections/all", icon: "arrow-right", frame: at(180, 44) }),
  },
  {
    key: "view-cart",
    label: "View cart link",
    group: "Buttons",
    description: "Opens the full cart page.",
    keywords: "cart page edit",
    size: { w: 140, h: 24 },
    create: () => ({ id: id("bt"), type: "button", label: "View cart", variant: "text", action: "cart", frame: at(140, 24), style: { size: 13, underline: true } }),
  },
  // Promotion
  {
    key: "deal-banner",
    label: "Deal banner",
    group: "Promotion",
    description: "A dark card with a label, a big offer line and a button.",
    keywords: "promo offer sale hero card",
    size: { w: 358, h: 150 },
    create: () => ({
      id: id("sh"),
      type: "shape",
      name: "Deal banner",
      fill: "#1f2a44",
      radius: 16,
      clip: true,
      frame: at(358, 150),
      children: [
        { id: id("bd"), type: "badge", text: "Today only", background: "rgba(255,255,255,0.16)", color: "#fff", radius: 999, frame: { x: 20, y: 18, w: 96, h: 24 }, style: { size: 12, weight: 600 } },
        text("Add one more, ship it free", { x: 20, y: 52, w: 318, h: 28 }, { size: 22, weight: 700, color: "#ffffff" }, true),
        { id: id("bt"), type: "button", label: "Shop now", variant: "filled", background: "#ffffff", color: INK, action: "link", link: "/collections/all", radius: 999, frame: { x: 20, y: 96, w: 120, h: 36 }, style: { size: 13, weight: 600 } },
      ],
    }),
  },
  {
    key: "split-banner",
    label: "Split banner",
    group: "Promotion",
    description: "Photo on one side, offer text on the other.",
    keywords: "image text promo half",
    size: { w: 358, h: 120 },
    create: () => ({
      id: id("sh"),
      type: "shape",
      name: "Split banner",
      fill: "#f6f6f6",
      radius: 16,
      clip: true,
      frame: at(358, 120),
      children: [
        { id: id("im"), type: "image", fit: "cover", frame: { x: 0, y: 0, w: 140, h: 120 } },
        { id: id("tx"), type: "text", text: "New in", frame: { x: 156, y: 22, w: 186, h: 16 }, style: { size: 11, weight: 700, transform: "uppercase", letterSpacing: 1.2, color: MUTED } },
        text("Pair it with something new", { x: 156, y: 42, w: 186, h: 44 }, { size: 17, weight: 700, lineHeight: 1.2 }, true),
        { id: id("bt"), type: "button", label: "Browse", variant: "text", action: "link", link: "/collections/all", icon: "arrow-right", frame: { x: 156, y: 88, w: 100, h: 22 }, style: { size: 13, weight: 600 } },
      ],
    }),
  },
  {
    key: "promo-pill",
    label: "Promo pill",
    group: "Promotion",
    description: "A small highlighted line with an icon.",
    keywords: "badge offer strip",
    size: { w: 260, h: 32 },
    create: () => ({ id: id("bd"), type: "badge", text: "Free gift over {goal}", background: "#fff1e5", color: "#8a3c00", radius: 999, frame: at(260, 32), style: { size: 13, weight: 600 } }),
  },
  {
    key: "perks",
    label: "Perks row",
    group: "Promotion",
    description: "Three short perks side by side, each with an icon.",
    keywords: "usp benefits trust shipping returns",
    size: { w: 358, h: 56 },
    create: () =>
      layoutList({
        id: id("ls"),
        type: "shape",
        name: "Perks",
        frame: at(358, 56),
        list: { direction: "grid", columns: 3, gap: 8 },
        children: (
          [
            ["truck", "Fast shipping"],
            ["return", "Easy returns"],
            ["lock", "Secure pay"],
          ] as const
        ).map(([icon, line]) => ({
          id: id("sh"),
          type: "shape" as const,
          name: line,
          frame: at(114, 56),
          children: [
            { id: id("ic"), type: "icon" as const, icon, color: INK, frame: { x: 45, y: 4, w: 24, h: 24 } },
            text(line, { x: 0, y: 32, w: 114, h: 18 }, { size: 12, weight: 600, align: "center" }),
          ],
        })),
      }),
  },
  {
    key: "social-proof",
    label: "Social proof",
    group: "Promotion",
    description: "Stars with a short line. Only state what is true for your store.",
    keywords: "rating stars reviews trust",
    size: { w: 300, h: 24 },
    create: () => ({
      id: id("sh"),
      type: "shape",
      name: "Social proof",
      frame: at(300, 24),
      children: [
        ...[0, 1, 2, 3, 4].map((index) => ({ id: id("ic"), type: "icon" as const, icon: "star" as const, color: "#f5a524", frame: { x: index * 18, y: 3, w: 16, h: 16 } })),
        text("Loved by our customers", { x: 98, y: 2, w: 202, h: 20 }, { size: 13, weight: 600 }),
      ],
    }),
  },
  {
    key: "review",
    label: "Review",
    group: "Promotion",
    description: "A quote card. Paste a real customer review.",
    keywords: "testimonial quote customer",
    size: { w: 358, h: 110 },
    create: () => ({
      id: id("sh"),
      type: "shape",
      name: "Review",
      fill: "#f6f6f6",
      radius: 14,
      frame: at(358, 110),
      children: [
        ...[0, 1, 2, 3, 4].map((index) => ({ id: id("ic"), type: "icon" as const, icon: "star" as const, color: "#f5a524", frame: { x: 16 + index * 16, y: 16, w: 14, h: 14 } })),
        text("“Paste a real review from one of your customers here.”", { x: 16, y: 38, w: 326, h: 40 }, { size: 14, italic: true, lineHeight: 1.35 }),
        text("Customer name", { x: 16, y: 82, w: 200, h: 16 }, { size: 12, weight: 600, color: MUTED }),
      ],
    }),
  },
  {
    key: "goal-card",
    label: "Goal card",
    group: "Promotion",
    description: "A card with a title and a progress bar to free shipping.",
    keywords: "free shipping progress reward threshold",
    size: { w: 358, h: 96 },
    create: () => ({
      id: id("sh"),
      type: "shape",
      name: "Goal card",
      fill: "#f6f6f6",
      radius: 14,
      frame: at(358, 96),
      children: [
        { id: id("sh"), type: "shape", ellipse: true, fill: "#ffffff", frame: { x: 16, y: 16, w: 36, h: 36 }, children: [{ id: id("ic"), type: "icon", icon: "truck", color: INK, frame: { x: 8, y: 8, w: 20, h: 20 } }] },
        text("Free shipping", { x: 62, y: 18, w: 280, h: 20 }, { size: 15, weight: 700 }, true),
        { id: id("pg"), type: "progress", source: "rewards", amount: 5000, label: "{remaining} to go", doneLabel: "Unlocked", barHeight: 6, radius: 999, frame: { x: 16, y: 58, w: 326, h: 28 }, style: { size: 12 } },
      ],
    }),
  },
];

export const PALETTE: PaletteElement[] = [...BASE, ...MORE].sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));

export function searchElements(query: string): PaletteElement[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return PALETTE;
  return PALETTE.filter((element) => {
    const haystack = `${element.label} ${element.description} ${element.group} ${element.keywords ?? ""}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Space kept between the drawer's edges and what's placed on the canvas. */
export const SIDE_MARGIN = 16;

/**
 * A new layer of `element`, centered on (cx, cy) inside its parent (`bounds`
 * wide), at least `margin` from both edges; wider elements shrink to fit.
 */
export function placeElement(element: PaletteElement, cx: number, cy: number, bounds: { w: number } = { w: CANVAS_WIDTH }, margin = 0): CanvasElement {
  const side = Math.min(margin, bounds.w / 4);
  const room = bounds.w - side * 2;
  const created = element.create();
  const w = Math.round(Math.min(element.size.w, room));
  const x = Math.round(Math.min(Math.max(side, cx - w / 2), Math.max(side, bounds.w - side - w)));
  if (created.type === "shape" && created.list) {
    const laid = layoutList({ ...(created as ListFrame), frame: { x, y: 0, w, h: created.frame.h } });
    return { ...laid, frame: { ...laid.frame, x, y: Math.round(Math.max(0, cy - laid.frame.h / 2)) } };
  }
  const h = element.size.h;
  return { ...created, frame: { x, y: Math.round(Math.max(0, cy - h / 2)), w, h } };
}
