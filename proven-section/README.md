# ELX - Proven Section

A Shopify app by Echologyx. Merchants add store sections that already won real
A/B tests. Every section in the library shows the tests behind it (wins,
brands, typical revenue lift, the original hypotheses). Merchants customize
each section in the app with a live preview and add it to their theme in one
click.

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Proof data | `scripts/proof-data/build.py` → `app/data/proof.json` | Reads `Winning_Tests.xlsx` + the Jira ticket exports, matches every winning test to the sections it supports, and writes the stats, examples and hypotheses. Client names never leave the script: tests are shown by industry (`industries.json`). |
| Section library | `app/sections/catalog.ts` | Name, promise, pitch, psychology, placement and plan tier of each section. |
| Theme block | `extensions/proven-sections/blocks/proven-section.liquid` | **One** app block ("ELX Proven Section"). Its only setting is the section ID; it renders that widget's type: a Liquid snippet (`snippets/ps-s-<type>.liquid`) or a JS section type (`assets/ps-<type>.js` on `assets/ps-core.js`). New types: `docs/SECTION_CONTRACT.md`. |
| Settings forms | `app/widgets/defs/<section>.json` | Each section's settings (Shopify setting format). The app builds the editor from them. |
| Widgets | Prisma `Widget` | A configured section a merchant made (settings, translations, custom CSS, a code like `DLV-4K2P`). |
| Storefront data | app metafield `proven.widgets` | Saving any widget rewrites one JSON metafield with every widget. The block reads it by Widget ID (blank: nothing is shown). Per-language copies live under `l`, scoped custom CSS under `css`. |
| Previews | `app/preview/renderer.server.js` | Renders the real app block (and JS section types, with ps-core.js) with liquidjs (Shopify filters imitated), on a sample store (Fashion, Beauty, Home, photos in `public/samples`) or the merchant's own products. |
| Custom CSS studio | `app/routes/app_.css.$widgetId.tsx` | Chopi-style: a CodeMirror editor with live preview and "Select" picking, opened in an App Bridge max modal. CSS is scoped to the widget on the storefront (`app/css/scope.ts`, shared by the server and the browser). |
| Analytics | `extensions/proven-pixel`, `app/routes/api.events.ts`, `app/services/analytics*.ts`, `app/services/pixel.server.ts` | Sections publish `elx_section` events; the app's web pixel sends them (and completed orders) to `/api/events`, which keeps daily counters per widget. The app creates/updates the pixel itself. Details: `docs/ANALYTICS.md`. |

## Admin pages

- **Home**: welcome, proof stats, setup guide, trending sections, goals, leaderboard, ELX Chatbot.
- **Section library**: filters (goal, page, saved, search, sort) and the sample-store switch.
- **Section page**: preview (desktop/mobile, Fashion/Beauty/Home), proof panel, winning tests, hypotheses, why it works.
- **My sections**: every widget with its ID, default flag, "on theme" status, add to theme, duplicate, delete.
- **Editor**: grouped settings with color pickers, sliders, icon pickers and resource pickers. Also quick styles, undo/redo, reset to proven defaults, translations, the Custom CSS studio, and a live preview (desktop/mobile, page/section-only, sample store or your products).
- **Pricing** (UI only, billing not wired) and **Help**.

## Commands

```bash
npm run dev                 # shopify app dev
npx prisma migrate dev      # after schema changes (restart dev afterwards)
npx tsc --noEmit            # types
shopify theme check --path extensions/proven-sections --fail-level error

# Rebuild the proof data (Python with openpyxl, pandas, beautifulsoup4)
python scripts/proof-data/build.py "../Winning_Tests.xlsx" "../Winning_Tests_Tickets"
```

## QA tools (`scripts/qa`)

| Script | What it checks |
|---|---|
| `render-blocks.mjs [types]` | Renders every section type through the app block at 1280 and 390 px: screenshots, console errors, overflow, unmounted JS sections. `INTERACTIVE=0` (static page instead of the interactive demo store), `CHROMIUM=<chrome-headless-shell path>`, `PS_EXTRA_DIRS=<folder>` (types not in the extension yet). |
| `admin.mjs <path> <name>` | Opens an app page in the logged-in Chromium (`--remote-debugging-port=9333`), screenshots it in viewport chunks, reports overflow and banners. `APP_WIDTH=390` narrows the app, `--click`, `--eval`. |
| `editor-flow.mjs`, `css-flow.mjs` | Edit → live preview → save; CSS studio pick → type → preview → save. They only touch widgets named "QA…" (`WIDGET=<id>` for editor-flow). Selectors predate the Polaris `s-button` switch: update them before relying on these. |
| `deeplink.mjs <handle> <template> <target>` | Opens the "Add to theme" deep link in the theme editor (`SAVE=1` saves the theme). |
| `theme-add.mjs "<Section name>" <template> <draftThemeId>` | Adds a section from the theme editor's Apps picker and saves a draft theme (refuses `current`). |
| `storefront.mjs [path] [label] [themeId]` | The live store (password `sam`) at desktop, laptop, tablet and phone sizes. |
| `theme-all.sh <draftThemeId>` | Adds every section to a theme with the deep links and saves it. |
| `widget-id-test.mjs` | The storefront widget lookup in the real Liquid (blank ID, explicit ID, case/spaces, translation, unknown ID, theme-editor notes). |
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
