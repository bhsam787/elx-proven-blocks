# Section analytics: how the pieces talk

Merchants see, per section, who saw it, who interacted, and the orders and
revenue from shoppers who saw it ("influenced", never "caused by"). An opt-in
holdout test (a share of visitors don't get the section) gives the only causal
answer, with a confidence level.

```
section JS (ps-core.js)
  └─ Shopify.analytics.publish("elx_section", {...})
       └─ web pixel  extensions/proven-pixel  (strict sandbox, analytics consent only)
            └─ POST {appUrl}/api/events  (text/plain JSON, CORS *)
                 └─ app/services/analytics-ingest.server.ts  → daily counters (Postgres)
                      └─ app/services/analytics.server.ts  → dashboard
```

## 1. What sections publish (ps-core.js, implemented)

Everything is central: `blocks/proven-section.liquid` + `packages/sections/ps-core.js`
(loaded for **every** type, Liquid and JS). Events go out only through
`PS.track(data, action)`:

```js
Shopify.analytics.publish("elx_section", {
  code: "DLV-4K2P",          // the widget code (data-ps-widget)
  type: "delivery-promise",  // the widget type (filled from the block if data has none)
  action: "view",            // "view" | "interact" | "add_to_cart" | "holdout_view"
  variant: "show",           // only for a widget in a test: "show" | "holdout"; else absent
});
```

`PS.track` adds `variant` itself, drops anything the visitor's bucket doesn't
allow (a holdout visitor sends only `holdout_view`, a shown one never sends
it), **dedupes once per page per code and action** (`add_to_cart`: every
time), ignores `view` / `holdout_view` from types (ps-core measures those), and does nothing in the admin preview (`PS.preview`), the theme editor
(`Shopify.designMode`) or when `Shopify.analytics` is missing. Only these
fields are sent (a third `extra` argument is ignored).

| Action | Who sends it | Rule |
|---|---|---|
| `view` | ps-core, for every type | The block root is **≥ 50% inside the viewport for 1 continuous second** (checked every 200 ms while a section is being timed, else once a second; for a section taller than the screen, filling half the screen counts; the timer restarts when it drops below 50% or the tab is hidden). If the root has no size (fixed bars, overlay types), its first descendant with a size is measured, and layers from `PS.portal` count too. A root that stays empty (0×0) never counts. Once per page per code. |
| `interact` | ps-core: a `click` or `change` (capture phase) on `a, button, summary, input, select, textarea, label, [role=button], [role=tab]` inside the root. Types with `interact: false` call `PS.track(data, "interact")` themselves; clicks in a `PS.portal` layer are always theirs to report. | Once per page per code. |
| `add_to_cart` | The type: `PS.track(data, "add_to_cart")` after its own add (`PS.addToCart`) or from `PS.onAddToCart` while the section was viewed (sticky ATC, bundle picker). | Each time. |
| `holdout_view` | ps-core, holdout visitors only, same 50% / 1 s rule on a zero-height sentinel at the block's spot. | Once per page per code. |

Never put personal data in the payload (no emails, names, ids, cart contents).

## 2. Holdout test (A/B), as implemented

A widget in a test carries `t` in the storefront metafield
(`app.metafields.proven.w_CODE.value.t`) = the % of visitors who
**see** it. No `t`: no test, no `variant`.

The block prints, **before** its markup and never in the theme editor, a tiny
inline script (~600 bytes of Liquid) that pushes
`[rootId, code, type, t, variant, script]` to `window.PSA`. When `t` is set it
also buckets the visitor: `localStorage["elx_ps_ab"]` is `{ CODE: number }`; a
code without a number gets `Math.random()`; `show = number * 100 < t`.
localStorage unavailable (or throwing): the section shows and events carry no
variant.

- **holdout**: the inline script appends
  `<style>[data-ps-widget="CODE"]{display:none!important}</style>` to `<head>`
  while the parser is still before the block, so the section is never painted
  (no flash, no layout shift). When the deferred ps-core runs (before any
  `ps-<type>.js`, which come later in document order) it replaces the root
  with a zero-height `<div data-ps-sentinel>`, so the type's own script never
  finds it (no side effects such as presetting the quantity) and JS types are
  never mounted. The sentinel gets the `holdout_view` rule.
- **device**: `d` in the widget holds the devices in the test (`m` phone, `t` tablet, `d` computer, e.g. `"td"`).
  Phone = the screen's short side under 600 px; tablet = a bigger screen whose main pointer is touch; else computer. Other devices follow the section's own switches (`o`: letters it is on, `-` = none, missing = all) and send no `variant`; where it is off nothing is sent. The order sends `codesShown` (seen as the "show"
  group), so their orders don't count for a group.
- **show**: rendered as usual; every event carries `variant: "show"`.
- Theme editor: no inline script, so always shown, nothing published. Admin
  preview: the preview metafield has no `t`, and `PS.preview` blocks publishing.

Why hide-before-paint instead of render-hidden-then-reveal: shown visitors
(most of them) pay nothing and see the section at once even if ps-core is slow
or fails; only holdout visitors run the guard, and it is synchronous, so there
is never a frame with the section visible.

The bucket stays for that visitor even if the merchant restarts the test; the
app counts results only from `testStartedAt`.

## 3. The pixel (extensions/proven-pixel)

- Loads only with **analytics** consent (`customer_privacy`: analytics true,
  marketing false, preferences false, sale_of_data disabled).
- Settings `{ endpoint, shop }` are written by the app (webPixelCreate/Update),
  never by the merchant.
- Keeps in the store's localStorage (`elx_ps_seen`) the codes the visitor saw
  (`s`) and was held out from (`h`) in the last **7 days**, with the last day.
- Also keeps `i` (codes the visitor interacted with today), `v` (day of the
  last store visit) and `sv` (day of the last "saw any section"), so it can send:
  - `interact` once per visitor, code and day ("Used it" = interactions ÷ views);
  - store-level `{ code: null, action: "visit" }` once per visitor per day
    (`page_viewed`) and `{ code: null, action: "seen_visit" }` once per visitor
    per day on their first section view. These feed `ShopDailyStat.visitors`
    and `seenVisitors`, so the dashboard can compare shoppers who saw a section
    with shoppers who didn't.
- Batches events (800 ms, max 20; `interact`, `add_to_cart` and orders go at once: the shopper may leave the page) to
  `POST {endpoint}/api/events`, `Content-Type: text/plain`, `keepalive`.
- On `checkout_completed` it sends the order: `{ id: order.id (or checkout
  token), total: totalPrice.amount, currency, shopCurrency, codesSeen, codesHeld }`.

Body: `{ shop, events: [{ code, type, action, day: "YYYY-MM-DD" (UTC), variant }], order? }`.

## 4. The endpoint (`app/routes/api.events.ts`)

Public (no admin auth), CORS `*`, `OPTIONS` 204. Answers with status only:

| Status | Meaning |
|---|---|
| 202 | Accepted (also for a duplicate order, which is ignored) |
| 400 | Not JSON / bad shop domain |
| 404 | Shop not installed (or uninstalled) |
| 405 / 413 / 429 | Wrong method / body over 16 KB / rate limit (1200 req/min per shop, 120 per IP, per server process) |

Rules: max 50 events and 30 codes per request; codes must belong to the shop
(cached 60 s); the type is taken from the widget, not the client; the day is
the client's UTC day only if it is today or yesterday, else today. Orders are
deduped by id (`AttributedOrder`, pruned after 60 days). An order is credited
to **every** code in `codesSeen` (all + "show" rows for test widgets) and, for
test widgets, to the "holdout" row for codes in `codesHeld` (not also seen). If
the order's currency differs from the shop currency, the order counts but its
amount doesn't (no exchange rates).

Tables: `WidgetDailyStat` (per code, day, variant `all|show|holdout`),
`ShopDailyStat` (all pixel-seen orders + unique orders that saw any section,
plus `visitors` / `seenVisitors` from `visit` / `seen_visit`, migration
`20261202115830_analytics_visitors`),
`AttributedOrder`. All cascade from `Shop` (deleted on `shop/redact`).

## 5. Activation

`ensurePixel` (`app/services/pixel.server.ts`) runs after OAuth (`afterAuth`)
and, cheaply in the background, from `ensureShop` in the app layout loader:
it re-runs when the pixel isn't active for the current `SHOPIFY_APP_URL`
(the dev tunnel changes every `shopify app dev`) or every 6 hours; failures
retry after 10 minutes. Status is stored on `Shop.pixelStatus`
(`active | missing | error`, plus `pixelError`) and returned by
`getAnalyticsSummary().pixel`. Needs scopes `write_pixels,read_customer_events`.

## 6. The verdict (app/services/analytics-stats.ts)

Conversion = orders ÷ visitors per group (visitors = daily unique `view` or
`holdout_view` counts since the test started). Confidence = one-sided
two-proportion z-test, P(show beats holdout). "Too early to tell" until each
group has 100 visitors and both together 10 orders; then **winning** (≥ 0.95 and
show converts better), **losing** (≤ 0.05), else **no difference**.

## 7. The two admin pages

**Analytics (`/app/analytics`, always on, no test needed).** Every placed
section is tracked automatically.
- Store KPIs: revenue and orders from shoppers who saw a section (with share of
  store revenue), shoppers who saw them, "Used a section"; ▲▼ vs the previous
  equal period.
- **Saw a section vs didn't** (whole store, needs ≥20 visitors each side):
  conversion (orders ÷ visitors), average order value, revenue per visitor.
  Not-seen = store totals minus seen totals.
- **Insights**: 2–4 plain-English tips (`insightsOf` in
  `app/components/analytics-ui-classic.tsx`).
- **By section** table, sortable: Saw it (views, unique per shopper/day), Used
  it (interactions ÷ views), Bought (orders ÷ views), Revenue, Per visitor,
  avg order, "vs no ELX" (section conversion ÷ not-seen conversion, only from
  100 views), sparkline, and a health tag (`healthOf`: Not seen yet / Too new
  to judge / Top earner / Seen a lot, rarely used / Strong buyers / Below store
  average / Steady).
- **Section detail (`/app/analytics/:widgetId`)**: health, KPIs, funnel (Saw →
  Used → Added to cart → Ordered), day-by-day chart, and **Before vs after**
  (`getBeforeAfter`): store conversion and revenue per visitor in up to 28 days
  before the section's first view vs since, only with ≥7 days of visitor data
  on each side (today excluded).
- Copy rule: comparisons are "shoppers who saw it vs didn't", a link not proof;
  every page links to the A/B tests page for proof. Glossary tooltips (`Tip`,
  `GLOSSARY`) explain every metric. Only the section detail page has example data
  (on by default, labelled; `?example=0` shows the real numbers).

**A/B tests (`/app/ab-tests`).** Start/stop the holdout test per section with a
split (show to 50/70/90%), live verdict in words, progress until the minimum
sample. `?focus=<widgetId>` highlights one section (links from Analytics).
Always real numbers.

## 8. ELX Bundles (pixel event `elx_bundle`)

- The bundle block publishes `Shopify.analytics.publish("elx_bundle", { code, variant, type, value?, units? })`:
  `code` "BND-XXXX", `variant` the test variant id ("main" without a test, "holdout" for held-out views),
  `type` "view" | "select" | "add", `value` the added bundle's price in minor units, `units` its item count.
- The pixel sends them as events with `action` `bundle_view` / `bundle_select` / `bundle_add` (plus `variant`, `value`, `units`).
  Views, selects and adds each count once per visitor, bundle and day (localStorage `bv`, `bs`, `bd`), and a select or add
  also counts as a view, so no step is over 100% of the one before it. Added value and units are remembered for 7 days (`ba`).
- Orders: on `checkout_completed` the pixel reads each line item's `properties` (`_elx_b`, `_elx_v`, `_elx_gift`)
  and sends `order.bundles = [{ code, variant, revenue, units }]` (revenue = the lines' final price, minor units;
  gift lines add no units). Line item properties are only exposed on checkouts upgraded to Checkout
  Extensibility, and Shopify may hide underscore properties there: when no line carries `_elx_b`, the pixel
  credits the bundles this visitor added in the last 7 days instead (their added value and units: an estimate,
  flagged `estimated: true`, counted the same). The remembered adds are cleared after each order.
- The endpoint counts into `BundleDailyStat` (bundleId, day, variant): views, selects, adds, orders, revenue
  (minor units, shop currency; 0 when the order was in another currency, like section revenue), units.
  Orders are deduped by order id with the section orders (`AttributedOrder`).
- Read with `bundleStats(shopId, { bundleIds?, days })` in `app/services/bundles.server.ts`.

## 9. Devices

- Every pixel batch carries `device: "mobile" | "tablet" | "desktop"`. The storefront scripts send `device: "m" | "t" | "d"`
  with their events (rule in §2); the pixel remembers it (`dv`) for visits and orders, and guesses from screen + browser name until then.
- The endpoint writes the same counts twice: the totals tables (all shoppers, also from pixels that send no device) and
  `WidgetDeviceStat` / `ShopDeviceStat` / `BundleDeviceStat` (one extra column, `device`). Never add the device rows up to replace
  the totals: days before 2026-12-24 have none.
- Read with `getAnalyticsSummary(shop, range, device)`, `bundleStats(…, { device })` and `app/services/device-stats.server.ts` ("By device" cards).
- Test verdicts always use all shoppers in the test; per device only the numbers show (small slices often mislead).

## 10. Test results and the combined proof

**Every ended test is written down** in `StoreTestResult` (`app/services/test-results.server.ts`), before anything is switched off:
section test ended, section deleted while testing, bundle test ended (stopped, winner picked, republished without it, or restarted), bundle deleted
while testing, app uninstalled. Losers and undecided tests too. One row per run (`shopId, kind, refId, startedAt`): recording again updates it.
A failure is logged and never stops the test from ending. No names, products or customer data. The rows go with the shop (`onDelete: Cascade`, `shop/redact`).

- `confidence` = P(the section or other version converts better), as in §6. `outcome` = the verdict merchants see.
- `revenueLift` = revenue per visitor, shown vs hidden; `revenueConfidence` = z-test on the two means. It needs the spread of order values:
  `WidgetDailyStat.revenueSq` (sum of squared order values, since 2026-12-24). Days without it give no revenue confidence.
- Bundles: the best other version against the main offer. Their revenue is only the bundle's own lines, so `revenueConfidence` stays null.

**Combined proof (`STORE_PROOF=1`, OFF by default).** Off or missing: every page shows Echologyx's own tests (`proof.json`) and no query reads other stores' results.
On: `loadProof()` (`app/services/store-proof.server.ts`, cached 5 minutes, static proof if the read fails) adds store wins to every total.
Rules, in `app/sections/storeProof.ts` (tests: `packages/bundle-core/test/storeProof.test.ts`):

- A win: section test, `winning`, at least 95% sure, at least 7 days, not a development store (`isTestStore`, copied from `Shop.isDevStore`).
- One store counts once per section type (its newest win), and as one brand in the app totals.
- Its lift enters the median only as revenue per visitor with `revenueConfidence` ≥ 0.8 (either direction) and |lift| ≤ 60%; else the win counts without a lift.
  Medians are computed again from all lifts above zero, as `build.py` does.
- "Experiments" grows by every finished section test (won or not) that ran a week and wasn't too early.
- Bundle wins don't count: the pixel only sees orders that contain the bundle, so a version can win by moving orders the store would have had anyway.

Loaders must use `loadProof()`, never `SUMMARY` / `proofFor` directly.
