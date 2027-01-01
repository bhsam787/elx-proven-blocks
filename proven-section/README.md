# ELX: Sections, Cart & Bundles

A Shopify app by Echologyx. Merchants add store sections that already won real
A/B tests. Every section in the library shows the tests behind it (wins,
brands, typical revenue lift, the original hypotheses). Merchants customize
each section in the app with a live preview, then add one app block to their
theme and paste the section's ID into it.

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Proof data | `scripts/proof-data/build.py` → `app/data/proof.json` | Reads the winning-test workbooks + the Jira ticket exports, matches every winning test to the sections it supports, and writes the stats, examples and hypotheses. Client names never leave the script: tests are shown by industry (`industries.json`). |
| Section library | `app/sections/catalog.ts` | Name, promise, pitch, psychology and placement of each section. The "Popular" ones (public research instead of our tests) are in `app/sections/popular.ts` + `app/data/research.json`. |
| Theme block | `extensions/proven-sections/blocks/proven-section.liquid` | **One** app block ("ELX Proven Section"). Its only setting is the section ID; it prints the section's finished HTML, which the app made with the type's renderer (`packages/sections/ps-<type>.js` on `ps-core.js`) when it published. How to build one: `docs/SECTION_CONTRACT.md`. |
| Settings forms | `app/widgets/defs/<section>.json` | Each section's settings (Shopify setting format). The app builds the editor from them. |
| Widgets | Prisma `Widget` | A configured section a merchant made (settings, translations, custom CSS, a code like `DLV-4K2P`). |
| Storefront data | app metafields `proven.w_<CODE>` | One JSON metafield per widget: settings, prepared HTML, per-language copies, scoped custom CSS. Publishing writes only the changed ones (`app/services/section-metafields.server.ts`). The block reads it by Widget ID (blank: nothing is shown). |
| Previews | `app/preview/renderer.server.js` | Renders the real app block (and JS section types, with ps-core.js) with liquidjs (Shopify filters imitated), on the demo store ("Northwind", photos in `public/samples`) or the merchant's own products and theme look. |
| Custom CSS studio | `app/routes/app_.css.$widgetId.tsx` | Chopi-style: a CodeMirror editor with live preview and "Select" picking, opened in an App Bridge max modal. CSS is scoped to the widget on the storefront (`app/css/scope.ts`, shared by the server and the browser). |
| Cart drawer | `packages/cart-core`, `packages/cart-renderer`, `app/cart/`, block `cart-drawer.liquid` | A drawer that replaces the theme's cart. One renderer for the admin preview and the storefront. |
| Bundles | `packages/bundle-core`, `packages/bundle-renderer`, `app/bundles/`, block `bundle.liquid`, Function `extensions/elx-bundle-discount` | Quantity tiers, sets, buy X get Y, boxes. The widget, the admin check and the checkout discount share one `evaluate()`. |
| Plans | `app/plans.ts`, `app/services/plan*.server.ts` | Free / Growth / Pro through Shopify App Pricing. |
| Analytics | `extensions/proven-pixel`, `app/routes/api.events.ts`, `app/services/analytics*.ts`, `app/services/pixel.server.ts` | Sections publish `elx_section` events; the app's web pixel sends them (and completed orders) to `/api/events`, which keeps daily counters per widget. The app creates/updates the pixel itself. Details: `docs/ANALYTICS.md`. |

## Admin pages

- **Home**: welcome, proof stats, setup guide, trending sections, goals, ELX Chatbot, support.
- **Section library** and **Popular sections**: filters (goal or evidence, page, saved, search, sort), desktop or mobile previews.
- **Section page**: preview (desktop/mobile), proof or research, winning tests, why it works, "Add to my store".
- **My sections**: every widget with its ID, status, devices, tags, search, duplicate, delete.
- **Editor**: Content, Custom data (per product or collection), Design, Translations and Placement tabs, undo/redo, the Custom CSS studio, and a live preview of the merchant's store.
- **Cart drawer** and **Bundles**: templates, editors, their own CSS studios.
- **A/B tests** and **Analytics**: holdout tests, and results per section, bundle and device.
- **Pricing** and **Help**. **Winning tests** (`/app/tests`) is reached from a section page.

## Commands

```bash
npm run dev                 # shopify app dev
npx prisma migrate dev      # after schema changes (restart dev afterwards)
npm run build:sections      # minify packages/sections into the theme extension (dev, build and deploy do it too)
npx tsc --noEmit            # types
shopify theme check --path extensions/proven-sections --fail-level error

# Rebuild the proof data (Python with openpyxl, pandas, beautifulsoup4)
python scripts/proof-data/build.py "../Winning_Tests 1.xlsx" "../Winning_Tests_Tickets"
```

## QA tools (`scripts/qa`)

| Script | What it checks |
|---|---|
| `npx tsx --test scripts/qa/registry.test.ts` | Every section type is registered everywhere it must be (settings, ID prefix, pages, storefront files). Run it after adding a section. |
| `render-blocks.mjs [types]` | Renders every section type through the app block at 1280 and 390 px: screenshots, console errors, overflow, unmounted JS sections. `INTERACTIVE=0` (static page instead of the interactive demo store), `CHROMIUM=<chrome-headless-shell path>`, `PS_EXTRA_DIRS=<folder>` (types not in the extension yet). |
| `admin.mjs <path> <name>` | Opens an app page in the logged-in Chromium (`--remote-debugging-port=9333`), screenshots it in viewport chunks, reports overflow and banners. `APP_WIDTH=390` narrows the app, `--click`, `--eval`. |
| `cart-drawer.mjs [themeIds]` | The cart drawer on real draft themes (add, quantity, discount code, close). `CDP=1` uses the logged-in Chromium. |
| `settings-audit.mjs` | Changes one setting at a time and compares pixels: finds settings that do nothing (~10 minutes). |
| `ignored-gen.ts`, `ignored-measure.mjs` | Rebuild `app/widgets/ignoredSettings.ts` (options a layout ignores) after section CSS/JS changes. |
| `placement-sheet.mjs <outDir> [types]` | Contact sheets of every section in its place on the demo page. |
| `storefront.mjs [path] [label] [themeId]` | The live store (password `sam`) at desktop, laptop, tablet and phone sizes. |
| `widget-id-test.mjs` | The storefront widget lookup in the real Liquid (blank ID, explicit ID, case/spaces, translation, unknown ID, theme-editor notes). |
| `prepare.test.ts` (`npx tsx --test`) | The HTML prepared at publish time, and the size limit of a section's metafield. |
| `live-mount.mjs` | `QA_BUILT=1` tests the minified files. A store page: sections mount near the screen or on idle, taps before that work, tracking, A/B hiding, theme editor, no JavaScript. |
| `speed.mjs <old tree> <new tree> <types>` | Bytes, requests, first paint, layout shift, blocking time and tap delay on a slow phone, old against new. |
| `a11y.mjs` | axe-core audit of every rendered block (serious/critical issues). Takes `CHROMIUM=` like render-blocks. |

## Limits to keep in mind

- One theme app extension per app; its Liquid must stay under 100 KB. Settings live in the app for that reason.
- In Liquid output tags (`{{ }}`) a string can't contain `{` or `}`; assign such tokens in a `{% %}` tag first.
- The running dev server keeps the Prisma client it started with: restart `shopify app dev` after a migration (the analytics code reads and writes its tables with SQL, so it works either way, but the rest of the app needs the new client). Custom CSS is read and written with SQL too.
- New scopes (`write_pixels,read_customer_events`, for the analytics pixel): the merchant must approve them; on the dev store, `shopify app dev` prompts after a restart. Until then the pixel status is "error" and nothing is tracked.

## Privacy

- No personal data is stored. The pixel loads only with the visitor's **analytics** consent (not marketing, not a sale of data) and sends widget codes, an action, a day, and for orders the order id, total and currency, plus the widget codes the visitor saw in the last 7 days.
- The app keeps daily counters per widget and shop, and order ids only to avoid counting an order twice (deleted after 60 days). No IP addresses, customer ids, emails, cart contents or browsing history are stored (IPs are used in memory for rate limiting only).
- The visitor's browser keeps the codes seen (`elx_ps_seen`, 7 days) and, for holdout tests, a random bucket number per code (`elx_ps_ab`).
- `customers/data_request` and `customers/redact`: nothing to return or delete. `shop/redact`: deleting the `Shop` row cascades to widgets, analytics counters and order ids.
