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
| Theme blocks | `extensions/proven-sections/blocks/*.liquid` | One app block per section. The block only has a **Widget ID** setting; everything else comes from the app (below). |
| Settings forms | `app/widgets/defs/<section>.json` | Each section's settings (Shopify setting format). The app builds the editor from them. |
| Widgets | Prisma `Widget` | A configured section a merchant made (settings, translations, custom CSS, a code like `DLV-4K2P`). |
| Storefront data | app metafield `proven.widgets` | Saving any widget rewrites one JSON metafield with every widget. Blocks read it by Widget ID (blank: the shop's default widget of that type). Per-language copies live under `l`, scoped custom CSS under `css`. |
| Previews | `app/preview/renderer.server.js` | Renders the real Liquid blocks with liquidjs (Shopify filters imitated), on a sample store (Fashion, Beauty, Home, photos in `public/samples`) or the merchant's own products. |
| Custom CSS studio | `app/routes/app_.css.$widgetId.tsx` | Chopi-style: a CodeMirror editor with live preview and "Select" picking, opened in an App Bridge max modal. CSS is scoped to the widget on the storefront (`app/css/scope.server.ts`). |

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
| `render-blocks.mjs [handles]` | Renders blocks at 1280 and 390 px, screenshots, console errors, overflow. `STORE=beauty\|home` for other sample stores. |
| `admin.mjs <path> <name>` | Opens an app page in the logged-in Chromium (`--remote-debugging-port=9333`), screenshots it in viewport chunks, reports overflow and banners. `APP_WIDTH=390` narrows the app, `--click`, `--eval`. |
| `editor-flow.mjs`, `css-flow.mjs` | Edit → live preview → save; CSS studio pick → type → preview → save. |
| `deeplink.mjs <handle> <template> <target>` | Opens the "Add to theme" deep link in the theme editor (`SAVE=1` saves the theme). |
| `theme-add.mjs "<Section name>"` | Adds a section from the theme editor's Apps picker. |
| `storefront.mjs [path] [label] [themeId]` | The live store (password `sam`) at desktop, laptop, tablet and phone sizes. |
| `theme-all.sh <themeId>` | Adds every section to a theme with the deep links and saves it. |
| `widget-id-test.mjs` | The storefront widget lookup in the real Liquid (default, explicit ID, case/spaces, translation, unknown ID, other type). |
| `a11y.mjs` | axe-core audit of every rendered block (serious/critical issues). |

## Limits to keep in mind

- One theme app extension per app; its Liquid must stay under 100 KB. Settings live in the app for that reason.
- In Liquid output tags (`{{ }}`) a string can't contain `{` or `}`; assign such tokens in a `{% %}` tag first.
- The running dev server keeps the Prisma client it started with: restart it after a migration. Custom CSS is read and written with SQL, so it works either way.
