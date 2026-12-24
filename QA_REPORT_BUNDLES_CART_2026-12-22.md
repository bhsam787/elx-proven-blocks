# QA report: Bundles + Cart drawer (ELX - Proven Section), 2026-12-22

App: **ELX - Proven Section** only (client_id 4f4fd84a…). Store shiam-dev-05. Draft themes Dawn, Savor, Tinker (draft), Dwell; the live theme was not touched. No order was paid.

## 1. Fixed during this QA (uncommitted)

| # | Problem | Fix | File |
|---|---|---|---|
| F1 | **Critical.** The bundle widget hid itself on every real storefront. Shopify adds `<!-- BEGIN app snippet: elx-bd-p -->` comments inside the JSON the block prints, so `JSON.parse` failed and the widget set `hidden`. | The comments are removed before parsing. Rebuilt `elx-bundle.js` (20.5 KB gzipped). | `packages/bundle-renderer/src/storefront.ts` |
| F2 | ELX Proven Section could not create its automatic discount: Sam's app already owns an automatic discount titled "ELX Bundles" ("Title must be unique"). | If the title is taken, the discount is created as **"ELX Bundles (ELX Proven Section)"**. Later syncs find it by either title plus this app's key. It now exists and is Active; Sam's discount was not touched. | `app/services/bundles.server.ts` |

## 2. What was tested and passed

### Bundles: storefront → cart → checkout

| Bundle (kind) | Products | Themes · width | Cart / checkout |
|---|---|---|---|
| QA · Tiers % + gift (BND-Q9SD) | Backpack ×4 + free cap | Dawn, Savor, Tinker, Dwell · 1440 | $310 → **$224** (−$56 backpacks, cap $0), label "Bundle discount", free shipping ✓ |
| QA · Set (BND-R53S) | Backpack + cap + socks, 10% | Dawn 1440, Dwell 390 | $119.95 → **$107.96**, "Set discount" on each line ✓ |
| QA · BXGY Old Skool (BND-4ZSK) | Buy 1, get 1 20% off; a size per pair | Dawn 1440, Savor 390 | $259.90 → **$233.91**, "Buy 1, get 1 20% off" ✓ |
| QA · Box pick-more (BND-QUAB) | 3 → 10%, 6 → 15%, any mix | Dawn 1440 (3 items), Tinker 390 (6 items) | $89.95 → **$80.96**; $189.94 → **$161.46** ✓ ("Pick N more" button counts down, max 6 enforced) |
| QA · Ladder Converse Lo (BND-E2V2) | 1/2/3/4 packs, multi-size | Dwell 1440, Dawn 390 | 3 packs $300 → **$282** ✓; **mixed sizes** (3 different sizes) → 3 lines × −$6 on Dawn + Tinker ✓ |

- The bundle widget renders on all 4 draft themes. Line properties `_elx_b/_elx_v/_elx_g/_elx_gift` are present in the cart. No page errors.
- The ELX cart drawer opens after a bundle add on every theme and shows the per-line bundle discounts and the totals.
- Without "Only through the bundle", a plain add of 2 backpacks also gets the tier price ($126) ✓.

### Cart drawer

- `scripts/qa/cart-drawer.mjs` (CDP): Tinker and Dwell 18/18 at 1440 and 390. Dawn and Savor 17/18: the failing "cart icon opens ELX drawer" check is a **script false negative**. Clicked by hand, the cart icon opens the ELX drawer on both themes without leaving the page.
- Admin `/app/cart`: 16 templates (6 proven, 10 style), status, My drawers, start choices. No horizontal overflow, no console errors.
- Editor (Paper, read-only): Blocks, Design, Translations (German 42%) and Settings all open cleanly.

### Bundles admin

- Template → editor → pick products → save → publish worked for every kind.
- Publish creates/updates the discount. Problem banners show when they should ("Pick the products to buy", "Show it on the box's 4 products" one-click fix).
- Design tab: 4 layouts and the part list work. Translations, A/B test and Analytics tabs open with no errors.

## 3. Problems found (open)

| ID | Severity | Problem | Where | Suggested fix |
|---|---|---|---|---|
| Q1 | **High** | **The gift stays in the cart and is charged.** Tier 4 + free cap; in the drawer the backpack goes 4 → 3: the cap line stays and costs **$30**, with no note. | Cart (drawer and theme cart) | When a gift's tier is no longer met: remove `_elx_gift` lines (the drawer can do it on `cart:refresh`), or at least show "Gift removed / no longer free". |
| Q2 | **High** | **Overlapping bundles, no warning.** A product page shows only the newest active bundle. Publishing the Set silently replaced the Tiers bundle on the backpack page, but the Tiers and old "Pack cards" discounts still apply at checkout. 3 backpacks got 15% from "Pack cards", a tier the page never showed. | Publish, `byProduct` | Publish check: "ADIDAS backpack is already in active bundle X". Let the block pick a bundle or set a priority. Add an "Overlaps" badge in My bundles. |
| Q3 | Medium | **1-cent mismatch** between widget and checkout: box of 6 shows −$28.49 / **$161.45**; cart and checkout show −$28.48 / **$161.46**. | Widget money (`model.ts`) vs Function | Use the same per-line rounding as `evaluate()` (round each line, then sum). |
| Q4 | Medium | **Saving badge rounds up**: the 4-pack at 7.5% shows "**Save 8%**". The 2-pack at 3% shows no badge at all. | Tier cards | Round down (or show 7.5%). Decide one rule for when the badge shows. |
| Q5 | Medium | **Analytics over 100%**: Added to cart "**200.0% of views**" (Ladder). The QA tiers bundle shows Views 0, Adds 4 in My bundles. Views count once per visitor per day; adds count every time. | Bundle analytics | Count adds per visitor/day like views, or label it "adds" (not a % of views). Check why the view never fired for BND-Q9SD. |
| Q6 | Medium | **Euro text on a USD store** in the live drawer "Paper": empty cart says "Free shipping from **150 €**". The totals say "Free from $150.00". | Paper drawer (old copy) | Migrate old drawers to `{goal}`, or warn in the editor when a text has a hard-coded currency. |
| Q7 | Medium | **Block lands far from the buy button.** "Add to product page" puts the ELX Bundle block at the end of the main section (Dawn: under the description and Share). The tier widget has no button of its own, so shoppers must scroll back up to Add to cart. | Deep link / widget | Show the widget's own add button when it isn't next to the theme button. Tell merchants to drag it under the buy button (the editor hint says so, the theme does not). |
| Q8 | Medium | **Editor preview cut off**: at a 1500 px admin window, the "On a page" desktop preview is clipped on the right; the product title and the bundle are half hidden. | Bundle editor preview pane | Scale the page to the pane width (as the section editor does). |
| Q9 | Low | Bundle template gallery at 1500 px: the 4th card of a row is cut at the right edge (horizontal overflow). | `/app/bundles` gallery | Grid `minmax(0,1fr)` / wrap to 3. |
| Q10 | Low | Tiers description says "1, 2 or 3 of the same product". The templates have 1/2/4 and 1/2/3/4. The header chip says "Proven layout" without the % for Savings ladder; the gallery says +7.19%. | Offer tab, header | Neutral copy ("Packs of the same product…"); same chip everywhere. |
| Q11 | Low | Set on the cap page: "THIS ITEM" is the 2nd row. The hint says the page's own product comes first. | Set widget | Put the page product first on each page. |
| Q12 | Low | BXGY adds the same size as 2 identical lines (needed for `_elx_g`). The cart looks duplicated. | Cart | Show "Pair 2 · 20% off" on the 2nd line (drawer). |
| Q13 | Low | Script only: `cart-drawer.mjs` cart-icon check fails on Dawn/Savor (wrong selector). | QA tooling | Use `#cart-icon-bubble` / Savor `button[aria-label*=cart]`. |

**Not a bug:** ELXTEST10 + bundle do not stack. Shopify gives the better one ($20 code vs $6 bundle). The bundle allows order discounts, so ELXTEST10's own "combines with" setting decides (the Rules tab says this).

## 4. Redundant / repetitive

- Cart gallery filters "Discount code (16 of 16)" and "Trust & payments (15 of 16)" filter nothing; drop chips that match (almost) every template.
- Set, BXGY and box show their own "Add N items" button **and** the theme's Add to cart / Buy it now. That gives two ways to add, and the theme button adds only 1 item. Consider hiding or relabeling the theme button while a set/box is open, or at least explain it.
- "Paper" has a "One-click add-on · no product yet" block. It shows in the editor preview but not on the store; flag empty blocks in the Blocks list.

## 5. Suggestions (customization / design)

1. **Bundle priority + "Show which bundle"** block setting (Q2), with an overlap view in My bundles.
2. Box: a nudge line "Add 3 more for 15% off" once the first size is reached (today it just says "Add box to cart").
3. Tier widget: optional own **Add to cart** button and a sticky total on phones when the block is far from the buy box.
4. Gift tier: show the gift on the drawer line ("Free with 4 packs") and keep it in sync (Q1).
5. Cart drawer: currency-safe copy check for every text block (Q6); an empty-block warning.
6. Analytics: per-visitor funnel (views → selections → adds → orders), each step ≤ 100%.

## 6. Second pass (same day): the items first left untested

All on the Ladder bundle BND-E2V2 (Converse Lo), Dawn draft, unless noted.

| Item | Result |
|---|---|
| "Only through the bundle" | ✓ Quick add of 3 (no bundle properties): $300, no discount. Through the widget: 3 packs −$18. |
| Add-on (socks) to checkout | ✓ The add-on checkbox adds socks at full price ($19.95) beside the bundle. Checkout $319.95 → $301.95. |
| Schedule (start in 2 days) | ✓ Status "Scheduled". Widget hidden; a cart with bundle properties gets no discount. Date cleared and republished afterwards. |
| A/B test live | ✓ Variant B (heading "Pick your pack (B)") at 50/50. 8 fresh sessions: 5 main, 3 B. Sticky on reload (cookie + localStorage `elx_bv_BND-E2V2`). Cart line carries `_elx_v` = variant id; discount applies. Test stopped after QA. |
| German storefront (/de) | Partly ✓. Texts typed in the Translations tab show in German (heading, tier name) and English stays on /en. **Bug Q14:** the widget's fixed words stay English on /de ("per pack", "Regular price", "Save 6%", "Choose for each item", "Item 1", "Add to your order", "Total"). The theme extension has only `locales/en.default.json`, no `de.json`. |
| Cart template preview modal | ✓ All 16 templates step through (1 → 16 → 1) with Filled / Goal reached / Empty; no console errors. **Q15:** at a 1500 px window the right info column is clipped. The ← / → buttons have no accessible name (screen readers say just "button"). |
| Canvas editor | ✓ Opens from "Edit canvas" (Start on canvas 2): Elements / Layers / Templates, 100% zoom, no errors. Not saved. |
| CSS studios | ✓ Cart (cart-drawer.css) and bundle (bnd-e2v2.css): CodeMirror, preview, "No problems", no errors. Not saved. |
| Express buttons | Not testable: the dev store has no Shop Pay / Apple Pay / Google Pay. |

Also seen:
- **Q16 (Low):** the A/B tab's variant row shows "Changes: copy" (internal word) and no variant name next to "Editing".
- One cart editor load threw "Invalid hook call" + a hydration error. It didn't come back in 4 more loads; most likely the dev server re-bundling. Watch for it.

## 7. Created on the dev store (ask before deleting)

- Bundles (Active): BND-Q9SD (tiers+gift), BND-R53S (set), BND-4ZSK (bxgy), BND-QUAB (box), BND-E2V2 (ladder: German heading/tier text and socks add-on kept for re-QA; after QA the A/B test was stopped and "Only through the bundle" turned back off, both checked on the storefront).
- Discount "ELX Bundles (ELX Proven Section)".
- ELX Bundle block on the default product template of the Dawn, Savor, Tinker (draft) and Dwell drafts. Cart drawer embed on the same 4 drafts.
