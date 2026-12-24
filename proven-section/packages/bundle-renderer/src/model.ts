/**
 * ELX Bundles widget: data model shared by the storefront and the admin
 * preview. Pure (no DOM): products, the page payload, the effective bundle
 * (test variant + locale applied) and every displayed price.
 *
 * Every price comes from bundle-core/deal.ts, so the page shows what checkout
 * charges (percent deals are rounded down per cart line, like Shopify does). Fixed amounts in deals are in the shop currency and converted with
 * the presentment rate, like the Function does.
 */
import { applyDeal, percentOff, savingPercent } from "../../bundle-core/src/deal";
import type { Bundle, BundleCopy, BundleItem, CompiledBundle, Deal, Tier } from "../../bundle-core/src/types";

export interface Variant {
  id: string;
  title: string;
  /** Minor units (presentment). */
  price: number;
  compare?: number | null;
  available: boolean;
  options?: string[];
  image?: string | null;
}

export interface Product {
  id: string;
  handle: string;
  title: string;
  url?: string;
  image?: string | null;
  options?: { name: string; values: string[] }[];
  variants: Variant[];
  /** Variant selected on the page. */
  selected?: string | null;
}

/** The JSON the theme block prints (`blocks/bundle.liquid`). */
export interface Payload {
  /** The compiled bundle (metafield `proven.bundles`). */
  b: CompiledBundle;
  /** Locale overrides for the page language (`b.l[iso]`), picked in Liquid. */
  l?: NonNullable<CompiledBundle["l"]>[string] | null;
  /** The page's product. */
  p?: Product | null;
  /** Referenced products by id (set items, gifts, add-ons, box steps, get side). */
  ps?: Record<string, Product>;
  /** shop.money_format */
  mf?: string;
  /** cart currency */
  cur?: string;
  /** request.design_mode */
  dm?: boolean;
  /** routes.root_url */
  root?: string;
  /** Widget UI words in the page language (theme locale keys `elx_bundle.*`). */
  tx?: Record<string, string>;
}

export interface MoneyCtx {
  format: string;
  /** Presentment rate (shop → cart currency) for fixed deal amounts. */
  rate: number;
}

/* ------------------------------------------------------------------ money */

function group(cents: number, decimals: number, thousands: string, mark: string): string {
  const fixed = (Math.round(Number(cents) || 0) / 100).toFixed(decimals);
  const [whole, part] = fixed.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) + (part ? mark + part : "");
}
const STYLES: Record<string, [number, string, string]> = {
  amount: [2, ",", "."],
  amount_no_decimals: [0, ",", "."],
  amount_with_comma_separator: [2, ".", ","],
  amount_no_decimals_with_comma_separator: [0, ".", ","],
  amount_with_apostrophe_separator: [2, "'", "."],
  amount_no_decimals_with_space_separator: [0, " ", ","],
  amount_with_space_separator: [2, " ", ","],
  amount_with_period_and_space_separator: [2, " ", "."],
};

/** Formats minor units with the shop's money_format (port of ps-core `PS.money`). */
export function money(cents: number, format: string): string {
  const clean = String(format || "${{amount}}")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
  const value = Math.abs(Math.round(Number(cents) || 0));
  const match = clean.match(/\{\{\s*(\w+)\s*\}\}/);
  const style = (match && STYLES[match[1]]) || STYLES.amount;
  const out = match ? clean.replace(match[0], group(value, ...style)) : group(value, ...style);
  return (cents < 0 ? "−" : "") + out;
}

/* ------------------------------------------------------------------ deals */

/** A deal with fixed amounts converted to the presentment currency. */
export function presentDeal(deal: Deal | undefined, rate: number): Deal | undefined {
  if (!deal || (deal.type !== "amount" && deal.type !== "price") || !(rate > 0) || rate === 1) return deal;
  return { type: deal.type, value: Math.round((Number(deal.value) || 0) * rate) };
}

export interface Price {
  /** Sum of the units at their own price. */
  subtotal: number;
  /** Price after the deal (what checkout charges). */
  total: number;
  /** Shown struck through (subtotal, or the compare-at total when higher). */
  compare: number;
  saved: number;
  percent: number;
  units: number;
}

export function price(units: { id?: string; price: number; compare?: number | null }[], deal: Deal | undefined, m: MoneyCtx, useCompare = true): Price {
  const subtotal = units.reduce((sum, unit) => sum + unit.price, 0);
  // Units of the same variant are one cart line.
  const lines: Record<string, number> = {};
  units.forEach((unit, i) => {
    const key = unit.id ?? `#${i}`;
    lines[key] = (lines[key] || 0) + unit.price;
  });
  const total = deal?.type === "percent" ? subtotal - percentOff(deal.value, Object.values(lines)) : applyDeal(presentDeal(deal, m.rate), subtotal);
  const compareAt = useCompare ? units.reduce((sum, unit) => sum + Math.max(unit.price, unit.compare || 0), 0) : subtotal;
  const saved = subtotal - total;
  return { subtotal, total, compare: Math.max(subtotal, compareAt), saved, percent: savingPercent(deal, saved, subtotal), units: units.length };
}

/**
 * Price of a box with these sizes, worked out like the Function: a % covers every item; an amount off
 * or a fixed price covers full boxes (dearest items first), and the items left over fall to a smaller size.
 */
export function packPrice(units: Variant[], tiers: Tier[], m: MoneyCtx, useCompare = true): Price {
  const top = tiers.reduce<Tier | undefined>((best, tier) => (tier.qty <= units.length && tier.qty > (best?.qty ?? 0) ? tier : best), undefined);
  const deal = presentDeal(top?.deal, m.rate);
  const plain = price(units, deal?.type === "percent" ? deal : undefined, m, useCompare);
  if (!top || !deal || (deal.type !== "amount" && deal.type !== "price")) return plain;
  const boxes = Math.floor(units.length / top.qty);
  const sorted = [...units].sort((a, b) => b.price - a.price);
  const full = sorted.slice(0, boxes * top.qty).reduce((sum, unit) => sum + unit.price, 0);
  const paid = applyDeal({ type: deal.type, value: deal.value * boxes }, full);
  const rest = packPrice(sorted.slice(boxes * top.qty), tiers, m, useCompare);
  const total = paid + rest.total;
  const saved = plain.subtotal - total;
  return { ...plain, total, saved, percent: savingPercent(undefined, saved, plain.subtotal) };
}

/** "7.5" or "7,5", following the store's money format. */
export function percentText(value: number, format: string): string {
  const mark = STYLES[format.match(/\{\{\s*(\w+)\s*\}\}/)?.[1] || ""]?.[2] || ".";
  return String(value).replace(".", mark);
}

/* ----------------------------------------------------------------- tokens */

/** Fills {qty} {saved} {percent} {unit} {total} {left} {buy} {get} in merchant copy. */
export function fill(text: string | undefined, vars: Record<string, string | number>): string {
  return String(text || "").replace(/\{(\w+)\}/g, (all, key: string) => (key in vars ? String(vars[key]) : all));
}

/* ------------------------------------------------------- effective bundle */

export type View = Omit<CompiledBundle, "l" | "t"> & { copy: BundleCopy };

/** Merges the test variant's patch and the page locale's copy into the bundle. */
export function effective(b: CompiledBundle, variant: string, locale?: Payload["l"]): View {
  const patch = variant && variant !== "main" && variant !== "holdout" ? b.t?.variants.find((v) => v.id === variant)?.patch : undefined;
  const view: View = { ...b, copy: { ...(b.copy || {}) } };
  delete (view as Partial<CompiledBundle>).l;
  delete (view as Partial<CompiledBundle>).t;
  if (patch) {
    const keys = ["tiers", "items", "deal", "bxgy", "box", "copy", "design"] as const;
    for (const key of keys) {
      const value = (patch as Partial<Pick<Bundle, (typeof keys)[number]>>)[key];
      if (value === undefined) continue;
      if (key === "design" || key === "copy") Object.assign(view, { [key]: { ...(view[key] as object), ...(value as object) } });
      else Object.assign(view, { [key]: value });
    }
  }
  if (locale) {
    if (locale.copy) {
      const { button, unit, ...copy } = stripBlank(locale.copy) as BundleCopy;
      view.copy = { ...view.copy, ...copy };
      if (button || unit) view.design = { ...view.design, ...(button ? { buttonLabel: button } : {}), ...(unit ? { unitLabel: unit } : {}) };
    }
    const tiers = locale.tiers;
    if (tiers) {
      const tr = (list?: Tier[]) => list?.map((tier) => (tiers[tier.id] ? { ...tier, ...stripBlank(tiers[tier.id]) } : tier));
      view.tiers = tr(view.tiers);
      if (view.box) view.box = { ...view.box, tiers: tr(view.box.tiers) || [] };
    }
  }
  return view;
}

function stripBlank<T extends object>(value: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, v] of Object.entries(value)) if (v !== "" && v !== null && v !== undefined) (out as Record<string, unknown>)[key] = v;
  return out;
}

/** Is the bundle live now (rules.startsAt / endsAt)? */
export function isLive(b: Pick<Bundle, "rules">, now = Date.now()): boolean {
  const from = b.rules?.startsAt ? Date.parse(b.rules.startsAt) : NaN;
  const to = b.rules?.endsAt ? Date.parse(b.rules.endsAt) : NaN;
  return !(from > now) && !(to <= now);
}

/** Variants of an item the shopper may pick (BundleItem.variantIds limits them). */
export function itemVariants(product: Product | undefined, item?: Pick<BundleItem, "variantIds">): Variant[] {
  if (!product) return [];
  const allowed = item?.variantIds?.length ? new Set(item.variantIds.map(String)) : null;
  const list = product.variants.filter((v) => !allowed || allowed.has(String(v.id)));
  return list.length ? list : product.variants;
}

/** First available variant (or the page's selected one when allowed). */
export function defaultVariant(product: Product | undefined, item?: Pick<BundleItem, "variantIds">): Variant | undefined {
  const list = itemVariants(product, item);
  return list.find((v) => String(v.id) === String(product?.selected)) || list.find((v) => v.available) || list[0];
}
