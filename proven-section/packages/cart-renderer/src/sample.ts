/**
 * Sample data for admin previews: the Northwind demo store (merino basics,
 * same names, prices and photos as app/preview/renderer.server.js).
 */
import type { CardProduct, Cart, CartLine, ProductRef } from "../../cart-core/src/types";
import { numericId } from "../../cart-core/src/compile";

export interface SampleOptions {
  /** Where the sample photos are served (the app's public/samples). */
  assetBase?: string;
  currency?: string;
}

const base = (options?: SampleOptions) => (options?.assetBase ?? "/samples/_t/").replace(/\/?$/, "/");

interface Seed {
  id: number;
  handle: string;
  title: string;
  price: number;
  compare: number | null;
  image: string;
  variants?: string[];
  soldOut?: string[];
}

const SEEDS: Seed[] = [
  { id: 101, handle: "everyday-merino-hoodie", title: "Everyday Merino Hoodie", price: 5900, compare: 7900, image: "product-1.jpg", variants: ["S", "M", "L", "XL"], soldOut: ["XL"] },
  { id: 102, handle: "merino-beanie", title: "Merino Beanie", price: 2900, compare: null, image: "rec-beanie.jpg", variants: ["Charcoal", "Oat", "Forest"] },
  { id: 103, handle: "trail-joggers", title: "Trail Joggers", price: 6900, compare: 8900, image: "rec-joggers.jpg", variants: ["S", "M", "L"] },
  { id: 104, handle: "organic-tee", title: "Organic Tee", price: 3500, compare: null, image: "rec-tee.jpg", variants: ["S", "M", "L"] },
  { id: 105, handle: "wool-socks-3-pack", title: "Wool Socks 3-pack", price: 1900, compare: 2400, image: "rec-socks.jpg" },
];

const GIFT_WRAP: Seed = { id: 190, handle: "gift-wrapping", title: "Gift wrapping", price: 400, compare: null, image: "" };

function card(seed: Seed, options?: SampleOptions): CardProduct {
  const names = seed.variants ?? ["Default Title"];
  return {
    id: seed.id,
    handle: seed.handle,
    title: seed.title,
    url: `/products/${seed.handle}`,
    image: seed.image ? base(options) + seed.image : null,
    price: seed.price,
    compare_at_price: seed.compare,
    available: true,
    variants: names.map((name, index) => ({
      id: seed.id * 100 + index + 1,
      title: name,
      price: seed.price,
      compare_at_price: seed.compare,
      available: !seed.soldOut?.includes(name),
    })),
  };
}

/** Upsell / gift candidates (everything but the hoodie). */
export function sampleProducts(options?: SampleOptions): CardProduct[] {
  return SEEDS.slice(1).map((seed) => card(seed, options));
}

export function sampleAddon(options?: SampleOptions): CardProduct {
  return card(GIFT_WRAP, options);
}

/** Every sample product, for looking up variants the preview adds. */
export function sampleCatalog(options?: SampleOptions): CardProduct[] {
  return [...SEEDS, GIFT_WRAP].map((seed) => card(seed, options));
}

/** A picked product (merchant's store) as a card; price from its snapshot. */
export function refToCard(ref: ProductRef, fallbackIndex = 0): CardProduct {
  const id = numericId(ref.id) ?? 900 + fallbackIndex;
  const variant = numericId(ref.variantId) ?? id * 100 + 1;
  return {
    id,
    handle: ref.handle,
    title: ref.title,
    url: `/products/${ref.handle}`,
    image: ref.image ?? null,
    price: ref.price ?? 0,
    compare_at_price: null,
    available: true,
    variants: [{ id: variant, title: "Default Title", price: ref.price ?? 0, compare_at_price: null, available: true }],
  };
}

let lineCounter = 0;

/** A cart line for a product variant. */
export function lineFor(product: CardProduct, variantId: number, quantity = 1, properties?: Record<string, string>): CartLine {
  const variant = product.variants.find((item) => item.id === variantId) ?? product.variants[0];
  return {
    key: `${variant.id}:${(lineCounter++).toString(16)}`,
    id: variant.id,
    product_id: product.id,
    variant_id: variant.id,
    title: variant.title === "Default Title" ? product.title : `${product.title} - ${variant.title}`,
    product_title: product.title,
    variant_title: variant.title === "Default Title" ? null : variant.title,
    vendor: "Northwind",
    url: product.url,
    image: product.image,
    quantity,
    price: variant.price,
    original_price: variant.price,
    final_price: variant.price,
    line_price: variant.price * quantity,
    final_line_price: variant.price * quantity,
    original_line_price: variant.price * quantity,
    compare_at_price: variant.compare_at_price,
    properties: properties ?? {},
    options_with_values: variant.title === "Default Title" ? [] : [{ name: /^[SMLX]+$/.test(variant.title) ? "Size" : "Color", value: variant.title }],
    selling_plan_allocation: null,
    line_level_discount_allocations: [],
  };
}

/** Totals recomputed from the lines (and one percentage code, for previews). */
export function recalc(cart: Cart, percentOff = 0): Cart {
  const items = cart.items.map((line) => {
    const discount = Math.round(line.price * line.quantity * percentOff);
    const original = line.price * line.quantity;
    return { ...line, line_price: original, original_line_price: original, final_line_price: original, final_price: line.price, _discount: discount };
  });
  const subtotal = items.reduce((sum, line) => sum + line.final_line_price, 0);
  const discount = items.reduce((sum, line) => sum + line._discount, 0);
  return {
    ...cart,
    items: items.map((line) => {
      const copy: Partial<typeof line> = { ...line };
      delete copy._discount;
      return copy as CartLine;
    }),
    item_count: items.reduce((sum, line) => sum + line.quantity, 0),
    items_subtotal_price: subtotal - discount,
    original_total_price: subtotal,
    total_price: subtotal - discount,
    total_discount: discount,
    cart_level_discount_applications: discount ? (cart.discount_codes ?? []).filter((code) => code.applicable).map((code) => ({ title: code.code, total_allocated_amount: discount })) : [],
  };
}

/** The demo cart: a hoodie and two tees ("empty" gives an empty cart). */
export function sampleCart(kind: "full" | "empty" = "full", options?: SampleOptions): Cart {
  const hoodie = card(SEEDS[0], options);
  const tee = card(SEEDS[3], options);
  const items = kind === "empty" ? [] : [lineFor(hoodie, hoodie.variants[1].id, 1), lineFor(tee, tee.variants[1].id, 2)];
  return recalc({
    token: "preview",
    item_count: 0,
    items,
    currency: options?.currency ?? "EUR",
    items_subtotal_price: 0,
    total_price: 0,
    original_total_price: 0,
    total_discount: 0,
    note: null,
    attributes: {},
    discount_codes: [],
  });
}

const card_ = (label: string, fill: string, color = "#fff") =>
  `<svg viewBox="0 0 38 24" width="38" height="24" role="img" aria-label="${label}"><rect width="38" height="24" rx="3" fill="${fill}"/><text x="19" y="15.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="${color}">${label}</text></svg>`;

/** Generic payment badges for previews (the storefront uses Shopify's own SVGs). */
export const SAMPLE_PAYMENT_ICONS = [
  card_("VISA", "#1a1f71"),
  card_("MC", "#252525", "#f79e1b"),
  card_("AMEX", "#2e77bc"),
  card_("PayPal", "#ffc439", "#003087"),
  card_("Pay", "#000"),
  card_("Shop", "#5a31f4"),
];
