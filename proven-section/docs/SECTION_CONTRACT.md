# Section contract: how to add a section type

The theme app extension has **one app block**, `blocks/proven-section.liquid`
("ELX Proven Section", handle `proven-section`). Its only setting is the
section ID (`widget_id`). It reads `app.metafields.proven.widgets.value`,
finds the widget by its code and renders the widget's **type**:

| Kind | Markup comes from | Liquid cost |
|---|---|---|
| Liquid type (the first 25) | `snippets/ps-s-<type>.liquid` + one `when` in the block | 1.5 to 7 KB each |
| **JS type (every new one)** | `assets/ps-<type>.js`, on top of `assets/ps-core.js` | **0 bytes** |

The extension's Liquid is capped at 100 KB (blocks + snippets). It is about
**74.5 KB** now, so roughly **25 KB is left**. Keep it for real needs: **new
sections are JS types.**

Storefront rules of the block (already done, don't re-implement):

- Blank section ID: nothing on the storefront. In the theme editor it shows
  "Paste your section ID from the ELX - Proven Section app" (`snippets/ps-missing.liquid`).
- Unknown ID: nothing on the storefront, a "not found" note in the theme editor.
- Language: `widget.l[request.locale.iso_code]`, else `widget.s`.
- Custom CSS (`widget.css`, scoped server-side to `[data-ps-widget="CODE"]`) is printed as a `<style>`.
- `ps-base.css` loads through the block schema. `ps-<type>.css` is loaded by the
  block for every type, and `ps-core.js` too (analytics). JS types also get `ps-<type>.js` (`defer`).
- Analytics and holdout tests are central (docs/ANALYTICS.md): views, A/B
  hiding and Liquid-type interactions need no per-type code. Keep the root
  `id="ps-{{ block.id }}"` and `data-ps-widget` (ps-core finds the block by them).

## Add a JS section type

Pick a handle in kebab case, e.g. `gift-message`. Create these files:

1. **`app/widgets/defs/<type>.json`**: the settings form (Shopify setting
   format: `{ "name": "...", "settings": [...] }`). The editor, defaults,
   translations (text settings) and the metafield all come from it. Copy the
   style settings the others use: `accent_color`, `text_color`,
   `background_color`, `corner_radius`, `margin_top`, `margin_bottom` (quick
   styles in `app/widgets/presets.ts` set those keys).
2. **`extensions/proven-sections/assets/ps-<type>.js`**: the renderer (below). Keep it **≤ 10 KB**.
3. **`extensions/proven-sections/assets/ps-<type>.css`**: required, even if tiny (the block always links it).
4. App side (other files, not the extension): a `CODE_PREFIX` entry in
   `app/widgets/registry.ts` (3 letters), the catalog entry in
   `app/sections/catalog.ts`, and the preview stage in
   `app/sections/stages.json` (`product`, `cart`, `section`, `header`; missing = `bare`).

You do **not** touch `blocks/proven-section.liquid`: any type without a snippet
falls into its `else` branch and becomes a JS mount.

### The renderer

```js
/* Gift message: … */
(window.PSQ = window.PSQ || []).push([
  "gift-message",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);                 // accent, text, bg, radius, margins → CSS vars
    el.classList.add("ps-gift");      // your root class (CSS studio + custom CSS hook)
    el.innerHTML = `<div class="ps-gift__box ps-surface ps-surface--bordered">
      <p class="ps-gift__title ps-heading">${PS.esc(s.heading)}</p></div>`;
  },
]);
```

- Always register through the `PSQ` queue: it works whatever order the
  scripts load in (storefront, theme editor, admin preview).
- `el` is the mount `<div class="ps ps-js" data-ps-type data-ps-widget id="ps-<block.id>">`.
  It already has the `.ps` tokens from `ps-base.css`. Fill it with `innerHTML`
  (escape every merchant or product value with `PS.esc` / `PS.fill`).
- The renderer runs **once per mount** (`data-ps-mounted`), also for mounts that
  arrive later (theme editor `shopify:section:load` / `shopify:block:select`).
  For updates, re-draw inside the renderer (e.g. from `PS.onVariant`). Keep
  module-level listeners idempotent (`PS.onVariant` already is).
- Ids must be unique per block: build them from `el.id`.
- A thrown error is caught and logged as `[ELX Proven Section] <type> failed`
  (the QA script counts it as a failure).

### `data` (the JSON the block prints, already localized)

```jsonc
{
  "type": "gift-message", "code": "GFT-4K2P", "block": "<block id>",
  "s": { /* the widget's settings, in the shopper's language */ },
  "ctx": {
    "currency": "EUR", "money_format": "€{{amount_with_comma_separator}}",
    "locale": "en", "page": "product", "design": false,          // design: theme editor
    "routes": { "root": "/", "cart": "/cart", "cart_add": "/cart/add",
                "recommendations": "/recommendations/products",
                "products": "/products" },                         // products: added by ps-core
    "template": "product", "template_suffix": null,                 // template.name / .suffix
    "cart": { "item_count": 2, "total_price": 8800, "total_discount": 0,   // cents, at page load
              "items": [{ "product_id": 1, "variant_id": 11, "quantity": 1,
                          "final_line_price": 5900, "title": "…" }] },   // items: cart page only
    "customer": { "first_name": "Ana" },                            // logged-in shoppers only (no other personal data)
    "collection": { "handle": "hoodies", "title": "Hoodies" },      // collection pages only
    "product": {                                                     // only where the page has a product
      "id": 1, "handle": "…", "title": "…", "url": "/products/…", "vendor": "…", "type": "…",
      "tags": [], "price": 5900, "compare_at_price": 7900, "available": true,
      "image": "//cdn…/x.jpg?width=800", "variant": 11, "options": ["Size"],
      "mf": { "fit_note": "Runs small" },                            // product metafields in the `proven` namespace (key → value)
      "pickup": [{ "location": "Main store", "available": true,     // selected variant's store_availabilities (≤ 3)
                   "pick_up_enabled": true, "pick_up_time": "Usually ready in 2 hours" }],
      "variants": [{ "id": 11, "title": "M", "price": 5900, "compare_at_price": 7900,
                     "available": true, "option1": "M", "option2": null, "option3": null }]
    }
  }
}
```

Prices are integers in cents (the shopper's currency). There is no `product`
outside product pages (and in themes that place the block somewhere without
product context): handle `ctx.product` being undefined (render nothing, or a
non-product variant of your section). Anything else (recommendations, other
products, the live cart) you fetch in the browser: `/{root}products/<handle>.js`,
`/{root}cart.js`, `ctx.routes.recommendations + "?product_id=…&limit=4&intent=related"`.
In previews there is no store: read `window.PS_PREVIEW_DATA` (`recommendations`,
`cart`, `currency`) when `PS.preview` is true.

### `PS` helpers (`assets/ps-core.js`, ~8.5 KB minified)

| Helper | What it does |
|---|---|
| `PS.esc(text)` | HTML-escapes for `innerHTML`. |
| `PS.fill("Only {count} left", { count: 3 })` | Escapes the template and fills `{tokens}` (values escaped). |
| `PS.money(cents, ctx?)` | Formats with the shop's `money_format` (all Shopify `{{amount…}}` styles), Intl fallback. |
| `PS.tokens(el, s)` | Sets `--ps-accent`, `--ps-text`, `--ps-bg`, `--ps-radius` and the margins from the usual setting ids. |
| `PS.variantId()` | The selected variant id (theme's product form `[name=id]`, else `?variant=`). |
| `PS.variant(ctx, id?)` | The variant object from `ctx.product.variants` (current one by default). |
| `PS.onVariantChange(fn)` (alias `PS.onVariant`) | Calls `fn(variantId)` (a number) when the shopper picks another variant, on any theme: product-form changes, `variant:change` / `variant:update` / `variant:changed` events, `?variant=` written with `history.replaceState/pushState`, popstate. Fires only when the id really changed. Get the object with `PS.variant(ctx, id)`. |
| `PS.onAddToCart(fn)` | Calls `fn({ source, item, form? })` after anything is added to the cart: `source` is `"fetch"` or `"xhr"` (theme AJAX and `PS.addToCart`, any request to `/cart/add`, successful only; `item` is the parsed response) or `"form"` (a plain, non-AJAX form post, just before the page leaves; `item` null). |
| `PS.portal(el, className?)` | A page-level layer for overlays (popups, floating buttons, fixed bars): a `<div class="ps ps-portal …">` appended to `<body>`, carrying the widget's `data-ps-widget` (custom CSS applies) and the style tokens of `el`. Removed when its block is removed in the theme editor. |
| `PS.addToCart(items)` | `POST /cart/add.js` (`{ id, quantity, properties }` or an array), then dispatches `cart:refresh`, `cart:update` (Horizon-style detail) and `cart:updated`. Resolves with `/cart.js`. Fakes success in previews. |
| `PS.inView(el, fn, { once, threshold, rootMargin })` | IntersectionObserver helper (calls `fn` at once without IO support). |
| `PS.reducedMotion()` | `prefers-reduced-motion: reduce`. |
| `PS.track(data, action)` | Analytics (docs/ANALYTICS.md). **`view` is automatic** (`PS.track` ignores `view` / `holdout_view`). Call `PS.track(data, "interact")` when the shopper really uses the section (click on a tab, option, play, link; not hover or scroll) and `PS.track(data, "add_to_cart")` after an add the section caused. The core adds the A/B `variant`, dedupes (once per page per code and action, except `add_to_cart`), and is a no-op in previews, the theme editor and holdout. |
| `PS.preview` | True inside the admin preview. |
| `PS.mountAll(scope?)`, `PS.register(type, fn)` | Used by the core; you normally don't need them. |

### Overlays (popups, floating widgets, fixed bars)

A block can sit anywhere (a product column, a footer group); a theme section
may have `transform`, `overflow: hidden` or `contain`, which would trap a
`position: fixed` child. So overlays never render inside `el`: call
`const layer = PS.portal(el, "ps-mytype__layer")` and render into `layer`
(fixed position, your own z-index ≤ 50 unless it is a modal; modals use
`<dialog>` or `role="dialog"` + `aria-modal`, focus trap, Escape to close).
Leave `el` empty (it collapses to nothing) or show an inline part there. One
overlay per page for a type: check `document.querySelector('.ps-portal[data-ps-type="mytype"]')` first
if two blocks of the type could be placed. Respect the theme editor: show the
overlay at once when `ctx.design` is true (no timers or exit intent there).

## Design rules

- **Container queries**, not media queries: the block sits in columns of any
  width. Set `container-type: inline-size` on your root or wrapper; grids use
  `minmax(0, 1fr)`; no horizontal overflow at 390 px.
- Reuse `ps-base.css`: tokens (`--ps-accent`, `--ps-accent-ink`, `--ps-text`,
  `--ps-bg`, `--ps-radius`, `--ps-line`, `--ps-soft`, `--ps-muted`) and classes
  (`.ps-heading`, `.ps-surface`, `.ps-surface--bordered`, `.ps-icon`,
  `.ps-icon-badge`, `.ps-muted`, `.ps-visually-hidden`). Inherit the theme's
  font and colour; class names `ps-<short>__<part>` (BEM, the CSS studio builds
  its layer list from them).
- Motion only when `!PS.reducedMotion()`, and in CSS under
  `@media (prefers-reduced-motion: no-preference)`.
- Accessibility: real buttons and links, labels on icon buttons, `aria-live`
  for changing messages, focus styles, contrast ≥ 4.5:1, images with `width`,
  `height` and `alt` (`loading="lazy"` below the fold).
- Never show client or brand names (default texts included).
- JS ≤ 10 KB per type, no libraries, no network calls at load unless the
  section needs data (then fail quietly: hide the section).
- Don't break the theme: never take over theme elements; skip when the theme
  already has the same feature (like the sticky add-to-cart).

## Preview and QA

The admin preview (`app/preview/renderer.server.js`) renders the same block
with liquidjs; for JS types it inlines `ps-core.js` + `ps-<type>.js`, and gives
the sample product variants built from the sample store's option. To try a type
before it is in the extension, keep its files in a folder
(`defs/<type>.json`, `assets/ps-<type>.js|css`) and point `PS_EXTRA_DIRS` at it
(dev server or scripts).

Verify:

```bash
# every type (or the ones named), 1280 + 390 px, console errors, overflow, unmounted JS sections
CHROMIUM=$(find ~/Library/Caches/ms-playwright/chromium_headless_shell-1234 -maxdepth 3 -type f -name chrome-headless-shell) \
  node scripts/qa/render-blocks.mjs my-type                   # the one demo store (Northwind), interactive
node scripts/qa/widget-id-test.mjs                           # the block's ID lookup
shopify theme check --path extensions/proven-sections --fail-level error
npx tsc --noEmit
```

Look at the screenshots in `scripts/qa/out/`. Admin previews run the interactive demo store (`app/preview/demo-store.js`): the product form, gallery, cart drawer and the Shopify AJAX cart endpoints work in memory, and `PS.addToCart` goes through them (`window.PS_DEMO`). Then the admin pages (library,
editor, My sections) and a real storefront (`scripts/qa/storefront.mjs`).

## When a Liquid snippet is still needed

Only when the data can't reach the browser any other way, mostly **product or
variant metafields**, `inventory_quantity`, or other server-only data that
must be in the first paint. Prefer a tiny change instead of a new snippet: if
a JS type needs one more field, add it to `snippets/ps-js.liquid` (a few
bytes, all JS types get it). A new Liquid type means:
`snippets/ps-s-<type>.liquid` (receives `s`, `ps_code`, `block`, `product`;
root `<div class="ps …" id="ps-{{ block.id }}" data-ps-widget="{{ ps_code }}" {{ block.shopify_attributes }}>`),
one `when` line in `blocks/proven-section.liquid`, and, if it has no JS file,
its handle in the block's no-JS list. Check the Liquid total afterwards:

```bash
cat extensions/proven-sections/blocks/*.liquid extensions/proven-sections/snippets/*.liquid | wc -c   # must stay < 100000
```
