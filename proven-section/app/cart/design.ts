/**
 * Editor-side helpers for a CartDesign: starting points (templates, blank,
 * canvas), normalizing stored JSON, and block moves across zones. Pure (no
 * DOM, no React): used by the server and the editor.
 */
import type { Block, BlockType, CartDesign, Zone } from "../../packages/cart-core/src/types";
import { CART_SCHEMA } from "../../packages/cart-core/src/types";
import {
  BLOCK_META,
  canAdd,
  defaultBehavior,
  defaultDesign,
  defaultHeader,
  defaultTokens,
  duplicateBlock,
  newBlock,
} from "../../packages/cart-core/src/blocks";
import { canvasStarter } from "../../packages/cart-core/src/canvas";

export interface CartTemplate {
  id: string;
  name: string;
  tagline: string;
  vertical: string;
  /** Proof lines from our winning tests (industries only). */
  proven?: string[];
  /** "proven": rebuilds one winning A/B variant; "style": a look. */
  group?: "style" | "proven";
  design: CartDesign;
}

/*
 * Templates are written by another work stream: read them only if the file
 * exists (an empty or missing list falls back to the default design).
 */
const templateModules = import.meta.glob<{ CART_TEMPLATES?: CartTemplate[] }>(
  "../../packages/cart-core/src/templates/index.ts",
  { eager: true },
);

export function cartTemplates(): CartTemplate[] {
  const list = Object.values(templateModules)[0]?.CART_TEMPLATES;
  return Array.isArray(list) ? list.filter((item) => item && item.id && item.design) : [];
}

export const findTemplate = (id: string) => cartTemplates().find((template) => template.id === id);

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A new drawer's design: a template id, "blank" (only the header, no blocks), or "canvas". */
export function startDesign(start: string): { design: CartDesign; name: string; template: string | null } {
  const template = findTemplate(start);
  if (template)
    return {
      design: normalizeDesign({ ...clone(template.design), meta: { template: template.id } }),
      name: template.name,
      template: template.id,
    };
  const design = defaultDesign();
  if (start === "canvas") {
    // The body keeps the cart lines; a canvas block on top to design freely.
    design.body = [...canvasStarter().slice(0, 1), ...design.body.filter((block) => block.type !== "announcement")];
    return { design, name: "Canvas drawer", template: null };
  }
  // Blank means blank: publishing still asks for cart items and a checkout button.
  return { design: { ...design, body: [], footer: [], empty: [] }, name: "My cart drawer", template: null };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function cleanBlocks(input: unknown, zone: Zone): Block[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Block[] = [];
  for (const raw of input) {
    if (!isObject(raw) || typeof raw.type !== "string" || !(raw.type in BLOCK_META)) continue;
    const type = raw.type as BlockType;
    if (!BLOCK_META[type].zones.includes(zone)) continue;
    // Fill fields a newer block type added, keep everything stored.
    const base = newBlock(type, typeof raw.id === "string" && raw.id ? raw.id : undefined) as unknown as Record<string, unknown>;
    const block = { ...base, ...raw } as unknown as Block;
    if (seen.has(block.id)) block.id = duplicateBlock(block).id;
    seen.add(block.id);
    out.push(block);
  }
  return out;
}

/** Any stored JSON → a complete CartDesign (missing parts from the defaults). */
export function normalizeDesign(input: unknown): CartDesign {
  if (!isObject(input)) return defaultDesign();
  const fallback = defaultDesign();
  const design: CartDesign = {
    v: CART_SCHEMA,
    tokens: { ...defaultTokens(), ...(isObject(input.tokens) ? input.tokens : {}) } as CartDesign["tokens"],
    behavior: { ...defaultBehavior(), ...(isObject(input.behavior) ? input.behavior : {}) } as CartDesign["behavior"],
    header: { ...defaultHeader(), ...(isObject(input.header) ? input.header : {}) } as CartDesign["header"],
    body: Array.isArray(input.body) ? cleanBlocks(input.body, "body") : fallback.body,
    footer: Array.isArray(input.footer) ? cleanBlocks(input.footer, "footer") : fallback.footer,
    empty: Array.isArray(input.empty) ? cleanBlocks(input.empty, "empty") : fallback.empty,
  };
  if (isObject(input.footerBox)) design.footerBox = input.footerBox as CartDesign["footerBox"];
  if (isObject(input.phone)) design.phone = input.phone as CartDesign["phone"];
  if (typeof input.customCss === "string") design.customCss = input.customCss;
  if (isObject(input.translations)) {
    const translations: Record<string, Record<string, string>> = {};
    for (const [locale, map] of Object.entries(input.translations))
      if (isObject(map))
        translations[locale] = Object.fromEntries(
          Object.entries(map).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
        );
    design.translations = translations;
  }
  if (isObject(input.meta)) design.meta = input.meta as CartDesign["meta"];
  return design;
}

// ---------------------------------------------------------------------------
// Block operations (immutable)
// ---------------------------------------------------------------------------

export const ZONES: Zone[] = ["body", "footer", "empty"];

export const ZONE_LABEL: Record<Zone, string> = {
  body: "Body",
  footer: "Footer",
  empty: "Empty cart",
};

export const ZONE_HELP: Record<Zone, string> = {
  body: "Scrolls: cart lines, rewards, upsells.",
  footer: "Sticks to the bottom: totals and checkout.",
  empty: "Shown instead of body and footer while the cart is empty.",
};

export function locateBlock(design: CartDesign, id: string): { zone: Zone; index: number; block: Block } | null {
  for (const zone of ZONES) {
    const index = design[zone].findIndex((block) => block.id === id);
    if (index >= 0) return { zone, index, block: design[zone][index] };
  }
  return null;
}

export function updateBlock(design: CartDesign, id: string, patch: (block: Block) => Block): CartDesign {
  const at = locateBlock(design, id);
  if (!at) return design;
  const list = [...design[at.zone]];
  list[at.index] = patch(at.block);
  return { ...design, [at.zone]: list };
}

export function removeBlock(design: CartDesign, id: string): CartDesign {
  const at = locateBlock(design, id);
  if (!at) return design;
  return { ...design, [at.zone]: design[at.zone].filter((block) => block.id !== id) };
}

export function insertBlock(design: CartDesign, zone: Zone, block: Block, index?: number): CartDesign {
  const list = [...design[zone]];
  list.splice(index ?? list.length, 0, block);
  return { ...design, [zone]: list };
}

export function duplicateInPlace(design: CartDesign, id: string): CartDesign {
  const at = locateBlock(design, id);
  if (!at) return design;
  const copy = duplicateBlock(at.block);
  if (copy.name) copy.name = `${copy.name} copy`;
  return insertBlock(design, at.zone, copy, at.index + 1);
}

/** Whether a block may move to `zone` (its allowed zones; "single" blocks stay unique). */
export function canMoveTo(design: CartDesign, id: string, zone: Zone): boolean {
  const at = locateBlock(design, id);
  if (!at) return false;
  if (at.zone === zone) return true;
  const meta = BLOCK_META[at.block.type];
  if (!meta.zones.includes(zone)) return false;
  // A "single" block coming from the empty state may not double one in the cart.
  if (meta.single && at.zone === "empty" && zone !== "empty")
    return ![...design.body, ...design.footer].some((block) => block.type === at.block.type);
  return true;
}

/** Moves a block to `zone` at `index` (index in the target list without the block). */
export function moveBlock(design: CartDesign, id: string, zone: Zone, index: number): CartDesign {
  const at = locateBlock(design, id);
  if (!at || !canMoveTo(design, id, zone)) return design;
  const without = removeBlock(design, id);
  return insertBlock(without, zone, at.block, Math.max(0, Math.min(index, without[zone].length)));
}

export function addable(design: CartDesign, zone: Zone): BlockType[] {
  return (Object.keys(BLOCK_META) as BlockType[]).filter((type) => canAdd(design, type, zone));
}

export function blockName(block: Block): string {
  return block.name || BLOCK_META[block.type]?.label || block.type;
}

/** Why a block shows nothing on the store yet (the editor's preview fills it with samples); null = it's ready. */
export function emptyReason(block: Block): string | null {
  switch (block.type) {
    case "addon":
      return block.product ? null : "Pick a product";
    case "gift":
      return block.products.length ? null : "Pick the gifts";
    case "upsell":
      if (block.source === "products") return block.products.length ? null : "Pick products";
      return block.source === "collection" && !block.collection ? "Pick a collection" : null;
    case "rewards":
      return block.goals.length ? null : "Add a goal";
    case "canvas":
      return block.children.length ? null : "Add something to the canvas";
    default:
      return null;
  }
}

/** A short line under a block's name in the list. */
export function blockSummary(block: Block): string {
  switch (block.type) {
    case "announcement":
      return block.items.map((item) => item.text).filter(Boolean).join(" · ");
    case "rewards":
      return `${block.goals.length} goal${block.goals.length === 1 ? "" : "s"} · ${block.look}`;
    case "gift":
      return block.products.length ? `${block.products.length} gift product${block.products.length === 1 ? "" : "s"}` : "No gift products yet";
    case "upsell":
      return block.source === "recommendations"
        ? "Shopify recommendations"
        : block.source === "collection"
          ? (block.collection?.title ?? "No collection yet")
          : `${block.products.length} picked product${block.products.length === 1 ? "" : "s"}`;
    case "addon":
      return block.product ? `${block.title} · ${block.product.title}` : `${block.title} · no product yet`;
    case "checkout":
    case "button":
      return block.label;
    case "text":
    case "savings":
    case "notice":
      return block.text;
    case "banner":
      return block.title;
    case "discount":
    case "note":
      return block.label;
    case "countdown":
      return block.mode === "reserve" ? `Reserved for ${block.minutes} min` : "Fixed deadline";
    case "trust":
      return block.items.map((item) => item.title).join(" · ");
    case "canvas":
      return `${block.children.length} layer${block.children.length === 1 ? "" : "s"}`;
    case "spacer":
      return `${block.height}px`;
    default:
      return BLOCK_META[block.type]?.description ?? "";
  }
}

export { BLOCK_META, newBlock, defaultDesign, canAdd };

/** JSON with sorted keys and no undefined: compares designs whatever their key order (jsonb reorders keys). */
export function stableJson(value: unknown): string {
  const sort = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sort);
    if (input && typeof input === "object")
      return Object.fromEntries(
        Object.keys(input as Record<string, unknown>)
          .filter((key) => (input as Record<string, unknown>)[key] !== undefined)
          .sort()
          .map((key) => [key, sort((input as Record<string, unknown>)[key])]),
      );
    return input;
  };
  return JSON.stringify(sort(value));
}

/** Whether the draft differs from what was published. */
export const changedSincePublish = (draft: CartDesign, published: unknown) =>
  Boolean(published) && stableJson(draft) !== stableJson(normalizeDesign(published));
