import {
  CANVAS_WIDTH,
  canvasId,
  type CanvasElement,
  type Frame,
  type ShapeElement,
} from "../../../packages/cart-core/src/canvas";
import { layoutList, type ListFrame } from "./lists";

/** An element merchants drag onto the canvas from the Elements panel. */
export interface PaletteElement {
  key: string;
  label: string;
  group: "Text" | "Shapes & media" | "Buttons" | "Cart" | "Layouts";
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

export const PALETTE: PaletteElement[] = [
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
