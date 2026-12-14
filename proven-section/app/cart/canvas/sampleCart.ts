import type { Cart } from "../../../packages/cart-core/src/types";

/**
 * A small Northwind cart for the canvas editor, so tokens like {subtotal}
 * and progress bars show real-looking values. Amounts in minor units.
 */
export function sampleCart(currency: string): Cart {
  const line = (id: number, title: string, variant: string, price: number, quantity: number, image: string) => ({
    key: `${id}:sample`,
    id,
    product_id: id,
    variant_id: id,
    title: `${title} - ${variant}`,
    product_title: title,
    variant_title: variant,
    url: "#",
    image,
    quantity,
    price,
    original_price: price,
    final_price: price,
    line_price: price * quantity,
    final_line_price: price * quantity,
    original_line_price: price * quantity,
  });
  const items = [
    line(1, "Merino crew tee", "Oat / M", 3800, 1, "/samples/product-1.jpg"),
    line(2, "Everyday joggers", "Charcoal / M", 6400, 1, "/samples/product-2.jpg"),
  ];
  const subtotal = items.reduce((sum, item) => sum + item.final_line_price, 0);
  return {
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    items,
    currency,
    items_subtotal_price: subtotal,
    total_price: subtotal,
    original_total_price: subtotal,
    total_discount: 0,
    note: null,
  };
}

/** Money for previews in the shop's currency. */
export function previewMoney(currency: string): (minor: number) => string {
  let format: Intl.NumberFormat;
  try {
    format = new Intl.NumberFormat("en", { style: "currency", currency });
  } catch {
    format = new Intl.NumberFormat("en", { style: "currency", currency: "USD" });
  }
  return (minor: number) => format.format(minor / 100);
}
