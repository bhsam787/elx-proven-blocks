# Section contract: how a section is built

There is one way. Every section type is **one renderer**, `packages/sections/ps-<type>.js`,
on top of `ps-core.js`. It has no Liquid of its own.

1. **Publish**: the app runs the renderer's `html()` (`app/preview/prepare.server.js`) and stores the result with the settings in the section's own app metafield, `proven.w_<CODE>`.
2. **Page**: the one app block (`blocks/proven-section.liquid`) finds that metafield by the section ID, and `snippets/ps-js.liquid` prints the finished HTML, so shoppers see the section with the first paint, also without JavaScript.
3. **Browser**: `ps-core.js` draws again only when the HTML depends on this page (product, cart, …) and it differs, then calls `mount()` for behaviour: when the section is near the screen or the browser is idle.

Copy one of these: `ps-announcement-bar.js` (simple) or `ps-store-rating.js` (several modes, a page-level layer, its own tracking).

## Add a section

Pick a handle in kebab case, e.g. `gift-message`, and create three files:

1. `app/widgets/defs/<type>.json`: the settings form (Shopify setting format). The editor, defaults and translations come from it. Use the shared style ids: `accent_color`, `text_color`, `background_color`, `corner_radius`, `margin_top`, `margin_bottom`; layouts are the select `look` (default `classic`).
2. `packages/sections/ps-<type>.js`: the renderer.
3. `packages/sections/ps-<type>.css`: always linked by the block, so it must exist.

Edit only `packages/sections`. The store gets the minified copies in `extensions/proven-sections/assets`: `npm run dev`, `build` and `deploy` make them (`npm run build:sections`), and a running dev server rebuilds a file as soon as it is saved. Commit both.

Then register the type: `CODE_PREFIX` in `app/widgets/registry.ts`; `app/sections/` `catalog.ts` (or `popular.ts`), `stages.json`, `what.ts`, `categories.ts`, `spots.js`, and `pages.ts` if it fits several pages; `app/widgets/` `templates.ts` (its layouts) and `productContent.ts` (only if its content changes per product or collection). `npx tsx --test scripts/qa/registry.test.ts` tells you what you forgot. The block needs no change.

## The renderer

```js
/* Gift message: … */
(window.PSQ = window.PSQ || []).push([
  "gift-message",
  {
    cls: ({ s }) => `ps-gift ps-gift--${s.look || "classic"}`,     // root classes; the first one is the type's root class
    html: ({ s }, PS) => `<div class="ps-gift__box ps-surface">
        <p class="ps-gift__title ps-heading">${PS.esc(s.heading)}</p>
        <button type="button" class="ps-gift__open">${PS.esc(s.button)}</button></div>`,
    mount(el, data, PS) {
      el.querySelector(".ps-gift__open").addEventListener("click", () => el.classList.toggle("is-open"));
    },
  },
]);
```

| Key | What it is |
|---|---|
| `html(data, PS)` | Required. Returns the markup inside the root. |
| `cls(data, PS)` | Root classes. `ps ps-js` and `ps-look--<look>` are added for you. |
| `style(data, PS)` | The root's `style`. Default: `PS.style(s)` (colours, radius, margins). To add to it: `PS.style(s) + "--ps-x: 1; "`. |
| `attrs(data, PS)` | More root attributes. `null` / `false` leaves one out, `true` prints it empty. |
| `mount(el, data, PS)` | Behaviour. Runs once per section, on finished markup. Leave it out when there is none: then the page doesn't even load the type's script. |
| `interact: false` | The type calls `PS.track(data, "interact")` itself. Default: any click or change of a control inside the section counts. |
| `v` | A number (default 1). Raise it when `mount()` starts to need markup that already published HTML doesn't have. |

`data` = `{ type, code, block, id, s, live, ctx }`: `s` = settings in the shopper's language, `id` = the root's id (build unique ids from it), `ctx` = the page (below).

### Rules for `html()` (also `cls`, `style`, `attrs`)

- **Same input, same output.** It runs in the app and maybe again in the browser. No `document` or `window`, no date, no random numbers (the app throws): that belongs in `mount()`. Nothing at the top level of the file may touch the page either.
- In the app there is no product, cart, customer or page: `ctx` is empty. Print what is known (heading, frame) and placeholders **of the final size** for the rest, so nothing jumps.
- Reading `ctx`, `PS.preview`, `PS.previewState` or `PS.variant()` makes the browser run `html()` again. Read them only in the branches that need them. `PS.money(cents, ctx)` and `PS.live(data)` are free.
- Money: `PS.money(cents, ctx)`. In stored HTML it is a token that Liquid turns into the shopper's currency.
- `PS.live(data)` = up to 5 values only Liquid knows and the first paint needs (stock, saving, shop name…). Add them per type in `snippets/ps-live.liquid`; the word `off` there means "nothing for this product". In the app they are tokens: print them, never compute with them or test them.
- Data only `mount()` or a redraw needs goes into `ctx` through `snippets/ps-data.liquid`.
- Escape every value with `PS.esc` / `PS.fill`.

### `ctx`

`currency`, `locale`, `page` (page type), `design` (theme editor), `template`, `template_suffix`, `tz` (the store's time zone), `routes`
(`root`, `cart`, `cart_add`, `recommendations`, `products`), `cart` (`item_count`, `total_price`, `total_discount`; `items` on the cart page), `customer.first_name`,
`collection` (`handle`, `title`), `product` (`id`, `handle`, `title`, `url`, `vendor`, `type`, `tags`, `price`, `compare_at_price`, `available`, `image`, `variant`, `options`, `pickup`, `variants[]`).
Prices are integers in cents, in the shopper's currency. `product` is missing off product pages. Other data is fetched in `mount()`; in previews read `window.PS_PREVIEW_DATA` instead.

### `PS` helpers

| Helper | What it does |
|---|---|
| `PS.esc(text)`, `PS.fill("Only {n} left", { n })` | Escaped text, with tokens. |
| `PS.has(v)`, `PS.or(v, fallback)` | Liquid's `!= blank` (0 counts as a value, spaces don't) and `default`. |
| `PS.icon(name)`, `PS.iconImg(name)` | A built-in or uploaded icon; `iconImg` = only an uploaded one, else `""`. |
| `PS.linked(html, url, cls?)` | The text as a link (`.ps-link`) when the merchant set one, else the text itself. |
| `PS.money(cents, ctx)`, `PS.sized(url, w)` | Price text; a CDN photo at most `w` px wide. |
| `PS.style(s)`, `PS.live(data)` | See above. |
| `PS.variantId()`, `PS.variant(ctx, id?)`, `PS.onVariantChange(fn)` | The selected variant, on any theme. |
| `PS.productForm()` | The product form with the Add to cart button (not Shop Pay's). |
| `PS.addToCart(items)`, `PS.onAddToCart(fn)`, `PS.liveCart.on(fn, now)`, `PS.cartEvents(cart)` | Cart, including the theme's own cart display. |
| `PS.portal(el, className)` | A layer at the end of `<body>` for popups and fixed bars. |
| `PS.onScreen(el, fn)`, `PS.inView(el, fn, options)` | `fn(true / false)` each time it enters or leaves the screen; `fn` when it comes into view. |
| `PS.reducedMotion()`, `PS.scrollTo(el, block)` | Never use `scrollIntoView`: in a preview it moves the Shopify admin. |
| `PS.track(data, "interact" / "add_to_cart")` | docs/ANALYTICS.md. Views are automatic. |
| `PS.preview`, `PS.previewState` | Admin preview, and its "Show:" state (`app/widgets/previewStates.ts`). |

### Popups, floating tabs, fixed bars

They never render inside the section (a theme's `transform` or `overflow` would trap them): `const layer = PS.portal(el, "ps-x__layer")` in `mount()`. z-index ≤ 50 unless it is a modal; modals need `role="dialog"`, `aria-modal`, a focus trap and Escape. One per page: check for `.ps-portal[data-ps-type="<type>"]` first. In the theme editor (`ctx.design`) show it at once.

## Speed rules (the merchant's page must not get slower)

- No network call at load unless the section can't show without it; if it fails, hide the section quietly.
- `mount()` stays under 50 ms on a slow phone. Don't read layout (`offsetWidth`, `getBoundingClientRect`) after writing in a loop: read everything first.
- A tap paints its feedback first; network and heavy work come after.
- Timers and animations run only while the section is on screen (`PS.onScreen`), never faster than once a second unless the design needs it. Scroll and touch listeners are `{ passive: true }` and work at most once per frame.
- No layout shift after the first paint. Images have `width`, `height`, `alt` and `loading="lazy"`; a hero at the top of the page is not lazy.
- JS ≤ 10 KB per type, no libraries, no other hosts.

## Design rules

- Container queries, not media queries; grids use `minmax(0, 1fr)`; no sideways overflow at 390 px.
- Use the tokens and classes of `ps-base.css` (`--ps-accent`, `--ps-text`, `--ps-bg`, `--ps-radius`, `--ps-line`, `--ps-soft`, `--ps-muted`; `.ps-heading`, `.ps-surface`, `.ps-surface--bordered`, `.ps-icon-badge`, `.ps-visually-hidden`). Inherit the theme's font. Class names are `ps-<short>__<part>`: merchants' saved Design styles and custom CSS point at them, so don't rename them later.
- Motion only without `prefers-reduced-motion`. Real buttons and links, labels on icon buttons, contrast ≥ 4.5:1.
- No client or brand names, also not in default texts.

## Storage

One JSON metafield per section, `app.metafields.proven.w_<CODE>` (`app/services/section-metafields.server.ts`); only changed ones are written, `proven.index` remembers their hashes.
`type`, `s` settings, `h` prepared HTML, `l` / `hl` the same per language, `css`, `t` and `d` A/B test, `o` devices it is on, `r` where it may show, `tz`. A draft on the Free plan is `{ type, x: 1 }`.
Shopify's limit is 128 KB each: a section that is too big loses its prepared HTML first (the browser draws it), then publishing it fails with a message.
Custom data rows are the same `{ s, l, h, hl }` per section in the product's or collection's `$app:proven.sections`.
**After changing a renderer's markup, sections must be published again** (it happens on each shop's first admin load after a server start) or the browser redraws them.

## Check

```bash
node scripts/qa/render-blocks.mjs <type>          # 1280 + 390 px: errors, overflow, screenshots in scripts/qa/out
npx tsx --test scripts/qa/registry.test.ts scripts/qa/prepare.test.ts
node scripts/qa/live-mount.mjs                    # mounting, tracking, theme editor, no JavaScript
node scripts/qa/widget-id-test.mjs                # the block's ID lookup
node scripts/qa/speed.mjs <old tree> . <type>     # cost on a slow phone, before and after a change
shopify theme check --path extensions/proven-sections --fail-level error
npx tsc --noEmit
```

`render-blocks` needs `CHROMIUM=<chrome-headless-shell path>` when Playwright's own browser isn't installed.
The extension's Liquid (blocks + snippets) must stay under 100,000 bytes.

## Placeholder photos (`app/preview/placeholders.js`)

A new section's form starts blank. While a merchant's section has no photo, video, product or collection of its own, previews show our sample photos (`SAMPLE_MEDIA` in `renderer.server.js`) and the editor says they are placeholders. They are never saved and never on the store. A new section with photo fields: add its photos to `SAMPLE_MEDIA` and its type to `PLACEHOLDERS`. A layout change never undoes the merchant's work (`applyTemplate`; check: `npx tsx --test scripts/qa/layouts.test.ts`).

## Rows without holes

Merchants fill 1 to 12 items: a grid of cards must not leave empty places because there are fewer items than columns. Use `PS.fitCols(count, columns)` for the column count, or `auto-fit` (never `auto-fill`) in CSS.

