# ELX - Proven Section: project context

Hand-off notes for any new chat. Read this first, then `proven-section/README.md` (architecture, commands, QA scripts) and `DATA_ISSUES.md` (data problems).

## What this is

A Shopify app by **Echologyx Ltd**, named **"ELX - Proven Section"**. Merchants add store sections that already **won real A/B tests**. The proof comes from Echologyx's own CRO test history in this folder:

- `Winning_Tests.xlsx`: the list of winning tests (client, page, device, lift, dates…)
- `Winning_Tests_Tickets/`: 631 Jira HTML exports with each test's hypothesis and details.

Each section in the app is "marketed" with that data (wins, number of brands, typical revenue lift, example tests, hypotheses) so merchants want to add it. **Client and brand names must never appear**: tests are shown by industry ("Nutrition brand").

## Folder layout

```
Proven Section/              (git repo, one commit so far)
├── CONTEXT.md               this file
├── DATA_ISSUES.md           problems found in the Excel/Jira data
├── Winning_Tests.xlsx
├── Winning_Tests_Tickets/
└── proven-section/          the Shopify app (README.md inside)
```

The app is modelled on the user's earlier app **Chopi** (`/Users/shiam/Shopify/App Development/chopify-mobile-menu`). It uses the same stack and UI concepts, including the same custom CSS studio.

## Stack

- React Router 7 (`@shopify/shopify-app-react-router`), Polaris web components (`s-page`, `s-section`…), App Bridge (max modal, resourcePicker, toast).
- Prisma on **Neon Postgres**. `.env` holds `DATABASE_URL` (pooler) and `DIRECT_URL` (non-pooler). It's private, never print or commit it.
- One theme app extension: `extensions/proven-sections` with 25 app blocks.
- App: client_id `4f4fd84ae69c927d38ad4c5070f85499`, scopes `read_products,read_themes,read_locales`.
- Dev store **shiam-dev-05**, storefront password **`sam`**. Live theme Horizon. Draft themes used for QA: Dawn 195721920880, Savor 195722019184, Tinker 195721953648, Dwell 195721986416.

## Core architecture decisions (made by the user, keep them)

1. **Settings live in the app admin, not the theme editor.** Each block's only theme setting is **Widget ID**.
2. A configured section is a **Widget** (Prisma), with a code like `DLV-4K2P`. The one app block can be used many times on a page, each with a different widget ID. A blank ID renders nothing.
3. All widgets are published into **one app-data JSON metafield**, `app.metafields.proven.widgets`:
   `{v, defaults:{type:code}, widgets:{CODE:{type, s:settings, l:{locale:settings}, css}}}`.
   It holds translations per locale under `l`, and custom CSS (scoped server-side to `[data-ps-widget="CODE"]`) under `css`.
4. Settings forms come from `app/widgets/defs/<section>.json` (Shopify setting format). They were moved out of the block schemas because of the **100 KB Liquid limit** per extension. Total Liquid is about 92 KB (2026-12-02), after compacting comments, schema JSON and `{% liquid %}` indentation with `scratchpad/trim_liquid.py`. New blocks must stay ≤3.5 KB, and the extension total must stay under 100 KB.
5. **Pricing is UI only** (Starter $0 / Growth $19 / Scale $49). Billing will be wired later.
6. **Admin look = native Polaris (user, 2026-12-12; replaces the ELX Chatbot palette).** The CEO found the orange/slate ELX look "sweet but against Shopify's native colors". The admin is rebuilt with Polaris web components as far as possible (`s-section` cards with heading/subheading/secondary-actions, tiles, `s-table`, `s-badge`, Polaris fields), following the App Home templates (Homepage, Index, Details, Settings). Custom CSS only where Polaris can't (previews, charts, device frames), with Polaris values only (text #303030, subdued #616161, border #e3e3e3, subdued surface #f7f7f7, success #29845a, chart blue #2c8ae8). Per-page extra CSS lives in `app/styles/p-{library,popular,manage,analytics,editor}.css`, loaded after app.css. **The hero banners stay as they are for now** (home `pv-hero2`, `PageHero` on each page, analytics `pv-an-hero`, the ELX Chatbot promo); they still use the old ELX palette.
   - Old branding notes (ELX Chatbot palette: orange `#fc4c02`, slate `#0f172a`, green `#43a047`, Roboto) now apply only to those banners and the logo. The home page has a welcome hero, an Echologyx byline and an **ELX Chatbot promo** ("our product").
   - The promo uses the **official ELX Chatbot logo**, taken unchanged from elxchatbot.ai and stored in `public/brand/elx-chatbot-*.svg`, and the site's light look (peach `#fcf5f3`, pill buttons). The logo only exists for light backgrounds, so don't put it on dark.
   - Its links go to `app.elxchatbot.ai/register/` and `apps.shopify.com/elx-chatbot`.
   - Don't use the Proven Section mark (`ElxMark`) for the chatbot.
   - The whole home page uses the same palette (2026-12-02): `.pv-home` scope, `pv-hero2` hero ("Most proven" board, 4 stat tiles, trust chips), `pv-pill` buttons, orange eyebrows on section heads, and goal icons all in orange tint.
   - The chat demo plays itself: `app/components/ElxChatDemo.tsx`.
   - Proven Section mark (2026-12-02, user chose option 1 "Proven page"): orange rounded tile with a page whose middle section is checked. `ElxMark`/`ElxLogo` (`MarkShapes`), `brand/*-mark.svg`, `*-logo.svg`, `app-icon-1200.png` and the feature image are updated. The user still has to upload the new app icon in the Partner Dashboard.
7. **Custom CSS** works the Chopi way. It's a separate route `app_.css.$widgetId` with CodeMirror, lint and format, and click-to-select layers, opened in an App Bridge `variant="max"` modal from the editor.

## The 25 sections

Announcement bar, Benefit checklist, Bestseller badge, Bundle picker, Category cards, Comparison table, Complete the look, Delivery promise, Details accordion, Feature callouts, Fit confidence, Free-shipping bar, Guarantee seal, Review highlights, Sale countdown, Savings price, Sticky add-to-cart, Stock urgency, Trust badges, Video spotlight.

Added 2026-12-02 from `SECTION_CANDIDATES.md`, each built by a sub-agent with no Figma:
- Quality highlights (`quality-highlights`, QLT)
- Why it's loved (`why-loved`, WHY)
- Tabbed product slider (`product-tabs`, TAB)
- Sale & promo banner (`promo-banner`, PRM)
- Price per portion (`price-per-unit`, PPU)

The catalog (pitch, goal, page, principle, placement, tier) is in `app/sections/catalog.ts`, and the proof per section in `app/data/proof.json`.

## Admin pages

Home, Section library, Section detail (preview + proof), My sections, Editor (settings, quick styles, undo/redo, translations, Custom CSS, live preview on sample Fashion/Beauty/Home stores or the merchant's products), **Winning tests** explorer (all tests, filterable), Pricing, Help.

Previews render the real Liquid blocks with liquidjs (`app/preview/renderer.server.js`). **One demo store only** ("Northwind", merino basics): the Fashion/Beauty/Home choice was removed from the whole app (2026-12-02, user decision). Sample photos are in `public/samples` (generated by the user in Cursor from prompts Claude wrote); extra section photos are in `public/samples/demo/` (24 images generated 2026-12-02 from `public/samples/IMAGE_PROMPTS.md`); all in use, checked with render-blocks). The defaults of whats-inside (merino hoodie, storage bag, care card, drawcord), expert-pick (textile designer) and the shop-the-look hotspots now match these photos.

## Proof data pipeline

```bash
cd proven-section
python scripts/proof-data/build.py "../Winning_Tests 1.xlsx" "../Winning_Tests_Tickets"
# the 3rd argument (Winning_Tests_Tickets_Missing/) and the 4th (Winning_Tests_New.xlsx) are auto-detected
```

Sources:
- the first workbook. The user renamed it `Winning_Tests 1.xlsx`; either name works.
- `Winning_Tests_New.xlsx`: ABlyft winners with revenue data. It covers the whole `_Missing` folder, plus 7 tests.
- `Winning_Tests_Tickets/` and `Winning_Tests_Tickets_Missing/`.

Tests are merged by key, and repeated ABlyft runs count once.

**Lift policy:**
- The lift is revenue per visitor, variation vs control.
- Without revenue columns, the primary uplift is used, but only for revenue, purchase or order goals. Click and lead goals never count.
- A lift is left out (the test still counts as a win) when confidence < 0.8, |lift| > 60%, or the test is flagged as an artifact. The reasons go to `scripts/proof-data/lift_exclusions.csv`.

`build.py` matches tests to sections with keyword rules (`SECTION_RULES`), anonymizes clients via `industries.json`, scrubs Jira keys and product-line names, replaces jargon, and writes `app/data/proof.json` and `app/data/tests.json`.

## Code map (proven-section/)

| Area | Files |
|---|---|
| Server setup | `app/shopify.server.ts`: after auth it syncs the shop and republishes widgets, because a reinstall wipes the metafield. `app/models/shop.server.ts` |
| DB | `prisma/schema.prisma`: Session, Shop (plan FREE/GROWTH/SCALE), SavedSection, SectionEvent, Widget (code unique per shop, settings, translations, customCss, isDefault) |
| Widgets | `app/services/widgets.server.ts`: create, update, duplicate, make default, delete, `publishWidgets` (metafieldsSet). Custom CSS is read and written with raw SQL (`customCssOf`, `setCustomCss`) because the running dev server had a stale Prisma client |
| Section defs | `app/widgets/registry.ts`, `app/widgets/defs/*.json`, `app/widgets/SettingsForm.tsx` (all form controls), `app/widgets/presets.ts` (quick styles: Clean, Bold, Soft, Dark, Sharp) |
| Catalog + proof | `app/sections/catalog.ts` (includes `addToThemeUrl` deep link), `app/sections/proof.ts` (trend score, `pct`), `app/sections/ui.tsx` (SectionCard, ProofPanel, LiftBars), `app/sections/stages.json` |
| Preview | `app/preview/renderer.server.js` (liquidjs and Shopify filters, DEMO_STORE, store shell: header/footer/cart drawer), `app/preview/demo-store.js` (interactive demo runtime), `app/services/preview.server.ts`, `app/components/PreviewFrame.tsx` (iframe srcdoc, auto height, live update), `app/components/DevicePreview.tsx` (desktop + phone kept mounted, smooth switch) |
| CSS studio | `app/css/*` (CssCodeEditor, cssTools, scope.server.ts, vocabulary, CustomCssPanel), route `app_.css.$widgetId.tsx` |
| Routes | `app._index` (home), `app.library._index`, `app.library.$id`, `app.widgets._index`, `app.widgets.$id` (editor), `app.tests`, `app.pricing`, `app.help`, `app.api.preview` |
| Styles | `app/styles/app.css` (ELX tokens, all `pv-*` classes) |
| Brand | `brand/` (app icon 1200, logo and mark SVG, `listing/LISTING.md` App Store copy, feature image) |

## Theme block pattern (one app block, since 2026-12-02)

The extension has **one app block**, `blocks/proven-section.liquid` ("ELX Proven Section", handle `proven-section`). Its only setting is the section ID. It reads `app.metafields.proven.widgets.value.widgets[CODE]`, picks the locale copy (`l[iso] | default: s`), prints the type's CSS and the scoped custom CSS, then `case type`:

- **Liquid types** (the 25 existing ones): `snippets/ps-s-<type>.liquid`, rendered with `s`, `ps_code`, `block`, `product`. Their JS (`ps-<type>.js`, `defer`) loads from the block unless the type is in the block's no-JS list; every asset JS is guarded against running twice.
- **JS types** (every new section): the `else` branch renders `snippets/ps-js.liquid`, a mount `<div class="ps ps-js" data-ps-type data-ps-widget>` with a JSON blob (settings + compact page context), plus `ps-core.js` and `ps-<type>.js`. **0 bytes of Liquid per type.** How to build one: `proven-section/docs/SECTION_CONTRACT.md`.
- **Blank ID renders nothing** (no more "default widget" on the storefront); the theme editor shows "Paste your section ID…". Unknown ID: nothing, plus a "not found" note in the editor.
- Liquid total: about 76 KB of 100 KB (blocks + snippets).
- Blocks use `"target": "section"`. Layouts use **container queries**. `ps-base.css` (schema stylesheet) has a `.shopify-app-block:has(> .ps)` stretch fix for Horizon.
- The sticky ATC hides itself when the theme already has a sticky bar. The bundle picker only presets the quantity when it sits near the buy button.

"Add to theme" deep link format:

```
https://{shop}/admin/themes/current/editor?template=…&addAppBlockId={apiKey}/proven-section&target=mainSection|newAppsSection|sectionGroup:header
```

## Lessons learned (don't repeat)

- Liquid output tags `{{ }}` can't contain a string with `{` or `}`; assign it in `{% %}` first.
- Images need `width` and `height` attributes (theme check rule).
- The Admin API product `sortKey` BEST_SELLING is invalid there; use UPDATED_AT.
- Grids need `minmax(0,1fr)` and `box-sizing`, or panels overflow.
- CodeMirror styles break inside the main app layout, which is why the CSS studio is a separate route.
- Never let QA scripts edit real merchant-facing widgets. Pin test widgets: one test once overwrote a countdown's text.

## Current state

- Built, type-checks and builds. 2026-12-02: Analytics and A/B tests split into two pages (see 4b). `shopify theme check` reports 0 offenses.
- 2026-12-02 (later):
  - **63 sections.** The 38 builder types from `NEW_SECTIONS.md` (batches 1–6, all JS types) are merged into `catalog.ts`, `CODE_PREFIX`, `stages.json` and the renderer's `SAMPLE_MEDIA`. `render-blocks.mjs` is all clean in the 3 sample stores; Liquid is 76.5 KB.
  - Proof rules for the 38 new types are written (2026-12-02) and the "Early evidence" label is built. See Open issues 3.
  - **Storefront analytics are central** in the block and `ps-core.js`: view (50% visible for 1 s), interact, the holdout hide before paint, and `PS.track` dedupe.
  - **My sections** uses the default page width and paginates 10 per page (`?page=`, server-side).
  - **Library** has a new filter bar: `.pv-lf*` classes plus the `.pv-seg` segmented control. The old `.pv-pill` clashed with the home `.pv-pill`.
  - **"Add to theme" paste helper (user chose it over theme-write auto-fill, 2026-12-02):** Shopify deep links can't fill block settings. On hover or click of Add to theme, the app writes app-data metafield `proven.pending` = `{c: code, at}` (`setPendingWidget`, route `app.api.pending`). In the theme editor only, an EMPTY ELX block with a pending code younger than 30 min shows only `snippets/ps-paste.liquid` ("Almost there! Paste this ID…" plus a copy chip); the section itself renders only after the ID is pasted (user, 2026-12-15). The storefront is unchanged: a blank ID renders nothing. QA: `scripts/qa/paste-helper.mjs` (opens the editor and never saves).
  - **Help** uses the default width and has a support form: `app/services/support.server.ts` and `support-topics.ts`, table `SupportRequest`. Requests are always stored; they are emailed only when `SUPPORT_EMAIL` and `SMTP_*` are set in `.env` (nodemailer), with Reply-To set to the merchant and a confirmation sent to the merchant. **SMTP and the support inbox are not configured yet.**
- 2026-12-02: storefront moved to ONE app block (`proven-section`) + per-type snippets / JS types (see Theme block pattern). Previews render through it and are byte-identical (whitespace aside) to before for all 25 types x 3 stores; `render-blocks.mjs` is clean at 1280/390 for fashion, beauty and home. Not yet re-checked on real themes after the switch (old per-type blocks placed on themes are gone).
- Storefront QA passed on Horizon, Dawn, Savor, Tinker and Dwell (product, home and cart pages; desktop, laptop, tablet, phone). All 20 blocks render clean in the 3 sample stores. The axe audit is clean.
- Admin QA passed at 390 px, 820 px and desktop.
- Horizon-family themes put deep-linked product blocks *below* the product, not in the buy box. The Help page tells merchants to drag the block into "Details". Dawn places them in the buy box.

- 2026-12-02: **Interactive demo store in big previews** (section page, editor; `interactive: true`): swatches pick a variant (XL is sold out), thumbnails switch the photo, quantity, Add to cart → in-memory cart (fetch mock for /cart/*.js, /products/*.js, recommendations, collections), header count, cart drawer, cart page +/−, links/forms stay in the demo; cart shared by desktop and phone frames via sessionStorage. `PS.addToCart` uses it when `window.PS_DEMO` is set. Sections themselves still render in preview mode (`PS.preview`), so cart-reactive sections (free-shipping bar, free gift, cart timer…) show their showcase state rather than following the demo cart. Library and My sections thumbnails stay static. Desktop/Mobile switch no longer jumps (`DevicePreview`). QA: render-blocks 126/126 clean (interactive by default, `INTERACTIVE=0` for static), demo interaction test 16/16 (scratchpad `demo/interact.mjs`).

- 2026-12-02: **ELX bot on every page** (Chopi style): `PageHero` (bot stage + rotating lines) on My sections, Library, Help, Pricing, Winning tests; `ElxGuide` beside the editor preview reacts to setting changes (hide × / "Show ELX"); section page has an `ElxBotTip` that states the proof (or an honest note for Early evidence). 9 extra poses in `ElxBot.tsx` / `elx-bot.css`.

- 2026-12-02: Analytics section table sizes by its card (container queries; full columns ≥980px, 6 columns, then cards ≤620px); sections not seen yet collapse into one "N not seen yet" list; 10 per page with the shared `Pager`; $0 rows show no revenue bar and no flat sparkline. "What these numbers mean" is now `app/components/MetricExplainer.tsx`: tabs per metric with sliders/dot examples and "Sort my sections by…" (window event `pv-an-sort`). A/B tests page paginates 10 per page (`?page=`, client-side; `?focus=` opens the right page). Since 2026-12-06 (user) the list is sorted by last change, newest first (max of createdAt, updatedAt, testStartedAt), and each row shows "Updated … ago" (shared `app/utils/time.ts` `timeAgo`, also used by My sections). Shared `app/components/Pager.tsx` (also used by My sections).

- 2026-12-02: Winning tests page: default width, library-style filter card (`.pv-lf`: search, industry, section, sort, "Full winners only", scrollable page segment with counts), result line with Clear filters, 20 per page with the shared `Pager` (button mode `onPage`).

- 2026-12-02: **Section QA pass (agents qa-a/b/c/d done, all 63 types; real-theme qa-theme still running).** Dozens of per-type fixes (money via `PS.money` + shop `money_format` instead of Intl, `PS.onVariant`, `PS.addToCart` + add_to_cart tracking, long-text overflow, empty states, popups 1-per-page, reduced motion). Shared fixes: previews load `ps-core.js` and sample variants (with stock) for every type; EUR sample format `{{amount_with_comma_separator}} €`; `.ps{overflow-wrap:anywhere}`; `.ps.ps-portal{width:auto;box-sizing:border-box}`; empty `.ps-js` drops its margins; `render-blocks.mjs` reports hidden sections instead of crashing; demo cart +/− now dispatches cart:refresh/update/updated so cart sections follow it. render-blocks 126/126 clean; theme check 0 offenses; Liquid ~74.8 KB.
  - Honesty decisions (Claude, under the user's "do what's best"): bestseller badge's random "people viewing" count removed; cart-timer defaults to the honest "note" mode; new widgets start with blank example discount codes (promo-code-box `code`, discount-applied `offers`) and a sale-countdown `end_at` 7 days out (`freshDefaults` in widgets.server.ts); recently-viewed setup says to add it to product pages.
  - Still open from QA: product-finder quiz maps answer n → result n (question 2 rarely matters; needs per-answer mapping); delivery-promise uses the shopper's clock, not the store timezone; bundle-picker discounts must be created by the merchant (form note added; auto-create would need `write_discounts`); review-highlights hides "Read all reviews" until a URL is set; JS over 10 KB: added-popup 14.9, exit-intent 10.8, shop-the-look 10.7, product-finder 10.1, size-guide 12.2, free-gift-progress 11.7; sticky-atc z-index 90 kept. customer-photos shows sample captions in admin previews only; option-guide default notes are pack-size copy (what won) even on the apparel demo.

- 2026-12-02: Home page back to default width (user). Trending shows 3 cards in one row (`.pv-grid--trio`, compact chips/stats; user request), goals are 3 × 2: the 5 goals plus a highlighted "Not sure? See them all" card → library. The editor's ELX guide classes are now `pv-eguide*` (the old `pv-guide*` names clashed with the home setup guide and pushed it over "Your results").

- 2026-12-02: A/B tests "How tests work" is a `.pv-abhow` card: four step tiles (who sees what, when you get an answer, 95% sure, the cost) with small visuals.

- 2026-12-02: Home ends with a **Support hub** (team card: Write to us → `/app/help#contact`, Meet Echologyx; "Got questions?" → `/app/help#faq`; "Want tests run on your own store?" → echologyx.com) and a dismissible **review card** (`app/components/HomeSupport.tsx`; × snoozes it 7 days, the review button 60 days, localStorage `elx:review-snooze`). `REVIEW_URL` assumes the listing handle `elx-proven-section`: check it once the app is published.

- 2026-12-02: ELX Chatbot promo at default width: `.pv-home` is a size container; under 1120px the 3 feature tiles become one white list (icon + title + text rows), more padding; under 760px the chat demo stacks below.

- 2026-12-02: **Real-theme QA (Dawn, Savor, Tinker; agent qa-theme)**: all 63 types render, no ps errors. Fixed from it: bundle-picker / subscribe-save wrote to the wrong cart form (Shop Pay installments form; `form.id` shadowed by `<input name="id">`) so the cart got 1 item / no selling plan; now `PS.productForm()` picks the form with the Add to cart button and uses `getAttribute("id")`. jump-nav rescans 4× before giving up. atc-cheer takes a full line in Horizon's flex form row. option-guide skips single-value/"Default Title" products and doesn't fall back to another option on the store. Category-cards/review-highlights phone bleed 16→12px (Dawn's 15px gutter). Hidden ELX blocks collapse their `.shopify-app-block` wrapper (ps-base). second-item-offer "small print" info warns to create the discount.
  - QA leftovers on the dev store (ask the user before removing): 21 templates `product.elx-qa-1..4`, `index.elx-qa-1/2`, `cart.elx-qa` on Dawn/Savor/Tinker drafts, and 63 `QA · <type>` widgets (codes in scratchpad `qa-theme/codes.json`).
  - Still open from it: default copy shows "€50" on USD stores (announcement-bar, benefit-checklist); out-of-the-box social proof numbers ("Rated 4.8/5 by 2,400+", "12,400 reviews on Trustpilot", "Loved by 10,000+") and product-specific defaults ("Main device, USB-C cable"); split-hero/video-spotlight look empty without media; feature-callouts default hotspots 2 and 4 float off the drawing; header-type sections must go in the header group on Horizon; recently-viewed, personal-welcome, pickup-highlight, article-summary not verified live. Storefront QA must run sequentially (parallel runs hit a Cloudflare 429).

- 2026-12-02: Library hero copy: "Stop guessing. Start with winners." (user wanted catchier).
- 2026-12-02: Home method row (Real experiments…) removed (user). Home is a `large` page like Library: the hero (`.pv-home--top`) uses the same full width (24px gutters), the rest (`.pv-home--body`) keeps the default width (max 966px, centered) (user). Hero copy now says "add it to your theme in minutes" (paste ID, not one click).

- 2026-12-02: **Section editor redone Chopi-style** (user: preview took the page, settings cramped, CSS studio slow/buggy):
  - One header (name, chips, ID chip with Copy, Save ⌘S, Add to theme); body = settings | draggable splitter (30–66%, remembered in localStorage `elx:editor-split`, double-click resets, arrow keys) | sticky preview pane that scrolls on its own. Under 900px: preview on top (62vh), settings below.
  - Settings: tools row (Content & design / Translations, undo/redo, Custom CSS), quick styles card, groups can be opened together ("Expand all"); in a wide column color/number/range/select/switch fields sit two per row (container query, `.pv-cell.is-half`).
  - **Preview no longer goes blank after a change**: `PreviewFrame` live mode loads each new render in a second hidden iframe and swaps it in (document.write kept the old window, so section scripts' run-once guards skipped mounting).
  - **ELX flies to the section** (`ElxGuide` `spot`, `spotBeside`): rocket pose while travelling, then points from the section's left (waves from its right; under it for full-width sections); the preview pane scrolls the section into view on each change.
  - **Theme look in the editor preview** (user, 2026-12-18: "previews don't match the store"): `app/services/theme-style.server.ts` reads the MAIN theme's `config/settings_data.json` + `sections/header-group.json` (read_themes; `current` object or preset name; Dawn and Horizon key names) → body/heading fonts (Shopify handle "jost_n4" → Google Fonts family + weight, loaded from fonts.googleapis.com in the preview iframe; fonts not on Google fall back to system), page colours (first colour scheme), buttons (colours, radius), card radius, page width (Dawn px; Horizon narrow/normal/wide ≈ 1200/1400/1600), body/heading scale, header colours and the announcement bar text + colours. `storeContext` fetches it in parallel with the products and caches it with them; `themeStyleCss` in renderer.server.js overrides the demo shell and sets `--font-body-family` / `--font-heading-family`; headings use plain `h1…h5` selectors like the theme so section styles still win. Also (user, same day, "go for it"): (1) **header menu** from the theme's header `menu` setting (default "main-menu") via Admin `menus(query: "handle:…")`: scope `read_online_store_navigation`, declared as an **optional scope** in shopify.app.toml (2026-12-18: the dev store never got the required-scope prompt, so it's granted in one click from the editor instead): while the menu can't be read, the preview bar shows "Show my real menu" → App Bridge `shopify.scopes.request`, then the preview refreshes. Without it the menu falls back to collections. Needs a `shopify app dev` restart (dev) / `shopify app deploy` (others) so the optional scope exists. (2) Drawn from theme settings (read_themes only): country/currency + language switchers (header `enable_country_selector` / `enable_language_selector`), collection filter + sort bar and products per row (`templates/collection.json` main grid: `enable_filtering`, `enable_sorting`, `columns_desktop/mobile`), product cards (`card_style`, `card_text_alignment`, grid `show_vendor`, `show_rating`, `quick_add` none/standard/bulk → "Add to cart"/"Choose options" button or a quantity box). Decorative only. (3) Freshness: the editor re-reads the theme on every open (`storeContext(…, { freshTheme: true })`, products stay cached 10 min); a "Refresh from my store" icon button in the preview bar re-reads everything (`/app/api/preview` `refresh: true`). All-pages pass (user, same day: "check for all pages so it matches the store"), theme mode only (the sample store is unchanged): header, content and footer share Dawn's page-width box (border-box, 50px sides from 750px, 15px below) so their edges line up; footer colours from `sections/footer-group.json` and neutral copy for real stores ("© year, shop · Powered by Shopify"; the €50 line only for the sample); cart at page width with "Continue shopping" and the total + checkout on the right; home hero edge to edge under the header; search page centred; buttons at body weight. Checked with 16 renders (8 pages × desktop/phone), no overflow. Still copies settings, not the theme's code (custom CSS, app widgets, unusual layouts). Checked with Dawn-like settings samples only, not the live theme yet.
  - Preview source (user, 2026-12-18): always the merchant's own store (`storeContext`: their name, products, photos, prices, collections; sample data only where the store has none). There is no "My store / Demo store" dropdown any more. The page picker's demo pages use the store too: home hero = a store photo + "Welcome to <shop>", search query = a word from a store product, blog/article/About us use neutral copy and store photos (the Northwind merino copy and photos only for the sample store, `context.isSample`).
  - Custom CSS: unsaved settings are saved first, then the studio opens (Chopi). Studio JS is modulepreloaded after the editor loads; the studio loader does one widget query (+ CSS in parallel), opening ~2.5 s on the dev tunnel instead of ~7 s. CSS is scoped in the browser (`app/css/scope.ts`, shared) and written into the preview live (no server re-render, no flicker, picked part stays marked). Desktop preview by default, fits the pane; code lines wrap.

- 2026-12-02: **Design tab + Chopi CSS studio** (user: "unlimited customization like Chopi, per-section, user friendly"):
  - Editor tabs are now Content | Design | Translations. My sections hero: "Your winning lineup".
  - **Design tab** (`app/widgets/design.ts`, `app/widgets/DesignPanel.tsx`): style the whole section (accent/text/muted/line colors, font, align, margins, padding, max width + position, radius, border, shadow, hide on phone/desktop, entrance animation) or any part (parts = the section's BEM `ps-x__y` classes found in the preview: text, button, media, card, layout). Per part: font, weight, size, color, case, align, letter spacing, line height, italic; background, radius, padding, gap, border, shadow, opacity; width/height/fit; hover colors + lift; hide. Blank = the section's own look, ↺ resets.
  - Stored in `settings.__design` (`{root, parts:{".ps-x__y": style}}`), kept by `cleanSettings`, so undo/redo and Save work as usual. `designCss()` compiles it (doubled part selectors, `!important` root vars) and it's scoped like custom CSS; storefront order is design CSS, then custom CSS (custom wins). Preview: design is NOT server-rendered in the editor; it's painted live into every preview iframe (`style#pv-live-design` in head), so changes are instant with no reload. "Pick a part in the preview" (crosshair, hover outline, click opens that part; list hover outlines it).
  - **Phone overrides** (user asked how desktop vs mobile is handled): a "Desktop & all | Phones" switch on the Design tab, synced with the preview's device. On Phones, size/spacing/alignment keys (`MOBILE_KEYS`: size, ls, lh, align, padY, padX, gap, radius, bw, w, h, mt, mb, maxw, place) are saved in the style's `m` object and compiled into `@media (max-width: 749px)` after the desktop rules; colors, fonts and hover stay shared. Unset phone sliders show the desktop value; ↺ goes back to it; parts show a 📱 count badge.
  - Same day, more user feedback:
    - Prisma: `app/db.server.ts` adds `pool_timeout=30&connect_timeout=30` to DATABASE_URL (Neon wakes slowly; a pool timeout showed as an Application Error). Needs a `shopify app dev` restart to apply.
    - **Preview | Select** switch in the editor's preview bar (replaces the "Pick a part" button, like the CSS studio): in Select mode a click anywhere in the section opens that part (or Whole section) in the Design tab; page links/buttons don't react.
    - The section's own **"Style" group** (accent, text, background, border, radius, space above/below) moved from Content to Design → Whole section → "Section style" (`styleDefs`, `SettingsForm hideStyle`); the duplicate design controls are hidden there (`hideRoot`).
    - **Repeatable items**: runs of groups "Noun 1…N" with the same fields (19 sections: photos, steps, reviews…) show as one list ("Photos 4 / 8"): only used items, "+ Add photo", drag & drop to reorder (no arrows), × removes and shifts the rest up. Same `name_1…name_8` keys underneath (`listGroups`, `ListGroup` in SettingsForm).
    - **Polaris black & white** for the admin UI: CTAs are Shopify's native primary (#303030), `--pv-violet*` tokens are neutral, links black, segmented controls white-on-grey. Brand orange stays only for the logo, home hero and charts. **All CTAs are Polaris `<s-button>`** (user: "use the Polaris library"): primary/secondary variants, Polaris icons, `href` for links (internal ones navigate via AppProvider's `shopify:navigate`), `target="_blank"` for external. React 18 gotcha: pass `disabled={x || undefined}` / `loading={x || undefined}`; form submits use `onClick` → `closest("form").requestSubmit()`. `AddToThemeLink` wraps the s-button in `span.pv-addtheme` for hover/focus. The old `.pv-btn`/`.pv-pill--*` CSS is unused now. **No custom button styling or sizing** (user: "just use Polaris button, don't do custom CSS"): s-button has no size option, so buttons stay Polaris' default size; a zoom-wrapper attempt was removed.pv-btn*`, `.pv-pill--*`, `.pv-bot__btn*`, `.pv-hub__btn`, `.pv-review__btn`, `.pv-plan__btn*`, studio Save/Done.
    - ELX's bubble is clamped inside the preview pane.
    - `ps-core.js`: swipe rows (`overflow-x` strips in `.ps`) can be dragged with a mouse (preview and desktop); a drag doesn't trigger the tile's click. Theme check 0 offenses.
  - **CSS studio = Chopi's**: phone list (iPhone SE, 13/14 default, 15/16, 15/16 Pro Max, Pixel 8, Galaxy S24, Small Android, then iPad/Laptop/Desktop) with "(w × h)" labels; real phone height that scrolls inside, scaled beside the tools; opens at the section on a real page. Layers tree (↑↓ steps), "Applies to: All alike N / Just this" (`:nth-child` selector from `selectors.ts` `oneOf`), selector copy box.

- 2026-12-02: **Repo cleanup**: `proven-section/scripts/qa/out/` (2,057 QA screenshots/HTML, ~305 MB) is git-ignored and untracked (still on disk, regenerated by the QA scripts). Root `.gitignore` added (.DS_Store, node_modules, logs, Office lock files). Deleted unused images: `public/samples/beauty/`, `public/samples/home/` (old 3-store demo), avatars 1/4/6, `brand/logo-preview.png`. Tickets and the Excel files stay (user). Tracked size 336 MB → 28 MB. Second pass: dead button CSS removed (`.pv-btn*`, `.pv-pill--primary/secondary`, `.pv-bot__btn*`, `.pv-hub__btn`, `.pv-review__btn`, `.pv-plan__btn*`, `.pv-csspage__btn*`, `.pv-dz__pick/intro`, `--p-btn-*` tokens; ~12 KB), unused `Link` imports, stale Chopi lines in `proven-section/.gitignore`, empty `storefront-src/`, unreferenced listing PNGs (guarantee-seal, review-highlights-beauty), and QA scripts that wrote to real data or were one-offs (`reset-css`, `theme-widget-id`, `theme-frames`, `theme-apps`).

- 2026-12-02: **Full code-quality pass** (no behavior change; tsc + `--noUnusedLocals` + eslint all 0, build, theme check 0, render-blocks 126/126 clean, 10 admin pages load clean):
  - Dead code out: unused exports (`listWidgets`, `STATUS_SHORT`, `TONE`, `SCHEMA_RE`…), ~30 single-file exports made private, `app/css/scope.server.ts` (import `../css/scope`), `ps-bestseller-badge.js` (empty; type added to the block's no-JS list), 55 unused `pv-*` CSS classes (~16 KB) plus the old button CSS.
  - Redundancy: one `setAppMetafield` in widgets.server; ResultsCard uses analytics-ui `money`/`num`; subscribe-save, option-guide, scenario-switcher and size-guide use `PS.productForm()` (the last three wrote the variant into the first cart form, e.g. Shop Pay's: same bug fixed earlier in bundle-picker).
  - `forgetShop` now runs on uninstall and `shop/redact` (the ingest shop cache dropped stale shops only after 60 s).
  - QA safety: css-flow/editor-flow only touch widgets named "QA…"; deeplink `SAVE=1`, theme-add and theme-all refuse the live theme.
  - render-blocks/a11y need `CHROMIUM=~/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac-arm64/chrome-headless-shell` (the bundled Playwright browser isn't installed).
  - Left on purpose: Liquid-type scripts keep their own money/escape helpers (they can load before ps-core.js); two `defaultSettings` (registry vs renderer differ for product_list); per-page pagination variants.
  - **Stale QA scripts:** deeplink.mjs and theme-all.sh still deep-link the old per-type block handles (now `proven-section`); editor-flow, css-flow, copy-id and paste-helper use pre-`s-button` selectors. Rewrite before using them.

- 2026-12-03: **Library cards = Chopi's template gallery** (user: "make it like the Chopi menu templates; the cards were too short and the text unreadable"). Same structure as `chopify-mobile-menu/app/routes/app.templates.tsx` (`.chm-look`):
  - Grid: **4 per row** (user: "so the content is visible"), 3 under 1000px, 2 under 760px, 1 under 500px; 18px gap. Card: 1px #ebebeb border, 16px radius, lifts 3px with a soft shadow on hover.
  - Stage (light grey, glass ribbons "🔥 Trending" / "In use", glass heart). **Desktop/Mobile switch** in the library filter bar (localStorage `elx:library-view`, no reload):
    - Desktop (2026-12-03, user: "the way you give mobile, give desktop a desktop layout"): the **whole demo page** in a browser window (`pv-carddesk*`: traffic-light dots + "northwind.store" bar), laid out at 1024px, scaled to the stage width (−30), 16:11 screen, scrolled to the highlighted section; **3 per row** in this view (`.pv-grid--desk`, 2 under 1000px, 1 under 620px). Same lazy `/app/api/thumb` HTML as the phone (`PageThumb kind`); the HTML is kept in a session cache in `ui.tsx` (`THUMB_HTML`/`loadThumb`, one request per section, plain `fetch`), because a keyed fetcher lost its data when the view switch remounted the cards (they stayed on the skeleton). The IntersectionObserver also loads cards within 600px below the fold (rootMargin is ignored in the admin's cross-origin iframe). Page previews are top-aligned (`ThumbFrame` `PAGE_CSS` in focus mode; the section-only frames stay centered), so short pages have no blank band above the header. Home Trending cards still show the section alone (`device="section"`, the default).
    - Mobile: a phone that grows with the card (screen width = stage width − 54, 160–270px, height × 2.17; page laid out at 390px) on a stage tinted with the section's default accent color (Chopi style, `--pv-stage-tint`), with air around it (58px top, 44px bottom) with the **whole demo page** (`phoneStage`) and the section outlined in orange, scrolled to the middle. Loaded lazily per card from `app/routes/app.api.thumb.tsx`. Classes `pv-cardphone*` (`.pv-phone` belongs to the editor's device preview).
  - Info: name (link to the section page), plain "what it is" line (`app/sections/what.ts`, 2-line clamp; add one per new section), green proof line ("+3.8% typical lift · 17 tests won · 12 brands", the lift counts up), grey chips (goal, page, tier, Early evidence), then Polaris **"Use section"** (primary, fill: POSTs to `/app/library/:id`, which creates the widget and opens the editor) and **"Preview"** (maximize icon) → `app/components/FullPreview.tsx` (native dialog, Desktop/Tablet/Phone, live).
  - Proof = a modern KPI tile (user rejected light-green and solid-green boxes as "bad, not modern"): white box with a hairline border and faint green corner glow, eyebrow "🏆 PROVEN IN A/B TESTS", 28px green-gradient counting lift + "typical revenue lift", a small rising area graph in its own column right of the lift, never behind text (`ProofGraph`: SVG gradient fill, green line, glowing end dot), and a split row "N tests won | N brands" (`pv-card__proofEyebrow/liftMain/proofGraph/proofStats`); border turns green on card hover. The tagline always reserves 2 lines so proof, chips and buttons line up across a row. Stage badges are `TrendingChip` / `pv-chip--live` with their first-commit look, scoped to `.pv-card__ribbons` (orange gradient + glow, solid green #43a047, white text; user: "akdom shurute jemon chilo"). Phone highlight is a thin 1.5px orange outline + soft halo, no label.
  - Look stays neutral (no gradients or per-goal colors: the user found that "artificial").

- 2026-12-06: **Popular sections** (user: competitor-style sections in a separate nav, "eye-catching" research copy, section-specific settings; we build originals and copy no competitor design or code).
  - Nav: Section library → **Popular sections** (`/app/popular`, `/app/popular/:id`). Same card grid, Desktop/Mobile view and filter bar as the library, plus an Evidence filter and a 3-card legend (`.pv-plegend`). `/app/library/<popular id>` redirects there.
  - 16 JS types (`app/sections/popular.ts`, `collection: "popular"`, codes in `CODE_PREFIX`): faq FAQ, hero-slideshow SLS, before-after BAF, addon-extras XTR, stats-counter NUM, text-marquee MRQ, how-it-works HOW, ingredients ING, video-reels RLS, blog-posts BLG, spec-table SPC, chat-button CHT, bento-gallery BNT, empty-cart EMC, product-spotlight SPT, story-circles CIR. `SECTIONS = [...PROVEN, ...POPULAR]`; `libraryEntries()` and the Winning tests filter skip popular ones.
  - Evidence: `app/data/research.json` + `app/sections/research.ts`. Levels: research ("Backed by research": faq, addon-extras, how-it-works, ingredients, spec-table, chat-button), insight ("Research insight": stats-counter, video-reels, bento-gallery, empty-cart), popular ("Popular pick": the rest). Public sources are linked, **never counted in our 846-test totals**. Each has a hook, popularity stat, findings, tips, caution, and an optional link to a related proven section ("Want it proven?").
  - Card evidence box (`.pv-rproof--{level}`): one fixed shape for every level (eyebrow, stat + source, 2-line text, footer row) so rows line up; popular picks say "Not A/B tested by us yet". Level colors: research blue, insight violet, popular orange.
  - Editor shows a level chip (link to the popular page) for sections with no A/B wins.
  - 21 new demo photos in `public/samples/demo/` (slide-1..3 [+ -phone], before/after-1/2, reel-1..4, material-1..4, blog-1..3), wired in `SAMPLE_MEDIA`. Demo-store `/cart/add` mock now returns the items just added.
  - Admin QA in the real admin (2026-12-06): /app/popular (desktop + 390px), all 16 /app/popular/:id pages and the old pages (home, library, section page, My sections, Analytics, A/B tests, Help, Pricing, Winning tests) load with no console errors and no overflow. Card lead line: a real finding stat, else the install count, else the hook as a quote; the footer never repeats the lead.
  - The generated slide photos were stretched ~1.2× wide (forced to 1920×900 / 1080×1350). Re-saved at 1600×900 and 900×1350; originals backed up in the session scratchpad only. Slides 1–2 default to focus "top". Reels, before/after and blog photos were fine.
  - Static previews (`interactive: false`, e.g. My sections thumbnails) get `STORE_FETCH_STUB`: store URLs (/products, /cart, /recommendations, /collections, /search) answer a local 404, so there are no network 404s in the console.
  - **Storefront QA (2026-12-06, Dawn draft + Savor/Tinker for product/cart types):** all 16 render and work at 1440/390, no console errors, no overflow (addon-extras adds product + extras on Dawn/Savor/Tinker; empty-cart quick add; chat panel → wa.me; sliders, keys, reels modal). Fixed: `PS.addToCart` now asks for `cart-items-component` sections + Dawn's `cart-icon-bubble` and fires `shopify:cart:lines-update` (action "update"), so Horizon-family cart bubble/drawer and Dawn's count update; empty-cart picks centred when < 4; blog-posts keeps the grid when a post has no photo; SettingsForm: list group renamed "<Noun> list" when a plain group has the same title (duplicate React key), no extra empty item after filling an added one. Open: empty-cart repeats the theme's own empty-cart text (tip needed); before-after label wraps on phone; reels MP4 untested live, arrow keys stop after in-reel add. Created (ask before removing): QA widgets "QA · <type>" FAQ-26V6, SLS-6432, BAF-P9DU, XTR-WVYM, NUM-NSNE, MRQ-97Z9, HOW-RMZG, ING-VP3M, RLS-EPLB, BLG-9JSM, SPC-72WY, CHT-SK7G, BNT-R27W, EMC-KBNY, SPT-MWY7, CIR-ZJF8; draft templates Dawn `index/product/cart.elx-pop`, Savor + Tinker `product/cart.elx-pop`.
  - **Admin speed (2026-12-06):** dev slowness is mostly the setup: Neon is in us-east-2 and each query costs ~282 ms from the dev machine (plus the Cloudflare tunnel), so a page with a few sequential queries takes 1.5–3 s; in production next to the DB it is ~1–5 ms per query. Code fixes: library/popular loaders no longer send inline previews nobody used (4.3 MB → 122 KB, 1.2 MB → 28 KB); `shopWithWidgets` runs its 3 queries in parallel; the `app` layout loader has `shouldRevalidate = false` (runs on first load only); Help runs the DB and Shopify calls in parallel. Preview photos go through `app/routes/preview-img.$.tsx` (`/preview-img/t|f/<file>`, 1-day browser cache; static /samples is no-cache); library/home/popular thumbnails use 640 px copies in `public/samples/_t/` (run `python3 scripts/samples/make-thumbs.py` after adding photos; 13 MB → 2.4 MB). render-blocks (`file://`) keeps reading /samples directly.
  - Open: addon-extras needs a live Dawn/Horizon check; chat-button hours have no DST handling; blog-posts' Atom feed is untested on a real store; reels and hero-slideshow take MP4 only; spotlight swatches know CSS colour names only; hero-slideshow JS is at the 10 KB ceiling. Admin pages not yet checked in the real admin (the QA browser on 9333 was down).

- 2026-12-08: **A/B test results tab has its own "Day by day" chart** (user: the performance graph was missing there). `TestTrendChart` in `analytics-ui.tsx`: running "bought %" of the shown (orange, area) and hidden (slate, dashed) groups since each test started (days before the range are carried in, so the last point equals the table), stacked daily orders (shown dark, hidden light), green "Test started" markers, hover tooltip, sr table; "All tests" / per-test picker (`.pv-an-tpick`). Data: `TestResult.daily` (`TestDay` per range day; the test query now groups by day too); example data spreads each sample test over its days (`sampleTestDays`), and sample `startedAt` = first of those days.
- 2026-12-09: Home "Winning right now" cards were 923px tall (section-only stage fixed at 480px + padding, sections are 100–200px). `STAGE_HEIGHT` 480→250 and section-only stage padding `54px 18px 26px` (`.pv-card__stage:not(.is-page)`): cards ~670px. Library/popular cards (page views) unchanged.
- 2026-12-09: **"Example data" is ON by default** (user) on Analytics, A/B tests and the section analytics page (`/app/analytics/:id`); `?example=0` shows the real numbers, and the switch/banner links set it. The analytics section table passes `?example=0` on to the detail page when it's off. Temporary, like the switch itself.
- 2026-12-08: **Network access** declared in `shopify.app.toml` (`[network_access]`, required from 2026-12-08 for theme-extension apps): `allowed_navigation_hosts = ["wa.me"]` (chat-button), `allowed_sources = ["https://www.youtube-nocookie.com", "https://player.vimeo.com"]` (video iframes in how-it-works, video-spotlight). Every storefront fetch is same-origin; theme assets are served by Shopify. The web pixel posts to the app URL but runs in the strict sandbox (no `write_open_pixels`), so it isn't listed; add the production app origin if Shopify asks for it once hosted. Goes live for all stores on the next `shopify app deploy` (user runs it); `shopify app dev` applies it to the dev store. Any new external host (CDN, API, link target) must be added here.

- 2026-12-12: **Polaris restructure** (see decision 6). Home body, the shared section card (`SectionCard`: Polaris badges, subdued proof box, no orange), Library + section page + Winning tests, Popular + its page, My sections (index table + s-menu row actions), Pricing (plan tiles), Help (Polaris form), Pager (prev/next icon buttons), Analytics + section analytics + A/B tests (metrics cards, s-table, s-switch/s-select toolbar, charts recolored blue #2c8ae8 / grey), Editor + SettingsForm + DesignPanel + CSS studio chrome (Polaris fields, press-button tabs). Hero banners untouched. `app.css` pruned of dead rules (157 KB → 39 KB; backup only in the session scratchpad).
  - React 18 gotcha: `onChange`/`onInput` props on Polaris `s-*` fields don't fire; fields use native listeners via refs (`usePolaris` + `PolarisField/PolarisSelect/PolarisSwitch/Press/Segmented` in `app/widgets/SettingsForm.tsx`; similar small `useFieldValue`/`useFieldEvent` hooks were copied into library, tests, help, analytics-ui and popular-ui: worth merging into one shared file). Press buttons need `pressed` set as a property after `customElements.whenDefined`.
  - Other Polaris gotchas: `s-grid` `@container` strings break on `repeat()`/`minmax(0, 1fr)` (commas) and fall back to 1 column; wrap responsive grids in `s-query-container`; `s-page` aside slot only renders without `inlineSize="large"`; `s-badge` has no `title` (wrap in `span.pv-badgewrap`); `s-icon` uses `color`, not `tone`; `s-text tone="success"` barely colors text (use a badge); `s-section slot="secondary-actions"` only shows `s-button`; `s-tooltip` inside `s-table-header` leaks into list-mode rows.
  - Exception (user, same day): the home **Support hub** ("We're here to help", with ELX) and the **review card** stay in their pre-Polaris design (`HomeSupport.tsx` from the last commit; its `.pv-hub*`, `.pv-review*`, `.pv-head*` CSS re-added at the end of app.css).
  - Research cards now lead with a finding + source (never the install count); install counts read "Popularity: N installs…". The popular detail page shows popularity in its own "Popularity" card.
  - Live-checked after the restructure (2026-12-12): library/tests/popular filters, editor field → preview, undo, Design tab, CSS studio, /analytics at 390, full-preview dialog. Fixes from it: shared `app/components/useFieldValue.ts` (callback ref; `ALL` sentinel because Polaris turns `<s-option value="">` into the option text), used by library, tests and the analytics test picker; library/popular `shouldRevalidate` skips the loader on filter-only URL changes (filters were 2–7 s on the dev tunnel); `PreviewFrame` gives every live render its own document (undo back to an earlier HTML never swapped in: an old bug); CSS studio font (was Times).

- 2026-12-12: **My sections cleaned up (user):** 95 widgets deleted: all 79 "QA · <type>" widgets (incl. the FAQ-26V6… popular QA set and the 63 real-theme QA set) and 16 duplicates made 2026-12-06..09 (Benefit Checklist 4–13, Test Checklist, FAQ Section 2, Savings Highlight 3, Stats Counter 2, Add-on Extras XTR-73WT, Secure Checkout Badges 4). 94 removed in the DB, the last through My sections → Delete so the app republished the metafield. 23 widgets left (the 2026-11-29 set). The `elx-qa` / `elx-pop` QA templates on the Dawn/Savor/Tinker drafts still exist, now with blank blocks (ask before removing). QA scripts that used those widget IDs (e.g. `QA · faq` cmxbwfsa80006fcxq8jtgv88z) need new QA widgets.

- 2026-12-12: **Cart drawer feature started** (user). Decisions:
  - It is an app embed in the same `proven-sections` extension.
  - It replaces the theme cart: the cart icon click and any add to cart open OUR drawer; the theme drawer never shows.
  - The editor follows Chopify Mobile Menu: templates + canvas + design popups + CSS studio + translations + drag & drop, all built at once, everything customizable.
  - Pricing is decided later.
  - Templates are original: UX/market research first, then designed with the Claude Design tool. The user's reference drawers (6 German DTC stores) show patterns only; copy nothing.
  - Architecture:
    - `packages/cart-core` (types contract `types.ts`, blocks, compile, translations, canvas, templates) and `packages/cart-renderer` (one renderer for the admin preview and the storefront, shadow DOM, esbuild → `assets/elx-cart*.js`);
    - Prisma `CartDrawer`;
    - routes `app.cart._index`, `app.cart.$id`, `app_.cart-canvas.$id.$blockId`, `app_.cart-css.$id`;
    - metafields `proven.cart` + `proven.cart_t_<locale>`.
  - Build brief: session scratchpad `cart/BRIEF.md`.
  - **Built (2026-12-12):**
    - Storefront:
      - Embed `blocks/cart-drawer.liquid` (~3.1 KB; extension Liquid ~77.6 KB).
      - `elx-cart.js` loader, 2.6 KB gz; `elx-cart-app.js`, 35 KB gz.
      - Takeover of cart icon + add to cart; theme drawer hidden.
    - Admin:
      - `/app/cart` home: embed status, My drawers, gallery with **6 "Proven layouts"** (each rebuilds one winning A/B variant, e.g. price-in-button +27.2%) + **10 style templates** + blank/canvas.
      - Editor: Blocks with dnd-kit across zones, Customize/Design popups with proof notes, Design, Translations, Settings; undo/redo, Save Bar, publish/versions.
      - Drawer-only preview (user), ELX guide beside the preview (user), canvas editor, CSS studio.
      - Tiered rewards with gift products per tier, per-market thresholds, stack/multiple/auto-add.
  - **Presentation pass (2026-12-12, user: "ugly, cluttered, focus on modern presentation"):**
    - Gallery: 3 cards per row with tinted stages and a phone frame; filter Proven | Style | All; name, one badge, one line.
    - Template preview is a **max modal** (user), route `app_.cart-template.$id.tsx`: Desktop (browser frame) | Mobile, Filled | Goal reached | Empty, proven results, what's inside, look & feel, ← → between templates. Shared pieces in `app/components/cart-gallery.tsx`, CSS in `p-cart-gallery.css`.
    - "+ Add block" is a large modal (`app/cart/BlockPicker.tsx`) with equal-height cards, each showing a live preview of that block in the drawer's own tokens (`mountPreview` `fragment: true`).
  - **Sources:**
    - Research: `cart/RESEARCH.md`. Cart winning tests: discount field +4.1%, honest reservation note +3.6%, free gift +3.3%, shipping bar +3.0%; an upsell carousel lost −2.6%, and hover-open lost −29.4%.
    - Winning-test Figma insights: `cart/FIGMA_INSIGHTS.md` (client PNGs internal only).
    - Design artifact: claude.ai/artifact/FpFig2H2qMbTdu3cvuVYTc.
  - **QA:**
    - Storefront QA passed on Dawn/Savor/Tinker/Dwell drafts at 1440/390, with injected JS; one flaky first-page upsell step on Dawn.
    - **Live embed QA (2026-12-12): all checks pass** on Dawn/Savor/Tinker/Dwell at 1440/390. The embed is ON on those 4 drafts only. Theme editor: no takeover, plus a notice with "Preview drawer".
      - Fixed: upsell falls back from complementary to related recommendations.
      - Express buttons can't be tested: the dev store has no wallets.
    - QA discount code `ELXTEST10` (10% off) exists on the dev store.
    - "QA live" drawer `cde60068e3358d0fa53d9e70` is published to `proven.cart`.
  - **Open:**
    - Files picker needs the `write_files` scope (not added; user to decide).
    - Rewards `autoAdd` defaults to off.
    - Express buttons untested live.
    - Dawn "cart type: page" not handled.
    - Milestone labels overlap when goals are close.

- 2026-12-16: **Designs for this section, in the editor** (user: not on My sections, and not recolors: real layouts of the same section). 6 Liquid types got a `look` setting ("Design style", classic default + 3 layouts each), implemented as a root modifier class (`ps-<root>--{{ s.look }}`, ~45 B Liquid each; Liquid total ~79.3 KB) and CSS appended to each section's asset ("Design styles (look)"): free-shipping-bar ring/road/pill (`--ps-p` progress var set in Liquid + JS), trust-badges tiles/split/strip, delivery-promise ticket/timeline/chip, announcement-bar ticker/float/badge (ticker duplicates messages in JS, pauses on hover, reduced motion = still row), benefit-checklist tiles/numbered/panel, guarantee-seal certificate/panel/strip. Looks define their own structure and may ignore the old `layout` setting (nothing breaks). `app/widgets/templates.ts`: 18 designs (one per new look) + `originalTemplate` ("Original" = defaults for the keys designs change, no `__design`); `applyTemplate` replaces `__design` (removes it for Original). `app/widgets/DesignPicker.tsx`: "Design" card at the top of the Content tab with small tiles (current one marked) and "Browse designs" → `s-modal` large-100 with big previews; applying shows a toast, Undo works. Previews from `/app/api/template-thumbs?type=` (Original included). No lift on design cards. Other section types show no Design card yet.

- 2026-12-16: **Design styles for every section except Bundle picker** (user: all sections, no review between batches). 78 sections × 3 designs = **234 designs** in `app/widgets/templates.ts` (+ "Original" each). Each section has a `look` select ("Design style", default `classic`) after its first header in its defs JSON; CSS is appended to its asset under `/* Design styles (look) */`, scoped to the type's own classes, classic untouched.
  - Liquid types (24): root modifier class `ps-<root>--{{ s.look | default: 'classic' }}` in the snippet (~42 B each). JS types (54): no Liquid; the shared mount `ps-js.liquid` adds `ps-look--<value>`. Portaled layers get the look class via a one-line JS change in added-popup, exit-intent, atc-cheer, chat-button, size-guide, discount-applied (also: cookie read moved inside try, a sandboxed page crashed the banner), jump-nav, personal-welcome; how-it-works JS skips its row-width check for `zigzag`.
  - Checks: all 234 designs validated against their defs (keys, options, ranges); all 312 renders (Original + 3 × 78) at 390px: no page errors, no empty sections, no overflow; theme check 0 offenses; Liquid 79.3 KB.
  - Design entries never set discount codes, counts, ratings, press outlets or policy claims. The Original designs still show the defaults' made-up numbers (review-highlights "2,400+", bestseller "1,240 bought", store-rating "12,400", popularity "10,000+", fit-confidence "92%"): open issue.
  - 2026-12-17 layout fix pass (user: "the layouts inside the designs are breaking"): the looks had only been checked in a bare 390/900 frame, but the editor shows them inside the demo page (product buy-box column ~400–560px even on desktop). All 312 renders re-checked in the editor's stage at 1280/820/390; 34 types had broken looks (squeezed columns, letter-by-letter wrapping, huge cards, orphan grid items, overflowing popups) and were fixed with CSS only, mostly container queries (e.g. added-popup showcase, addon-extras rail, shop-the-look lookbook, product-tabs bento, subscribe-save columns, scenario-switcher overlay, comparison-table pillar, care-guide tag, how-it-works arrows, option-guide cards, video-spotlight cinema). Re-check clean; remaining hits are in the Originals too. Check script pattern: render with `stageFor(type)` + `interactive: true`, crop to `.ps-highlight`.
  - 2026-12-18 Design card tiles (user): 3 per row (2 when the settings column is under ~444px), 160px stage, preview height 148; the tile stage grid is `minmax(0,1fr)` so the 390px preview scales down instead of being cut off on the right.
  - Not verified live (only in the app preview): portaled/fixed layers on real themes (popups, sticky bars, chat, size drawer, toasts), cart-page states, no-photo states (the preview always fills sample photos). Many looks ignore the old `layout` setting by design. Some use `:has()` (older browsers fall back). Agent brief: session scratchpad `LOOK_BRIEF.md`.

- 2026-12-18: **Tags + "Show on" rules + page locks** (user). Stored in the settings JSON under `__place` = `{tags, pages, collections, products, productTags}` (`app/widgets/placement.ts`, kept by `cleanSettings`), so undo/redo, Save, Duplicate carry it; no DB migration.
  - Tags are admin-only. Rules go to the storefront as the widget's `r` (`storefrontRule`: `p` "|product|cart|" page types, blog also matches article; `i` + `c`/`h`/`g` collection handles, product handles, lowercase product tags). The block (`blocks/proven-section.liquid`) sets `ps_hide`: page type must match `p`; with item rules the current product must be in a collection / be a product / have a tag (OR), a collection page matches its own handle, pages without product or collection hide. In the theme editor a hidden section shows `ps-missing` with a note. Gate tested with liquidjs (16 cases). Liquid 80.5 KB; theme check 0.
  - **Page locks** (`REQUIRED_PAGES`, checked in each section's code: they need the product's price/variants/ATC form or the cart page): savings-price, stock-urgency, bundle-picker, sticky-atc, price-per-unit, option-guide, scenario-switcher, subscribe-save, sold-out-alternatives, addon-extras → product; pickup-highlight, second-item-offer → product + cart; empty-cart → cart. `effectivePlacement` applies the lock on publish and in the editor summary; other page types are disabled with the reason. Existing widgets of these types get the lock at the next publish. **Suggested pages**: the other "Product page"/"Cart" catalog sections work elsewhere too; NEW widgets start with their page picked (`freshDefaults`), existing ones untouched; a warning shows when the merchant drops that page.
  - Editor: **Placement** tab (`app/widgets/PlacementPanel.tsx`; `?tab=place`): tags, page type toggles, collection/product pickers, product tags, "Shows on" summary.
  - My sections: tags only (user removed the "Shows on" filter/grouping/row text): "Filter by tag" card (Tag incl. "No tags", Group by tag; `?tag=&group=tag`), tags under each name, row menu "Edit tags" (modal, saves without publishing).
  - **"Add it to your theme"** (user, same day: "add it on every page with a click"): a Placement-tab card with one **Add** button per page template the section shows on (all of them when no page types are picked; locked sections only their own): product, collection, cart, home (index), search, blog, article, page. Each is an `AddToThemeLink` (writes the pending code, so the empty block shows the paste chip) to `addToThemeUrlFor(template, target)`; on its own template a section keeps its usual target (e.g. buy box), elsewhere `newAppsSection`. Header-group sections get one "Header (every page)" link. Deep links use each page's default template only. Shopify deep links add to one template per click, and writing the theme ourselves would need `write_themes` (the paste helper was chosen over that).
  - Unsaved vs saved (user saw "Every page" in the editor but the theme editor said hidden: ACC-598D's SAVED rule was Home page only, the editor change wasn't saved): the Placement tab shows a "Not saved yet. Your store still uses …" banner when the edited rules differ from the saved ones, and the theme-editor note (`ps-missing`, gets `rule`) now lists the saved pages ("set to show only on the home page") and says to save in the app and reload.
  - **Page picker in the editor preview** (user: "see the demo on different pages"; rebuilt after an earlier removal): a select in the preview bar, right side, the section's own page first, then the other page types it may show on (all when none picked, only its own pages when locked; hidden for header sections and "Section only"). `previewDocument(…, { page })` (via `/app/api/preview` `page`) sets the stage (each page has its own demo page, `PAGE_BUILDERS` in renderer.server.js: collection = title + section + product grid; home = hero banner + section + best sellers; search = query box + section + results; blog = "Journal" + section + 3 post cards; article = article text with the section in it; content page = "About us" text with the section. "Blogs and articles" shows as two picker entries, Blog page and Article page) and the page context like the storefront (`request.page_type`, no product off product pages, `collection` on collection pages).
  - Not yet checked in the real admin or on a live theme.

## Open issues / next steps

1. ~~Neon DB was unreachable~~ The DB is reachable again (checked 2026-12-02: migrations up to date, 23 widgets). `shopify app dev` still needs a restart by the user: the dev preview is currently held by another team member's session, and starting it takes the preview over from them.
2. Not yet visually QA'd: the `/app/tests` explorer, because of the DB outage.
3. **Proof quality:** mostly fixed (2026-12-02).
   - `build.py` now also reads `Winning_Tests_Tickets_Missing/` as a third argument (ABlyft winners: no lift, but ticket dates and hypotheses). Totals: 839 winning tests, 39 brands, 32 industries.
   - Removal tests are excluded from add-type sections. The trust-badges generic "badge" match is gone, so it dropped from 48 to 21 wins.
   - The scrubber now covers the new clients, product lines and real names. Jargon in hypotheses is rewritten.
   - 2026-12-02 (later): `Winning_Tests_New.xlsx` was added with the lift policy above. **Totals: 846 winning tests, 39 brands, 31 industries, 588 with a lift, median +3.0%.**
     - All 63 sections have rules (`SECTION_RULES`), plus a concept regex and plain copy.
     - 111 new `plain_copy.json` entries, including the German titles.
     - Findings are in `DATA_ISSUES.md` section H.
   - "Early evidence" sections: personal-welcome, care-guide, compatibility-check, pickup-highlight, sale-tiles, recently-viewed, jump-nav, article-summary.
   - Store listing copy and feature image updated (2026-12-02): 846 tests, +3.0%, 63 sections, 39 brands; setup wording is "one block, one pasted ID" (no more "one click").
   - Decisions left to Claude by the user (2026-12-02): repeated ABlyft runs use the median run's lift (no change in totals); click-goal wins with negative revenue still count as wins and their negative lift stays in the median (honest); best-variation lifts are accepted (the proof panel already says results vary).
   - Industry labels for the new clients were checked online on 2026-12-02. Sources are in the agent's report, and the labels are in `industries.json`. SVD and Sivasdescalzo are the same brand, both labelled "Sneakers & streetwear". Totals: 839 tests, 39 brands, 31 industries.
   - The user's decisions:
     - ABlyft ticket dates are fine.
     - TWE-22 ("change product title") is excluded from Quality highlights.
4. **Coverage:** analysis done (`SECTION_CANDIDATES.md`) and 5 new sections built. Next candidates:
   - popularity/authority badge
   - promo code box
   - exit-intent popup (app embed)
   - add-to-cart cheer (app embed)
   - a "Quick wins" checklist page for the non-block winners
4b. **Analytics** (2026-12-02):
   - **Backend is built:**
     - web pixel extension `extensions/proven-pixel`;
     - `/api/events`;
     - daily counters in `WidgetDailyStat`, `ShopDailyStat` and `AttributedOrder`;
     - holdout test fields on Widget;
     - `app/services/analytics.server.ts`;
     - spec in `proven-section/docs/ANALYTICS.md`.
   - **The user must restart `shopify app dev` and approve the new scopes** (`write_pixels`, `read_customer_events`). Until then the pixel status is "error".
   - **Copy rule:** revenue is "from orders where the shopper saw an ELX section". Causal claims come only from the opt-in holdout test.
   - **Storefront events are live** (ps-core.js publishes view / interact / add_to_cart / holdout_view centrally for every type).
   - **Two admin pages (2026-12-02, user's request: "A/B test alada, analytics without a test"):**
     - **Analytics** `/app/analytics`: always-on per-section performance, no test needed. Store KPIs, "saw a section vs didn't" (conversion, avg order, revenue per visitor), insights, sortable section table with health tags, per-section detail `/app/analytics/:widgetId` (funnel, daily chart, before vs after). Glossary tooltips on every metric.
     - **A/B tests** `/app/ab-tests`: the holdout test UI moved here (split 50/70/90%, verdict in words). Nav: My sections → Analytics → A/B tests. Winning tests (`/app/tests`) is off the menu (user request, 2026-12-02); it's reached from the section page ("See all tests" → `?section=`). Only the section page links to it.
     - Shared UI in `app/components/analytics-ui.tsx`.
   - **New data:** the pixel now sends store `visit` / `seen_visit` (once per visitor per day) and dedupes `interact` per visitor/code/day. Migration `20261202115830_analytics_visitors` adds `ShopDailyStat.visitors` / `seenVisitors` (applied). The "saw vs didn't" and before/after views fill in only after the new pixel has run for a while (before/after needs 7 days each side).
   - The user must restart `shopify app dev` so the new pixel build is deployed.
   - **2026-12-06 (user: "A/B data and no-test performance, separately, modern; plus an example data button for now"):** Analytics has two tabs (`?view=` performance | tests; `ViewTabs`, `.pv-an-tab*`). "A/B test results" (`TestsDashboard` in `app.analytics.tsx`, user: "same presentation as Section performance") reuses the performance view's pieces one for one: the peach hero with ELX and its own bot lines (`testBotLines`), 4 `Kpi` tiles (extra revenue from winners ≈ extra orders × period AOV, extra orders, average lift, tests running; `Kpi.previous` is optional so no ▲▼), the `Insights` row (`testInsights`: one card per test, then "Ready to test"), a "Shown vs hidden" block of `PairBar`s (labels via `who`/`suffix`, grey `flat` pill for no difference; too-early tests are left out), a `.pv-ap` table (shown/hidden visitors and group %, bought %, lift, % sure, days running; rows → `/app/ab-tests?focus=`; untested ones in the collapsed list) and the dark CTA "Manage your tests". The "Example data" switch is now always visible on Analytics and A/B tests (`?example=1`; to be removed later, user). Example data now has 4 tests: winning, too early, no difference, not helping (70/30 split).
4c. **User decisions (2026-12-02):**
   - Keep the stricter, accurate proof counts: only relevant tests count.
   - Build all 38 sections in `NEW_SECTIONS.md`, because more sections is better for the app.
   - Sections with weak evidence (fewer than 3 winning tests, or a single brand) show a small "Early evidence · N tests" label in the library and on the section page, so they are honest without being removed. Built (`isEarlyEvidence` in `app/sections/proof.ts`, `EarlyEvidenceChip` in `app/sections/ui.tsx`).
5. QA left test blocks and widgets on the **live Horizon theme** and the 4 draft themes. Ask the user before removing them.
6. Translations are untested because the dev store has no second language.
7. Billing is not wired yet.

## Working rules

- The user writes in **Banglish** (Bengali in Latin script mixed with English). Reply the same way.
- The user likes autonomous loops: build → Playwright QA (admin + storefront; desktop, laptop/MacBook, tablet, mobile; several free themes) → fix → repeat.
- QA browser: a Chromium the user logs into, started with `--remote-debugging-port=9333`. Scripts are in `proven-section/scripts/qa` (see the README).
- Don't kill the user's `shopify app dev` process. Don't call the Admin API with stored session tokens. Both were denied before.
- Keep the Neon credentials and the user's email private.
- When images are needed, write prompts for the user to generate in Cursor.
- zsh gotcha: don't name a variable `path`, and use bash for loops that word-split.
- **Keep this file current:** when a task finishes or a decision changes, update "Current state" and "Open issues" here.
