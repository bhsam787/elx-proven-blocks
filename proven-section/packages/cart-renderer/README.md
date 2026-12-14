# cart-renderer

The ELX cart drawer's DOM code: one renderer for the admin preview and the storefront.
The design model lives in `../cart-core` (types, `BLOCK_META`, `newBlock`, `defaultDesign`,
`compileCart`, translations).

## Admin preview

```ts
import { mountPreview, sampleCart } from "../../packages/cart-renderer/src";

const preview = mountPreview(hostElement, design, {
  device: "desktop",          // or "phone"
  interactive: true,          // qty, remove, upsell add, discount work on an in-memory cart
  cart: sampleCart(),         // optional; sampleCart("empty") for the empty state
  products,                   // optional "My store" CardProduct[] for upsells and gifts
  selectMode: false,
  onSelect: ({ zone, blockId, part, layer }) => {},
  locale: "de",               // optional: preview a translation
  moneyFormat: "€{{amount}}", // optional
  shell: false,               // default: only the drawer, open and static (no page, no overlay)
});
preview.update(design);       // after every edit
preview.setDevice("phone");
preview.setSelectMode(true);  // clicks report blocks/parts instead of acting
preview.select(blockId, part);// outline the selected block/part
preview.setView("popup");     // the desktop "Added to cart" pop-up (behavior.addMode "popup")
preview.setCart(cart);
preview.getCart();
preview.destroy();
```

The host gets a shadow root; give it a size. By default only the drawer shows, filling the host's height: desktop at `behavior.width`, centred; phone in a 390 px column with its mobile look (side, full, bottom sheet). `shell: true` adds a faux store page and the overlay.
`zone` is `"header" | "body" | "footer" | "empty" | "drawer"` (`"drawer"` = background).
Elements carry `data-elx-block` (block id, `"header"`), `data-elx-zone`, and `data-elx-part`
(e.g. `title`, `button`, `line`, `qty`, `price`, `input`); canvas layers carry `data-elx-layer`.
The "WELCOME10" code is valid in previews (10% off); any other code shows the block's error text.

## Pure rendering

```ts
renderDrawer(design, cart, ctx): string   // overlay + dialog + live region
renderPanel(design, cart, ctx): string    // header + body + footer
drawerCss(design): string                 // base + canvas + tokens + custom CSS (shadow root)
```

`ctx` is a `RenderContext` (`context.ts`): `money`, `rate`, `ui(word)`, `routes`, `device`,
`products` (upsell/gift cards by block id), `addons`, `paymentIcons`, `express`, `state`.

## Storefront

`npm run build:cart` (also run by `dev`, `build`, `deploy`) bundles into
`extensions/proven-sections/assets/`:

- `elx-cart.js`: the loader (`storefront.ts` + `takeover.ts`). Reads `#elx-cart-data`, hides and
  closes the theme drawer, opens ours from cart icon clicks and after any add to cart (fetch,
  XHR, plain form posts), loads the app on idle or first use. Nothing is taken over in the theme
  editor or on the /cart page. `window.ElxCart.open() / close() / refresh()`.
- `elx-cart-app.js`: the drawer (`cart-app.ts`): AJAX cart API (`cartApi.ts`), behavior
  (`behavior.ts`), theme sync (cart bubble section + `cart:update` / `shopify:cart:lines-update`).

The app embed (`blocks/cart-drawer.liquid`) prints the published design (`proven.cart`), the
shopper's translations (`proven.cart_t_<locale>`, falling back to the base language), the cart,
the money format, payment icons (only with a payments block) and the express checkout buttons
(only with an express block, in a `<template>`, slotted into the drawer's light DOM).

Line item properties used by the drawer: `_elx_reward` (gift auto-added by the rewards bar,
value = goal id) and `_elx_gift` (gift picked in a gift block, value = block id).
