/**
 * Widget UI words. English defaults here; the theme block passes the shop's
 * translations (`locales/*.json`, keys `elx_bundle.<key>`) in the payload as `tx`.
 * Tokens: {n} {title} {left} {total}.
 */
export const TEXT = {
  add: "Add to cart",
  add_set: "Add {n} items to cart",
  add_box: "Add box to cart",
  total: "Total",
  items: "{n} items",
  item: "1 item",
  each: "each",
  free_ship: "Free shipping",
  gift: "+ free {title}",
  this_item: "This item",
  addons: "Add to your order",
  added: "Added to your cart",
  view_cart: "View cart",
  error: "Couldn't add to cart. Please try again.",
  sold_out: "Sold out",
  unit: "Item {n}",
  choose: "Choose for each item",
  pick: "Pick {left} more",
  ready: "Your box is ready",
  in_cart: "{n} already in your cart",
  free: "Free",
  off: "{n}% off",
  save_pct: "Save {n}%",
  buy: "Buy {n}",
  get: "Get {n}",
  your_free: "Your free item",
  in_box: "In your box",
  add_one: "Add",
  more: "Add one more",
  less: "Remove one",
  remove: "Remove",
  empty_box: "Your box is empty",
  loading: "Loading products…",
  theme_button: "Your theme's Add to cart button",
  step_up: "+{total} for {n}",
  at_least: "pick at least {n}",
  regular: "Regular price",
  just_item: "Just this item",
  full_set: "The full set",
  your_choice: "What goes in your cart",
  go_button: "Go to Add to cart",
  move_block: "Only you see this: drag this block right above the Add to cart button, so shoppers choose and buy in one place.",
};

export type TextKey = keyof typeof TEXT;
export type Texts = Record<TextKey, string>;

export function texts(overrides?: Partial<Record<string, string>> | null): Texts {
  const out = { ...TEXT } as Texts;
  if (overrides) for (const key of Object.keys(TEXT) as TextKey[]) if (overrides[key] && !/^translation missing/i.test(String(overrides[key]))) out[key] = String(overrides[key]);
  return out;
}
