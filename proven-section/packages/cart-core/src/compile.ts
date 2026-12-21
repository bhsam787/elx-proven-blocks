/**
 * Publish step: a CartDesign → the storefront payload (`proven.cart`) and one
 * translations map per language (`proven.cart_t_<locale>`).
 *
 * - Hidden blocks and editor-only fields (layer names, product price
 *   snapshots, translations, meta) are dropped.
 * - `f` holds flags the Liquid embed reads, so it only prints the expensive
 *   bits (payment icons, express checkout buttons) when a block needs them.
 */
import type { Block, CartDesign, ProductRef } from "./types";
import { CART_SCHEMA } from "./types";
import { cleanCanvasBlock } from "./canvas";
import { CART_CSS_MAX, cleanCartCss } from "./customCss";
import { cleanPhone } from "./phone";

/** App-data metafield values are capped at 128 KB; keep some room. */
export const CART_METAFIELD_LIMIT = 120_000;

export interface CartFlags {
  /** A payments block (or canvas payments layer): the embed prints payment icons. */
  payments: boolean;
  /** Payment types of a "custom" payments block (else the store's enabled types). */
  pay?: string[];
  /** An express checkout block (prints additional checkout buttons). */
  express: boolean;
  /** A rewards goal with an auto-added gift. */
  gift: boolean;
  /** An items block with a low-stock flag (the embed prints inventory for cart lines). */
  stock?: boolean;
}

export interface CompiledCart extends Omit<CartDesign, "translations" | "meta"> {
  f: CartFlags;
}

function product(ref: ProductRef): ProductRef {
  // Snapshot prices are for the editor only: the storefront reads live data.
  const rest = { ...ref };
  delete rest.price;
  return rest;
}

function compileBlock(block: Block): Block {
  const copy = JSON.parse(JSON.stringify(block)) as Block & { name?: string };
  delete copy.name;
  switch (copy.type) {
    case "gift":
      copy.products = copy.products.map(product);
      break;
    case "upsell":
      copy.products = copy.products.map(product);
      break;
    case "addon":
      if (copy.product) copy.product = product(copy.product);
      break;
    case "rewards":
      copy.goals = copy.goals.map((goal) => (goal.gift ? { ...goal, gift: product(goal.gift) } : goal));
      break;
    case "canvas": {
      try {
        const clean = cleanCanvasBlock(copy);
        return { ...clean, children: clean.children.filter((child) => !child.hidden) };
      } catch {
        return { ...copy, children: [] };
      }
    }
  }
  return copy;
}

export function compileCart(design: CartDesign): CompiledCart {
  // A hidden rewards block still feeds the canvas tokens {goal} / {remaining}
  // (renderer and behavior skip hidden blocks), so it ships when there's a canvas.
  const hasCanvas = [...design.body, ...design.footer, ...design.empty].some((block) => block.type === "canvas" && !block.hidden);
  const visible = (blocks: Block[]) =>
    blocks.filter((block) => !block.hidden || (hasCanvas && block.type === "rewards")).map(compileBlock);
  const body = visible(design.body);
  const footer = visible(design.footer);
  const empty = visible(design.empty);
  const all = [...body, ...footer, ...empty];
  const compiled: CompiledCart = {
    v: CART_SCHEMA,
    tokens: design.tokens,
    behavior: design.behavior,
    header: design.header,
    body,
    footer,
    empty,
    f: {
      payments: all.some(
        (block) => block.type === "payments" || (block.type === "canvas" && JSON.stringify(block.children).includes('"type":"payments"')),
      ),
      express: all.some((block) => block.type === "express"),
      gift: all.some(
        (block) => block.type === "rewards" && !block.hidden && block.autoAdd && block.goals.some((goal) => goal.reward === "gift" && goal.gift),
      ),
    },
  };
  if (all.some((block) => block.type === "items" && block.lowStockAt && block.lowStockText)) compiled.f.stock = true;
  const custom = all.find((block) => block.type === "payments" && block.source === "custom");
  if (custom?.type === "payments" && custom.custom.length)
    compiled.f.pay = custom.custom.filter((type) => /^[a-z0-9_-]{2,40}$/i.test(type)).slice(0, 20);
  if (design.footerBox) compiled.footerBox = design.footerBox;
  const phone = cleanPhone(design);
  if (phone) compiled.phone = phone;
  const css = cleanCartCss(design.customCss);
  if (css) compiled.customCss = css;
  return compiled;
}

/** Translations per language, only non-empty entries (one metafield each). */
export function compileTranslations(design: CartDesign): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const [locale, map] of Object.entries(design.translations ?? {})) {
    if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})?$/.test(locale)) continue;
    const clean: Record<string, string> = {};
    for (const [key, text] of Object.entries(map ?? {})) if (typeof text === "string" && text.trim()) clean[key] = text;
    if (Object.keys(clean).length) out[locale] = clean;
  }
  return out;
}

/** UTF-8 size of a value as JSON. */
export function payloadBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export interface PublishCheck {
  ok: boolean;
  bytes: number;
  errors: string[];
}

/** Whether the compiled design and its translations fit Shopify's metafield limit. */
export function checkPublish(design: CartDesign): PublishCheck {
  const errors: string[] = [];
  const bytes = payloadBytes(compileCart(design));
  if (bytes > CART_METAFIELD_LIMIT)
    errors.push(`The drawer is too large to publish (${Math.round(bytes / 1024)} KB of ${Math.round(CART_METAFIELD_LIMIT / 1024)} KB). Remove some blocks, canvas layers or custom CSS.`);
  for (const [locale, map] of Object.entries(compileTranslations(design))) {
    const size = payloadBytes(map);
    if (size > CART_METAFIELD_LIMIT) errors.push(`The ${locale} translations are too large (${Math.round(size / 1024)} KB).`);
  }
  if ((design.customCss?.length ?? 0) > CART_CSS_MAX)
    errors.push(`Custom CSS is too long (${design.customCss!.length.toLocaleString()} of ${CART_CSS_MAX.toLocaleString()} characters).`);
  if (![...design.body, ...design.footer].some((block) => block.type === "items" && !block.hidden))
    errors.push("Add a Cart items block: shoppers need to see what's in their cart.");
  if (![...design.body, ...design.footer].some((block) => (block.type === "checkout" || (block.type === "button" && block.action === "checkout")) && !block.hidden))
    errors.push("Add a Checkout button.");
  return { ok: !errors.length, bytes, errors };
}

/** Numeric id from a GID ("gid://shopify/ProductVariant/123" → 123) or a number string. */
export function numericId(gid: string | number | undefined | null): number | null {
  if (gid === undefined || gid === null || gid === "") return null;
  const match = String(gid).match(/(\d+)$/);
  return match ? Number(match[1]) : null;
}
