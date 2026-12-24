/**
 * Sample carts for the admin preview, from the merchant's own products
 * (the demo cart for stores without products is in cart-renderer's sample.ts).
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
