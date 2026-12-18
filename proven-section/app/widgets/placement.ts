/**
 * Placement: the merchant's own tags for a section (to organize My sections)
 * and its "Show on" rules (where it renders on the storefront).
 *
 * Stored with the settings under `__place` (like the Design tab's `__design`),
 * so undo/redo, Save and Duplicate carry it with no extra column. Tags stay in
 * the admin; the rules go to the storefront as the widget's `r` (see
 * `storefrontRule` and blocks/proven-section.liquid).
 */
import type { PageKind } from "../sections/catalog";

export const PLACE_KEY = "__place";

/** Shopify's `request.page_type` values a merchant can pick. */
export const PAGE_TYPES = [
  { value: "product", label: "Product pages", short: "Product pages" },
  { value: "collection", label: "Collection pages", short: "Collections" },
  { value: "cart", label: "Cart page", short: "Cart" },
  { value: "index", label: "Home page", short: "Home" },
  { value: "search", label: "Search results", short: "Search" },
  { value: "blog", label: "Blogs and articles", short: "Blog" },
  { value: "page", label: "Content pages", short: "Pages" },
] as const;
export type PageType = (typeof PAGE_TYPES)[number]["value"];
const PAGE_VALUES = new Set<string>(PAGE_TYPES.map((page) => page.value));

export type PlaceRef = { id: string; handle: string; title: string };
export type Placement = {
  /** Admin-only labels, e.g. "Black Friday", "PDP". */
  tags?: string[];
  /** Page types; none = every page the block is on. */
  pages?: PageType[];
  /** Only products in these collections (and these collection pages). */
  collections?: PlaceRef[];
  /** Only these products. */
  products?: PlaceRef[];
  /** Only products with one of these tags. */
  productTags?: string[];
};

const LIMITS = { tags: 20, collections: 50, products: 100, productTags: 30 };

const cleanText = (value: unknown, max = 40) =>
  typeof value === "string" ? value.replace(/[|\s]+/g, " ").trim().slice(0, max) : "";

const uniqueTexts = (input: unknown, limit: number) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of Array.isArray(input) ? input : []) {
    const text = cleanText(item);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
};

const cleanRefs = (input: unknown, limit: number): PlaceRef[] => {
  const seen = new Set<string>();
  const out: PlaceRef[] = [];
  for (const item of Array.isArray(input) ? input : []) {
    const ref = item as Partial<PlaceRef> | null;
    const handle = typeof ref?.handle === "string" ? ref.handle.trim().toLowerCase() : "";
    if (!handle || /[|\s]/.test(handle) || seen.has(handle)) continue;
    seen.add(handle);
    out.push({ id: String(ref?.id ?? ""), handle, title: cleanText(ref?.title, 120) || handle });
    if (out.length >= limit) break;
  }
  return out;
};

/** A safe copy (unknown keys, bad values and duplicates dropped); undefined when empty. */
export function cleanPlacement(input: unknown): Placement | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const place: Placement = {};
  const tags = uniqueTexts(raw.tags, LIMITS.tags);
  if (tags.length) place.tags = tags;
  const pages = (Array.isArray(raw.pages) ? raw.pages : []).filter(
    (page, index, all): page is PageType => typeof page === "string" && PAGE_VALUES.has(page) && all.indexOf(page) === index,
  );
  if (pages.length) place.pages = pages;
  const collections = cleanRefs(raw.collections, LIMITS.collections);
  if (collections.length) place.collections = collections;
  const products = cleanRefs(raw.products, LIMITS.products);
  if (products.length) place.products = products;
  const productTags = uniqueTexts(raw.productTags, LIMITS.productTags);
  if (productTags.length) place.productTags = productTags;
  return Object.keys(place).length ? place : undefined;
}

export const placementOf = (settings: Record<string, unknown> | null | undefined): Placement =>
  cleanPlacement(settings?.[PLACE_KEY]) ?? {};

export const hasItemRules = (place: Placement) =>
  Boolean(place.collections?.length || place.products?.length || place.productTags?.length);

export const hasRules = (place: Placement) => Boolean(place.pages?.length) || hasItemRules(place);

/**
 * The storefront rule (`r` in the widgets metafield), or undefined when the
 * section shows wherever its block is. Lists are "|a|b|" strings so Liquid can
 * test one with `contains "|handle|"`. Product tags are lowercase (Liquid
 * downcases the product's tags before comparing).
 */
export function storefrontRule(place: Placement) {
  if (!hasRules(place)) return undefined;
  const list = (items: string[]) => (items.length ? `|${items.join("|")}|` : "");
  return {
    // "Blogs and articles" covers both page types.
    ...(place.pages?.length ? { p: list(place.pages.flatMap((page) => (page === "blog" ? ["blog", "article"] : [page]))) } : {}),
    ...(hasItemRules(place)
      ? {
          i: 1,
          c: list((place.collections ?? []).map((item) => item.handle)),
          h: list((place.products ?? []).map((item) => item.handle)),
          g: list((place.productTags ?? []).map((tag) => tag.toLowerCase())),
        }
      : {}),
  };
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One line for lists: "Product pages · Winter collection · tagged merino". */
export function describePlacement(place: Placement): string {
  if (!hasRules(place)) return "Every page it's added to";
  const parts: string[] = [];
  if (place.pages?.length)
    parts.push(place.pages.map((page) => PAGE_TYPES.find((item) => item.value === page)?.short ?? page).join(", "));
  const items: string[] = [];
  const collections = place.collections ?? [];
  if (collections.length === 1) items.push(`${collections[0].title} collection`);
  else if (collections.length) items.push(count(collections.length, "collection"));
  const products = place.products ?? [];
  if (products.length === 1) items.push(products[0].title);
  else if (products.length) items.push(count(products.length, "product"));
  const tags = place.productTags ?? [];
  if (tags.length) items.push(`tagged ${tags.slice(0, 2).join(", ")}${tags.length > 2 ? ` +${tags.length - 2}` : ""}`);
  if (items.length) parts.push(`only ${items.join(" or ")}`);
  return parts.join(" · ");
}

const CATALOG_PAGE: Record<PageKind, string> = {
  "Product page": "Product pages",
  Cart: "Cart page",
  "Any page": "Any page",
  Sitewide: "Sitewide",
};

/**
 * The groups a section belongs to in My sections ("Shows on"): its most
 * specific rule (collections, products, product tags), else its page types,
 * else the page the section was made for.
 */
export function placeGroups(place: Placement, madeFor?: PageKind): string[] {
  const groups: string[] = [];
  for (const collection of place.collections ?? []) groups.push(`Collection: ${collection.title}`);
  if (place.products?.length) groups.push("Selected products");
  for (const tag of place.productTags ?? []) groups.push(`Product tag: ${tag}`);
  if (groups.length) return groups;
  if (place.pages?.length)
    return place.pages.map((page) => PAGE_TYPES.find((item) => item.value === page)?.label ?? page);
  return [madeFor ? CATALOG_PAGE[madeFor] : "Any page"];
}
