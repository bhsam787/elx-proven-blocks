/**
 * ELX Bundles admin: shared, browser-safe helpers (labels, sample products,
 * preview compile, proof notes). Server code lives in `app/services/bundles.server.ts`
 * (engine) and `app/bundles/products.server.ts`.
 */
import { bakeDesign } from "./style";
import type { Bundle, BundleKind, CompiledBundle, Deal, Tier } from "../../packages/bundle-core/src/types";
import type { PreviewProduct } from "../../packages/bundle-renderer/src/preview";

/* ---------- Products ---------- */

/** A product the admin knows about (store sample, picker result, or loaded by id). Ids are numeric strings. */
export interface CatalogProduct {
  id: string;
  handle: string;
  title: string;
  image: string | null;
  /** Minor units. */
  price: number;
  compareAt: number | null;
  variants: { id: string; title: string; price: number; compareAt: number | null; available: boolean }[];
}

/** "gid://shopify/Product/123" or "123" → "123". */
export const numericId = (id: string | number | null | undefined) => {
  const match = /(\d+)\s*$/.exec(String(id ?? ""));
  return match ? match[1] : "";
};

export const productGid = (id: string) => `gid://shopify/Product/${numericId(id)}`;
export const collectionGid = (id: string) => `gid://shopify/Collection/${numericId(id)}`;

const cents = (value: unknown) => {
  const number = Math.round(Number(value) * 100);
  return Number.isFinite(number) ? number : 0;
};

interface PickedProduct {
  id: string;
  handle?: string;
  title?: string;
  images?: { originalSrc?: string; url?: string }[];
  variants?: { id?: string; title?: string; price?: string | number; compareAtPrice?: string | number | null; availableForSale?: boolean }[];
}

/** An App Bridge resource picker product → catalog product. */
export function fromPicker(picked: PickedProduct): CatalogProduct {
  const variants = (picked.variants ?? []).map((variant) => ({
    id: numericId(variant.id),
    title: variant.title ?? "Default Title",
    price: cents(variant.price),
    compareAt: variant.compareAtPrice ? cents(variant.compareAtPrice) : null,
    available: variant.availableForSale !== false,
  }));
  return {
    id: numericId(picked.id),
    handle: picked.handle ?? "",
    title: picked.title ?? "Product",
    image: picked.images?.[0]?.originalSrc ?? picked.images?.[0]?.url ?? null,
    price: variants[0]?.price ?? 0,
    compareAt: variants[0]?.compareAt ?? null,
    variants,
  };
}

/** Opens the App Bridge product picker; resolves to the picked products (empty when cancelled). */
export async function pickProducts(selected: string[], multiple: boolean | number = true): Promise<CatalogProduct[] | null> {
  const selection = (await shopify.resourcePicker({
    type: "product",
    multiple,
    action: "select",
    filter: { variants: false },
    selectionIds: selected.filter(Boolean).map((id) => ({ id: productGid(id) })),
  })) as unknown as PickedProduct[] | undefined;
  if (!selection) return null;
  return selection.map(fromPicker);
}

export async function pickCollections(selected: string[]): Promise<{ id: string; title: string }[] | null> {
  const selection = (await shopify.resourcePicker({
    type: "collection",
    multiple: true,
    action: "select",
    selectionIds: selected.filter(Boolean).map((id) => ({ id: collectionGid(id) })),
  })) as unknown as { id: string; title: string }[] | undefined;
  if (!selection) return null;
  return selection.map((collection) => ({ id: numericId(collection.id), title: collection.title }));
}

/** The Northwind demo products (same photos as the cart and section previews). */
const SEEDS: [string, string, string, number, number | null, string, string[]][] = [
  ["101", "everyday-merino-hoodie", "Everyday Merino Hoodie", 5900, 7900, "product-1.jpg", ["S", "M", "L"]],
  ["102", "merino-beanie", "Merino Beanie", 2900, null, "rec-beanie.jpg", ["Charcoal", "Oat", "Forest"]],
  ["103", "trail-joggers", "Trail Joggers", 6900, 8900, "rec-joggers.jpg", ["S", "M", "L"]],
  ["104", "organic-tee", "Organic Tee", 3500, null, "rec-tee.jpg", ["S", "M", "L"]],
  ["105", "wool-socks-3-pack", "Wool Socks 3-pack", 1900, 2400, "rec-socks.jpg", []],
];

export function sampleCatalog(): CatalogProduct[] {
  return SEEDS.map(([id, handle, title, price, compareAt, image, names]) => ({
    id,
    handle,
    title,
    image: `/samples/_t/${image}`,
    price,
    compareAt,
    variants: (names.length ? names : ["Default Title"]).map((name, index) => ({
      id: `${id}0${index + 1}`,
      title: name,
      price,
      compareAt,
      available: true,
    })),
  }));
}

export function toPreviewProduct(product: CatalogProduct): PreviewProduct {
  const variants = product.variants.length
    ? product.variants
    : [{ id: `${product.id}01`, title: "Default Title", price: product.price, compareAt: product.compareAt, available: true }];
  const plain = variants.length === 1 && variants[0].title === "Default Title";
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    image: product.image ?? undefined,
    price: product.price,
    compareAtPrice: product.compareAt ?? undefined,
    variants: variants.map((variant) => ({ id: variant.id, title: variant.title, price: variant.price, available: variant.available, options: [variant.title] })),
    options: plain ? [] : [{ name: "Option", values: variants.map((variant) => variant.title) }],
  };
}

/** Every product id a bundle refers to. */
export function referencedIds(bundle: Bundle): string[] {
  const ids = new Set<string>();
  bundle.target.productIds.forEach((id) => ids.add(id));
  bundle.items?.forEach((item) => ids.add(item.productId));
  bundle.addons?.forEach((item) => ids.add(item.productId));
  bundle.bxgy?.buy.productIds.forEach((id) => ids.add(id));
  bundle.bxgy?.get.productIds.forEach((id) => ids.add(id));
  bundle.box?.steps.forEach((step) => step.productIds.forEach((id) => ids.add(id)));
  [...(bundle.tiers ?? []), ...(bundle.box?.tiers ?? [])].forEach((tier) => tier.gift && ids.add(tier.gift.productId));
  ids.delete("");
  return [...ids].map(numericId).filter(Boolean);
}

/**
 * A copy of the bundle with sample products where it has none yet (gallery
 * previews and fresh bundles), so the preview always shows a full widget.
 */
export function fillForPreview(bundle: Bundle, pool: CatalogProduct[]): Bundle {
  const ids = pool.map((product) => product.id);
  const pick = (index: number) => ids[index % Math.max(1, ids.length)] ?? "";
  const next: Bundle = { ...bundle };
  if (bundle.kind === "set" && !(bundle.items ?? []).some((item) => item.productId)) {
    next.items = [0, 1, 2].map((index) => ({ id: `sample-${index}`, productId: pick(index), qty: 1, optional: bundle.template === "fbt" && index > 0 }));
  }
  if (bundle.kind === "box" && bundle.box && !bundle.box.steps.some((step) => step.productIds.length)) {
    next.box = { ...bundle.box, steps: bundle.box.steps.map((step, index) => (index === 0 ? { ...step, productIds: ids.slice(0, 6) } : step)) };
  }
  return next;
}

/** The storefront shape the preview renders (no server compile needed for a preview). */
export function compileForPreview(bundle: Bundle, code: string, locale?: string): CompiledBundle {
  const { test, translations, ...rest } = bundle;
  void test;
  const t = locale ? translations?.[locale] : undefined;
  const copy = t?.copy ? { ...rest.copy, ...Object.fromEntries(Object.entries(t.copy).filter(([, value]) => value)) } : rest.copy;
  const local = (list: Tier[] | undefined) => (t?.tiers && list ? list.map((tier) => ({ ...tier, ...clean(t.tiers?.[tier.id]) })) : list);
  // Translated button label / unit word live in the design (like the storefront's effective()).
  const design = { ...bakeDesign(rest.design), ...(t?.copy?.button ? { buttonLabel: t.copy.button } : {}), ...(t?.copy?.unit ? { unitLabel: t.copy.unit } : {}) };
  return { ...rest, design, copy, tiers: local(rest.tiers), box: rest.box ? { ...rest.box, tiers: local(rest.box.tiers) ?? [] } : rest.box, code, l: translations };
}

const clean = <T extends object>(value: T | undefined): Partial<T> =>
  value ? (Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== "")) as Partial<T>) : {};

/** The parts of a bundle an A/B variant may change. */
export const PATCH_KEYS = ["tiers", "items", "deal", "bxgy", "box", "design", "copy"] as const;

/** Applies an A/B variant's patch (preview and variant editing). */
export function withVariant(bundle: Bundle, variantId: string | null | undefined): Bundle {
  const variant = variantId && variantId !== "main" ? bundle.test?.variants.find((item) => item.id === variantId) : undefined;
  if (!variant) return bundle;
  const patch = variant.patch;
  return {
    ...bundle,
    ...patch,
    design: patch.design ? { ...bundle.design, ...patch.design } : bundle.design,
    copy: patch.copy ? { ...bundle.copy, ...patch.copy } : bundle.copy,
  };
}

/* ---------- Labels ---------- */

/** A proven template's best result, short ("+7.19% · Supplements"): the same words in the gallery and the editor. */
export function provenHeadline(template: { proven?: string[] }): string | null {
  const line = template.proven?.find((text) => /^[+−-]?(About )?[+−-]?\d/.test(text)) ?? template.proven?.[0];
  if (!line) return null;
  const [lead] = line.split(" · ");
  const industry = /\(([^),]+)/.exec(line)?.[1];
  return lead.length < 14 ? `${lead}${industry ? ` · ${industry.charAt(0).toUpperCase()}${industry.slice(1)}` : ""}` : "Won our A/B tests";
}

/** What an A/B variant changes, in words. */
export const PATCH_LABEL: Record<(typeof PATCH_KEYS)[number], string> = {
  tiers: "Packs and deals",
  items: "Products",
  deal: "Deal",
  bxgy: "Offer",
  box: "Box",
  design: "Design",
  copy: "Words",
};

export const KIND_INFO: Record<BundleKind, { label: string; short: string; text: string; icon: string }> = {
  tiers: { label: "Quantity tiers", short: "Tiers", text: "Packs of the same product: the bigger the pack, the lower the price per item.", icon: "product" },
  set: { label: "Product set", short: "Set", text: "These products together for one price (complete the set).", icon: "collection" },
  bxgy: { label: "Buy X get Y", short: "Buy X get Y", text: "Buy some, get one free or at a discount (BOGO, 2nd item % off).", icon: "gift-card" },
  box: { label: "Build a box", short: "Box", text: "Shoppers pick N items; the more they pick, the more they save.", icon: "package" },
};
export const KINDS: BundleKind[] = ["tiers", "set", "bxgy", "box"];

export function dealText(deal: Deal | undefined, format: (minor: number) => string): string {
  if (!deal || deal.type === "none" || !deal.value) return "Full price";
  if (deal.type === "percent") return deal.value >= 100 ? "Free" : `${trimNumber(deal.value)}% off`;
  if (deal.type === "amount") return `${format(deal.value)} off`;
  return `For ${format(deal.value)}`;
}

/** The offer in one plain sentence, as a shopper would put it (shown at the top of the Offer tab). */
export function offerSummary(bundle: Bundle, format: (minor: number) => string): string {
  const lower = (deal: Deal | undefined) => dealText(deal, format).replace(/^For /, "for ").replace(/^Free$/, "free").replace(/^Full price$/, "full price");
  const extras = (tier: Tier) => [tier.gift ? "a free gift" : "", tier.freeShipping ? "free shipping" : ""].filter(Boolean);
  const join = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] ?? "");
  switch (bundle.kind) {
    case "tiers": {
      const tiers = [...(bundle.tiers ?? [])].sort((a, b) => a.qty - b.qty);
      if (!tiers.length) return "No tiers yet.";
      return `${tiers
        .map((tier) => {
          const what = [tier.deal.type === "none" ? "" : lower(tier.deal), ...extras(tier)].filter(Boolean);
          return `${tier.qty} ${tier.qty === 1 ? "item" : "items"}: ${what.length ? join(what) : "full price"}`;
        })
        .join(" · ")}.`;
    }
    case "set": {
      const required = (bundle.items ?? []).filter((item) => !item.optional).length;
      const deal = bundle.deal ?? bundle.tiers?.[0]?.deal;
      if (!required) return "Add the products of the set, then they're bought together in one click.";
      return `Buy the ${required} products together: ${deal && deal.type !== "none" ? (deal.type === "price" ? `the set ${lower(deal)}` : `${lower(deal)} the set`) : "no discount yet"}.`;
    }
    case "bxgy": {
      const rule = bundle.bxgy;
      if (!rule) return "";
      const get = rule.get.deal.type === "percent" && rule.get.deal.value >= 100 ? "free" : lower(rule.get.deal);
      const what = rule.get.productIds.length ? "from the products you picked" : "of the same product";
      return `Buy ${rule.buy.qty}, get ${rule.get.qty} more ${what} ${get}${rule.repeat ? ", again for every full group" : ", once per order"}.`;
    }
    case "box": {
      const tiers = [...(bundle.box?.tiers ?? [])].sort((a, b) => a.qty - b.qty);
      if (!tiers.length) return "No box sizes yet.";
      return `Pick any mix: ${tiers.map((tier) => `${tier.qty}+ items ${lower(tier.deal)}`).join(" · ")} (every item in the box).`;
    }
  }
}

export const trimNumber = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));

/** Money from minor units with the shop's money format ("{{amount}} €"). */
export function formatMoney(minor: number, moneyFormat: string, currency: string): string {
  const amount = (minor || 0) / 100;
  const fixed = (digits: number, thousands = ",", decimal = ".") => {
    const [whole, part] = amount.toFixed(digits).split(".");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) + (part ? decimal + part : "");
  };
  if (moneyFormat && /\{\{\s*\w+\s*\}\}/.test(moneyFormat)) {
    return moneyFormat.replace(/<[^>]*>/g, "").replace(/\{\{\s*(\w+)\s*\}\}/, (_all, key: string) => {
      if (key === "amount_no_decimals") return fixed(0);
      if (key === "amount_with_comma_separator") return fixed(2, ".", ",");
      if (key === "amount_no_decimals_with_comma_separator") return fixed(0, ".", ",");
      if (key === "amount_with_apostrophe_separator") return fixed(2, "'", ".");
      return fixed(2);
    });
  }
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(amount);
  } catch {
    return `${fixed(2)} ${currency}`;
  }
}

export const newId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

export const TOKEN_HELP = "Tokens: {qty} items, {total} price, {unit} price per item, {saved} money saved, {percent} % saved.";

/** Only one tier may be the honest default. */
export function preselectOnly(tiers: Tier[], id: string | null): Tier[] {
  return tiers.map((tier) => ({ ...tier, preselect: tier.id === id ? true : undefined }));
}

/* ---------- Proof notes (from our own A/B tests; industries only) ---------- */

export const PROOF = {
  cards: "Tier cards instead of a dropdown won 8 of our tests at 5 brands (up to +11.1% revenue per visitor).",
  unitPrice: "Showing the price per item won at 5+ brands (+3.6% to +11.7%).",
  savingMoney: "Showing the saving as a minus amount (“−$5”) beat “Save $5” twice, in two markets.",
  preselect: "A larger or middle default won (+4.2%, +17.2%), but 1 preselected also won twice: choose the honest default.",
  badge: "Badges help only when true: a two-badge ladder lost −4.8% once. Keep at most one or two.",
  total: "A total line above the buy button was part of a winning pack module.",
  boxProgress: "A button that says how many are left to pick won +7.1% (food & drink).",
  setInline: "Sets placed inline under the buy box won; a pop-up step to build the set lost −3.1%.",
  secondItem: "“Save X% on a second one” won twice (+1.4%, +2.8%, apparel basics).",
  gift: "Free gifts at a goal won 7 tests at 4 brands (median +3.3%).",
  freeShipping: "“Free shipping from 2” won +1.8% once, but the brand rejected it: keep it a quiet note.",
  addons: "Small, relevant add-ons won; a generic “add this too” carousel lost in the cart.",
  upward: "Showing only the small step up to a bigger pack won +12.9% (fitness equipment).",
} as const;
