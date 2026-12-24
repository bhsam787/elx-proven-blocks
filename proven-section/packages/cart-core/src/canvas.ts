/**
 * Canvas block elements: free-form, Figma-like layers inside a `CanvasBlock`.
 *
 * A canvas is designed at the reference width CANVAS_WIDTH (390) with a fixed
 * height; the renderer scales every frame, font size and radius with the real
 * column width (container query units), so it looks the same in a 340px and a
 * 600px drawer. Frames are relative to the parent layer (the canvas or a
 * shape holding children). Later siblings paint on top.
 *
 * Pure TS, no DOM: shared by the admin editor and the storefront renderer.
 */
import type {
  CanvasBlock,
  Color,
  IconName,
  ImageRef,
  ProductRef,
  TextStyle,
} from "./types";

/** Reference width of a canvas block; frames scale with the real drawer width. */
export const CANVAS_WIDTH = 390;

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What tapping a layer does. "close" closes the drawer, "cart" goes to /cart. */
export type CanvasAction = "none" | "link" | "close" | "checkout" | "cart";

/** Opacity, rotation, shadow, blur… of any layer (Figma's layer + effects panels). */
export interface LayerEffects {
  /** 0–1. */
  opacity?: number;
  /** Degrees, clockwise. */
  rotate?: number;
  shadow?: "soft" | "medium" | "strong" | "custom";
  shadowX?: number;
  shadowY?: number;
  shadowBlur?: number;
  shadowColor?: Color;
  /** Layer blur, px. */
  blur?: number;
  /** Frosted glass: blurs what is behind the layer, px. */
  backdropBlur?: number;
  blend?: "multiply" | "screen" | "overlay" | "darken" | "lighten";
  flipX?: boolean;
}

/** The box of any layer: fill, corners, border, padding and where the content sits. */
export interface LayerBox {
  background?: Color;
  radius?: number;
  borderWidth?: number;
  borderColor?: Color;
  /** [top, right, bottom, left], px at the reference width. */
  padding?: [number, number, number, number];
  alignX?: "start" | "center" | "end";
  alignY?: "start" | "center" | "end";
}

/** Smart list: a shape that lays its children out one after another (auto layout). */
export interface ListLayout {
  direction: "column" | "row" | "grid";
  /** Space between items, px at the reference width. */
  gap: number;
  /** Grid only. */
  columns?: number;
  /** A thin line between items (in the middle of the gap). */
  divider?: Color;
}

export interface CanvasElementBase {
  id: string;
  type: string;
  /** Layer name in the editor. */
  name?: string;
  hidden?: boolean;
  /** Editor only: can't be picked or moved on the stage. */
  locked?: boolean;
  frame: Frame;
  effects?: LayerEffects;
  box?: LayerBox;
  /** Tap action (buttons default to "link"). */
  action?: CanvasAction;
  /** URL for action "link". */
  link?: string;
  newTab?: boolean;
}

/** Text or heading. Tokens: {count} {subtotal} {total} {savings} {remaining} {goal} {amount}. */
export interface TextElement extends CanvasElementBase {
  type: "text";
  text: string;
  heading?: boolean;
  style?: TextStyle;
}

export interface ImageElement extends CanvasElementBase {
  type: "image";
  image?: ImageRef;
  fit?: "cover" | "contain";
  radius?: number;
}

/** Rectangle / ellipse; with children it is a frame (group), with `list` a smart list. */
export interface ShapeElement extends CanvasElementBase {
  type: "shape";
  fill?: Color;
  gradient?: { from: Color; to: Color; angle: number };
  radius?: number;
  borderWidth?: number;
  borderColor?: Color;
  borderStyle?: "solid" | "dashed" | "dotted";
  ellipse?: boolean;
  /** Cuts off the parts of inner layers that stick out. */
  clip?: boolean;
  list?: ListLayout;
  children?: CanvasElement[];
}

export interface ButtonElement extends CanvasElementBase {
  type: "button";
  label: string;
  variant: "filled" | "outline" | "text";
  background?: Color;
  color?: Color;
  radius?: number;
  icon?: IconName;
  style?: TextStyle;
}

export interface IconElement extends CanvasElementBase {
  type: "icon";
  icon: IconName;
  color?: Color;
}

export interface BadgeElement extends CanvasElementBase {
  type: "badge";
  text: string;
  background?: Color;
  color?: Color;
  radius?: number;
  style?: TextStyle;
}

export interface DividerElement extends CanvasElementBase {
  type: "divider";
  color?: Color;
  thickness: number;
  vertical?: boolean;
  dashed?: boolean;
}

/**
 * Progress bar. "rewards": towards the next goal of the drawer's rewards
 * block (else `amount`); "amount": towards its own `amount`.
 */
export interface ProgressElement extends CanvasElementBase {
  type: "progress";
  source: "rewards" | "amount";
  /** Goal, shop currency minor units. */
  amount?: number;
  basis?: "subtotal" | "total";
  /** Above the bar. Tokens {remaining} {goal} are this bar's own. "" hides it. */
  label?: string;
  doneLabel?: string;
  barHeight?: number;
  barColor?: Color;
  trackColor?: Color;
  radius?: number;
  style?: TextStyle;
}

export interface CountdownElement extends CanvasElementBase {
  type: "countdown";
  /** "reserve": a per-visit timer; "deadline": a fixed date and time. */
  mode: "reserve" | "deadline";
  minutes: number;
  /** ISO date-time (deadline). */
  endsAt?: string;
  /** Token {time}. */
  text: string;
  endedText: string;
  look: "text" | "boxes";
  boxColor?: Color;
  boxText?: Color;
  style?: TextStyle;
}

export interface PaymentsElement extends CanvasElementBase {
  type: "payments";
  /** "auto" = the store's enabled payment types. */
  source: "auto" | "custom";
  custom: string[];
  /** Icon height, px at the reference width. */
  size: number;
  align: "left" | "center" | "right";
  grayscale: boolean;
}

/** "Apply code" chip: a tap applies `code` to the cart. */
export interface DiscountChipElement extends CanvasElementBase {
  type: "discount";
  code: string;
  /** Token {code}. */
  label: string;
  /** Shown once the code is on the cart. */
  appliedLabel: string;
  background?: Color;
  color?: Color;
  radius?: number;
  dashed?: boolean;
  icon?: IconName;
  style?: TextStyle;
}

/** A picked product with an add button. */
export interface ProductCardElement extends CanvasElementBase {
  type: "product";
  product?: ProductRef;
  layout: "row" | "stack";
  buttonLabel: string;
  showPrice: boolean;
  showImage: boolean;
  background?: Color;
  buttonColor?: Color;
  buttonText?: Color;
  radius?: number;
  titleStyle?: TextStyle;
}

export type CanvasElement =
  | TextElement
  | ImageElement
  | ShapeElement
  | ButtonElement
  | IconElement
  | BadgeElement
  | DividerElement
  | ProgressElement
  | CountdownElement
  | PaymentsElement
  | DiscountChipElement
  | ProductCardElement;

export type CanvasElementType = CanvasElement["type"];

export const CANVAS_ELEMENT_LABELS: Record<CanvasElementType, string> = {
  text: "Text",
  image: "Image",
  shape: "Shape",
  button: "Button",
  icon: "Icon",
  badge: "Badge",
  divider: "Divider",
  progress: "Progress bar",
  countdown: "Countdown",
  payments: "Payment icons",
  discount: "Discount chip",
  product: "Product card",
};

/** Layer name: its own, else a short description of what it is. */
export function elementLabel(element: CanvasElement): string {
  if (element.name) return element.name;
  if (element.type === "text") {
    const text = element.text.replace(/\s+/g, " ").trim();
    return text ? (text.length > 28 ? `${text.slice(0, 27)}…` : text) : element.heading ? "Heading" : "Text";
  }
  if (element.type === "shape") return element.list ? "List" : element.children?.length ? "Frame" : "Shape";
  if (element.type === "button") return element.label || "Button";
  if (element.type === "product") return element.product?.title || "Product card";
  return CANVAS_ELEMENT_LABELS[element.type] ?? "Layer";
}

/** Children of a layer (only shapes hold layers). */
export const childrenOf = (element: CanvasElement): CanvasElement[] =>
  element.type === "shape" ? (element.children ?? []) : [];

/** Every layer in the tree, parents first. */
export function walkElements(
  elements: CanvasElement[],
  visit: (element: CanvasElement, parent: CanvasElement | null) => void,
  parent: CanvasElement | null = null,
): void {
  for (const element of elements) {
    visit(element, parent);
    walkElements(childrenOf(element), visit, element);
  }
}

/** A short random id, e.g. "tx_k3p9q2". */
export function canvasId(prefix = "el"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

/** A deep copy with fresh ids (paste, duplicate). */
export function cloneElement<T extends CanvasElement>(element: T): T {
  const copy = structuredClone(element) as T;
  const renew = (node: CanvasElement) => {
    node.id = canvasId(node.id.split("_")[0] || "el");
    childrenOf(node).forEach(renew);
  };
  renew(copy);
  return copy;
}

// ---------------------------------------------------------------------------
// Translations: keys "<blockId>.children.<elementId>.<field>"
// ---------------------------------------------------------------------------

const TEXT_FIELDS: Partial<Record<CanvasElementType, string[]>> = {
  text: ["text"],
  button: ["label"],
  badge: ["text"],
  progress: ["label", "doneLabel"],
  countdown: ["text", "endedText"],
  discount: ["label", "appliedLabel"],
  product: ["buttonLabel"],
};

/** Every translatable text of a canvas block. */
export function canvasTexts(block: CanvasBlock): { key: string; label: string; value: string }[] {
  const out: { key: string; label: string; value: string }[] = [];
  walkElements(block.children, (element) => {
    for (const field of TEXT_FIELDS[element.type] ?? []) {
      const value = (element as unknown as Record<string, unknown>)[field];
      if (typeof value === "string" && value.trim())
        out.push({
          key: `${block.id}.children.${element.id}.${field}`,
          label: `${block.name || "Canvas"} · ${elementLabel(element)}${field === "text" || field === "label" ? "" : ` (${field})`}`,
          value,
        });
    }
  });
  return out;
}

/** The block with its texts replaced by `map` (missing keys keep the original). */
export function applyCanvasTranslations(block: CanvasBlock, map: Record<string, string>): CanvasBlock {
  const translate = (element: CanvasElement): CanvasElement => {
    const fields = TEXT_FIELDS[element.type] ?? [];
    let next = element;
    for (const field of fields) {
      const value = map[`${block.id}.children.${element.id}.${field}`];
      const original = (element as unknown as Record<string, unknown>)[field];
      if (value?.trim() && typeof original === "string" && original.trim()) next = { ...next, [field]: value } as CanvasElement;
    }
    if (next.type === "shape" && next.children) next = { ...next, children: next.children.map(translate) };
    return next;
  };
  return { ...block, children: block.children.map(translate) };
}

// ---------------------------------------------------------------------------
// Validation (the save action and compile run every canvas through this)
// ---------------------------------------------------------------------------

const MAX_LAYERS = 300;
const MAX_DEPTH = 6;
const KNOWN = new Set(Object.keys(CANVAS_ELEMENT_LABELS));
const finite = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/**
 * A canvas block made safe to store: known element types only, numeric
 * frames, a sane height, at most MAX_LAYERS layers and MAX_DEPTH levels.
 * Throws when the input isn't a canvas block at all.
 */
export function cleanCanvasBlock(input: unknown): CanvasBlock {
  const block = input as CanvasBlock;
  if (!block || typeof block !== "object" || block.type !== "canvas" || typeof block.id !== "string")
    throw new Error("Not a canvas block");
  let count = 0;
  const clean = (list: unknown, depth: number): CanvasElement[] => {
    if (!Array.isArray(list) || depth > MAX_DEPTH) return [];
    const out: CanvasElement[] = [];
    for (const raw of list) {
      const element = raw as CanvasElement;
      if (!element || typeof element !== "object" || !KNOWN.has(element.type) || typeof element.id !== "string") continue;
      if (++count > MAX_LAYERS) break;
      const frame = element.frame ?? { x: 0, y: 0, w: 100, h: 40 };
      const next = {
        ...element,
        frame: {
          x: Math.round(finite(frame.x, 0)),
          y: Math.round(finite(frame.y, 0)),
          w: Math.max(1, Math.round(finite(frame.w, 100))),
          h: Math.max(1, Math.round(finite(frame.h, 40))),
        },
      } as CanvasElement;
      if (next.type === "shape" && next.children) next.children = clean(next.children, depth + 1);
      out.push(next);
    }
    return out;
  };
  return {
    ...block,
    height: Math.min(4000, Math.max(24, Math.round(finite(block.height, 200)))),
    children: clean(block.children, 0),
  };
}

// ---------------------------------------------------------------------------
// Starters ("Start on canvas" in the template gallery / block picker)
// ---------------------------------------------------------------------------

const INK = "#1a1a1a";

/**
 * One or two good-looking canvas blocks to start from: a promo hero and a
 * rewards card with a progress bar bound to the drawer's rewards goal.
 * Fresh ids on every call.
 */
export function canvasStarter(): CanvasBlock[] {
  const hero: CanvasBlock = {
    id: canvasId("cv"),
    type: "canvas",
    name: "Promo hero",
    height: 168,
    background: "",
    children: [
      {
        id: canvasId("sh"),
        type: "shape",
        name: "Card",
        frame: { x: 16, y: 8, w: 358, h: 152 },
        gradient: { from: "#1f2a44", to: "#3b4f7d", angle: 135 },
        radius: 16,
        clip: true,
        children: [
          {
            id: canvasId("bd"),
            type: "badge",
            text: "Members' week",
            frame: { x: 20, y: 20, w: 116, h: 24 },
            background: "rgba(255,255,255,0.16)",
            color: "#ffffff",
            radius: 999,
            style: { size: 12, weight: 600 },
          },
          {
            id: canvasId("tx"),
            type: "text",
            heading: true,
            text: "Add one more, ship it free",
            frame: { x: 20, y: 54, w: 250, h: 52 },
            style: { size: 21, weight: 700, color: "#ffffff", lineHeight: 1.2 },
          },
          {
            id: canvasId("tx"),
            type: "text",
            text: "You're {remaining} away from free shipping.",
            frame: { x: 20, y: 110, w: 250, h: 22 },
            style: { size: 13, color: "rgba(255,255,255,0.8)" },
          },
          {
            id: canvasId("ic"),
            type: "icon",
            icon: "truck",
            color: "#ffffff",
            frame: { x: 290, y: 46, w: 48, h: 48 },
            effects: { opacity: 0.9 },
          },
        ],
      },
    ],
  };
  const rewards: CanvasBlock = {
    id: canvasId("cv"),
    type: "canvas",
    name: "Rewards card",
    height: 132,
    background: "",
    children: [
      {
        id: canvasId("sh"),
        type: "shape",
        name: "Card",
        frame: { x: 16, y: 8, w: 358, h: 116 },
        fill: "#f6f6f4",
        radius: 14,
        borderWidth: 1,
        borderColor: "#e6e4df",
        children: [
          {
            id: canvasId("ic"),
            type: "icon",
            icon: "gift",
            color: INK,
            frame: { x: 16, y: 16, w: 24, h: 24 },
          },
          {
            id: canvasId("tx"),
            type: "text",
            heading: true,
            text: "Your rewards",
            frame: { x: 50, y: 16, w: 200, h: 24 },
            style: { size: 15, weight: 700, color: INK },
          },
          {
            id: canvasId("pg"),
            type: "progress",
            source: "rewards",
            amount: 5000,
            label: "Spend {remaining} more to unlock free shipping",
            doneLabel: "Free shipping unlocked",
            frame: { x: 16, y: 52, w: 326, h: 40 },
            barHeight: 8,
            radius: 999,
            style: { size: 13, color: "#4a4a4a" },
          },
          {
            id: canvasId("tx"),
            type: "text",
            text: "{count} items · {subtotal}",
            frame: { x: 16, y: 94, w: 326, h: 18 },
            style: { size: 12, color: "#6b6b6b" },
          },
        ],
      },
    ],
  };
  return [hero, rewards];
}
