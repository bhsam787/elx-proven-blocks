/**
 * Sample carts for the admin preview: the Northwind demo store (photos in
 * public/samples) or the merchant's own products ("My store").
 */
import type { Cart, CardProduct, CartLine } from "../../packages/cart-core/src/types";

export interface PreviewProduct {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  image: string | null;
  variants: { id: string; title: string; price: number; compareAt: number | null; available: boolean }[];
}

const numeric = (gid: string | number) => Number(String(gid).match(/(\d+)$/)?.[1] ?? 0);

/** Northwind, the demo store used everywhere in the app (merino basics). */
export const DEMO_PRODUCTS: PreviewProduct[] = [
  {
    id: "gid://shopify/Product/9001",
    handle: "everyday-merino-hoodie",
    title: "Everyday Merino Hoodie",
    vendor: "Northwind",
    image: "/samples/_t/product-1.jpg",
    variants: [
      { id: "gid://shopify/ProductVariant/90011", title: "M / Charcoal", price: 5900, compareAt: 7900, available: true },
      { id: "gid://shopify/ProductVariant/90012", title: "L / Charcoal", price: 5900, compareAt: 7900, available: true },
    ],
  },
  {
    id: "gid://shopify/Product/9002",
    handle: "trail-joggers",
    title: "Trail Joggers",
    vendor: "Northwind",
    image: "/samples/_t/rec-joggers.jpg",
    variants: [{ id: "gid://shopify/ProductVariant/90021", title: "M", price: 6900, compareAt: 8900, available: true }],
  },
  {
    id: "gid://shopify/Product/9003",
    handle: "merino-beanie",
    title: "Merino Beanie",
    vendor: "Northwind",
    image: "/samples/_t/rec-beanie.jpg",
    variants: [{ id: "gid://shopify/ProductVariant/90031", title: "One size", price: 2900, compareAt: null, available: true }],
  },
  {
    id: "gid://shopify/Product/9004",
    handle: "organic-tee",
    title: "Organic Tee",
    vendor: "Northwind",
    image: "/samples/_t/rec-tee.jpg",
    variants: [
      { id: "gid://shopify/ProductVariant/90041", title: "S", price: 3500, compareAt: null, available: true },
      { id: "gid://shopify/ProductVariant/90042", title: "M", price: 3500, compareAt: null, available: true },
    ],
  },
  {
    id: "gid://shopify/Product/9005",
    handle: "wool-socks-3-pack",
    title: "Wool Socks 3-pack",
    vendor: "Northwind",
    image: "/samples/_t/rec-socks.jpg",
    variants: [{ id: "gid://shopify/ProductVariant/90051", title: "39–42", price: 1900, compareAt: 2400, available: true }],
  },
];

function line(product: PreviewProduct, quantity: number, index: number): CartLine {
  const variant = product.variants[0];
  const price = variant?.price ?? 0;
  const variantTitle = variant && variant.title !== "Default Title" ? variant.title : null;
  return {
    key: `${numeric(variant?.id ?? index)}:sample${index}`,
    id: numeric(variant?.id ?? index),
    product_id: numeric(product.id),
    variant_id: numeric(variant?.id ?? index),
    title: variantTitle ? `${product.title} - ${variantTitle}` : product.title,
    product_title: product.title,
    variant_title: variantTitle,
    vendor: product.vendor,
    url: `/products/${product.handle}`,
    image: product.image,
    quantity,
    price,
    original_price: price,
    final_price: price,
    line_price: price * quantity,
    final_line_price: price * quantity,
    original_line_price: price * quantity,
    compare_at_price: variant?.compareAt ?? null,
    options_with_values: variantTitle ? [{ name: "Option", value: variantTitle }] : [],
  };
}

/** A cart with two lines (or none), in `currency`. */
export function sampleCart(products: PreviewProduct[], currency: string, empty = false): Cart {
  const items = empty ? [] : products.slice(0, 2).map((product, index) => line(product, index === 0 ? 1 : 2, index));
  const subtotal = items.reduce((sum, item) => sum + item.final_line_price, 0);
  return {
    token: "preview",
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    items,
    currency,
    items_subtotal_price: subtotal,
    total_price: subtotal,
    original_total_price: subtotal,
    total_discount: 0,
    note: null,
    attributes: {},
    cart_level_discount_applications: [],
    discount_codes: [],
  };
}

/** Upsell / gift cards for the preview (products not in the sample cart first). */
export function sampleCards(products: PreviewProduct[]): CardProduct[] {
  const ordered = products.length > 2 ? [...products.slice(2), ...products.slice(0, 2)] : products;
  return ordered.map((product) => ({
    id: numeric(product.id),
    handle: product.handle,
    title: product.title,
    url: `/products/${product.handle}`,
    image: product.image,
    price: product.variants[0]?.price ?? 0,
    compare_at_price: product.variants[0]?.compareAt ?? null,
    available: product.variants.some((variant) => variant.available),
    variants: product.variants.map((variant) => ({
      id: numeric(variant.id),
      title: variant.title,
      price: variant.price,
      compare_at_price: variant.compareAt,
      available: variant.available,
    })),
  }));
}
