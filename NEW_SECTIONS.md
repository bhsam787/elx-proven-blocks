# New sections: 38 proven section types

Research of 2026-12-02. It takes the app from 25 to **63 sections**.

Sources: all 839 winning rows (`Winning_Tests.xlsx` "All Winners" plus the ABlyft archive in `Winning_Tests_Tickets_Missing/`, including ticket-less rows from `NOT_INCLUDED.txt`). Each idea was checked against the ticket hypothesis and acceptance criteria. Ideas with no winning test behind them were dropped (see the end of this file).

**How to read the evidence**
- *Lift* is the change in revenue per visitor from the spreadsheet. Archive winners and some clients have no lift, so they show only the key.
- *Wins / brands* counts the distinct winning tests and clients behind the section. A test run separately on mobile and desktop counts once.
- Ticket-less rows are marked "(no key)" with the industry they come from.
- Brands are named by industry only, as in the app.
- "Caveat" lists losing or contradicting tests that the builder and the proof copy should respect.

**Runtime assumptions** (as given): each new section is rendered by JavaScript from `settings` plus a `context` of `{ product (with variants and the selected variant), cart, moneyFormat, locale }`. It can call `/cart.js`, `/cart/add.js`, `/cart/change.js`, `/products/<handle>.js`, `/collections/<handle>/products.json`, `/search/suggest.json` and `/recommendations/products.json`.

Some sections need a few **extra context fields**. The Liquid wrapper prints them into the context JSON:

| Extra field | Liquid source | Used by |
|---|---|---|
| `customer.firstName` | `customer.first_name` | personal-welcome |
| `variant.pickup` | `variant.store_availabilities` (name, available, pick_up_time) | pickup-highlight |
| `product.tags` | `product.tags` | limited-edition, purchase-counter, compatibility-check |
| `product.meta.<key>` | `product.metafields.proven.<key>.value` (JSON) | per-product content: spec-meters, whats-inside, option-guide, care-guide, results-timeline, compatibility-check, purchase-counter |
| `template` / `article` | `template.name`, `article.title`, `article.content` (headings only) | article-summary, jump-nav, exit-intent page rules |

The per-product metafield pattern follows quality-highlights: the product's own metafield wins, and the widget settings are the fallback.

---

## Build trust

### 1. Expert Pick (`expert-pick`, prefix `EXP`)
- **Evidence (6 wins / 5 brands):** BLA-323 expert testimonial on targeted product pages · BBX-492 staff quote with photo, by a specialist for that product's theme (**+2.6%**) · HAP-184 expert section with profiles, quotes and logos moved higher on the home page · TOU-581 rich expert card with credentials, years of experience and a personal quote · TOU-863 personal message from the expert · XBX-37 "recommended by experts" badge below Add to cart.
- **What it does:** a card with a round portrait, name and credential line ("Physiotherapist, 12 years"), a 1–3 sentence quote in large type and an optional signature or logo. The compact layout is a single line with an avatar ("Recommended by Dr. Lena K., nutritionist") for under the buy button. An optional button scrolls to Add to cart or links to a page.
- **Where:** product page below Add to cart (compact) or below the description (card); home page (card). Data: settings only. The per-product quote can come from the `proven.expert` metafield.
- **Settings:** layout (card / compact line), portrait image, name, credential ("Certified sports physiotherapist"), quote ("I recommend this to every client with tight calves"), optional logo, optional button label and link, accent colour, corner radius.
- **Why it works:** when shoppers are unsure, they follow people who know the subject. A named expert with a face makes the product feel safe to buy.
- **Complexity:** S

### 2. As Seen On Logos (`press-logos`, prefix `PRS`)
- **Evidence (3 wins / 3 brands):** SNO-1114 "As seen on TV" badge on home-page products (**+1.0%**) · TOU-129 "As seen in" media logos plus award badges at the top of the enquiry flow · HAP-184 an expert section with media and test-winner logos.
- **What it does:** a strip of 3–6 greyscale press or TV logos under an eyebrow ("As seen in"). It turns into an auto-scrolling marquee on mobile when the logos don't fit. The badge variant is a single pill ("As seen on TV") that sits on the product page next to the title.
- **Where:** home page below the hero, product page below the buy box, or any page. Data: settings only.
- **Settings:** style (logo strip / single badge), eyebrow ("As seen in"), up to 6 logos with optional links, greyscale on/off, badge text ("As seen on TV"), speed of the mobile marquee, colours.
- **Why it works:** shoppers who recognise a TV show or a newspaper borrow its credibility, and the product feels popular and established.
- **Complexity:** S

### 3. Certified Quality Seals (`certified-seals`, prefix `SEA`)
- **Evidence (3 wins / 3 brands, +HAP-184):** HOF-312 TÜV safety logo on the product page (**+2.9%**) · LIV-213 official diet certificate on the main product image (**+2.2%**) · VET-42 highlight the in-house lab on the product page · HAP-184 test-winner seals in the expert section.
- **What it does:** 1–4 certificate or award seals (image plus short caption), each with an info popover that explains what the certificate checks ("Tested for safety by an independent lab"). The layouts are a row of seals, or one seal with a paragraph (lab story).
- **Where:** product page below the price or Add to cart; home page. Data: settings; optional per-product seals from tags (for example `seal:tuv`).
- **Settings:** seals (image, caption, explanation text, optional link), layout (row / feature), show "What does this mean?" popovers, size, colours.
- **Why it works:** an independent stamp answers "is this safe and as good as they say?" faster than any product copy.
- **Complexity:** S

### 4. Store Rating Badge (`store-rating`, prefix `RTG`)
- **Evidence (4 wins / 4 brands):** AG1-2 quantified customer claim below the cart button (**+9.4%**) · LUA-69 company review section on the product page (**+2.5%**) · ONU-179 sticky reviews widget on every page (**+1.5%**) · OCE-448 store reviews in the header bar.
- **What it does:** shows the **store's** overall score, not one product's reviews (Review Highlights already does those): "4.8 ★★★★★ Excellent · 12,400 reviews on Trustpilot", plus an optional one-line outcome claim ("What real customers say: more energy, better focus"). It has three modes: an inline badge, a wide strip, or a **floating tab** in the bottom corner that opens a small panel with 3 short quotes.
- **Where:** below Add to cart, header area, or floating on every page (self-mounting). Data: settings only. The score is typed in by the merchant; no review platform API.
- **Settings:** mode (inline / strip / floating tab), score (4.8), review count (12,400), source name and logo, link to the reviews page, claim line, up to 3 short quotes for the floating panel, side (left/right), hide on mobile, colours.
- **Why it works:** a big review count and a high score at the moment of decision tell shoppers that thousands of people bought here and were happy.
- **Complexity:** M (floating mode)

### 5. Popularity Badge (`popularity-badge`, prefix `POP`)
- **Evidence (3 wins / 3 brands):** TON-202 badge on printer product pages showing the share of buyers who chose this kind of product (**+10.0%**) · MMI-6 "489k+ customers love us" badge on the product page · NEW-200 "Top" badges on desktop.
- **What it does:** a single bold claim with an icon: "489,000+ happy customers", "9 out of 10 buyers choose this option", "Top pick in Home & Living". It can show a different claim per product through a tag or metafield, with the widget claim as the fallback. Static by design (see the caveat on live counters in #21).
- **Where:** product page under the title or below Add to cart; collection pages. Data: settings, optional `proven.popularity` metafield.
- **Settings:** claim text ("489k+ customers love us"), icon (heart / users / trophy / thumbs up), style (pill / line / card), optional sub-line ("Join them today"), colours.
- **Why it works:** when many people chose something, it feels like the safe choice. A large number is a shortcut to trust.
- **Complexity:** S

### 6. Customer Photo Wall (`customer-photos`, prefix `UGC`)
- **Evidence (4 wins / 3 brands):** OCE-125 social proof element with customer images on the product page · OCE-311 customer-made content on collection pages · BBX-491 customer quotes as images in the product page gallery · LUA-276 "look" images on collection pages (**+1.4%**).
- **What it does:** a horizontal strip or 2×3 grid of customer photos. Each photo can carry a short quote, first name and star rating. Tapping a photo opens a lightbox; an optional "Shop this" link per photo leads to a product.
- **Where:** product page below the description; collection page above or within the grid area; home page. Data: settings (merchant uploads photos); optional product handle per photo, priced via `/products/<handle>.js`.
- **Settings:** heading ("Real customers, real results"), up to 12 photos (image, quote, name, stars, linked product), layout (strip / grid), show quotes on the image, lightbox on/off, colours.
- **Why it works:** photos from real buyers show the product in real life and make shoppers picture themselves using it.
- **Complexity:** M
- **Caveat:** LIV-321 (*removing* an influencer section on a collection page won +9.1%). Recommend real customers, not paid influencers.

### 7. Personal Welcome (`personal-welcome`, prefix `HEY`)
- **Evidence (2 wins / 1 brand):** SNO-1354 greet visitors by first name across the shop (**+2.6%**) · SNO-1949 follow-up: a personal message after adding to cart.
- **What it does:** a slim, friendly line that uses the logged-in customer's first name: "Welcome back, Anna! Your favourites are waiting." It also has a returning-visitor fallback without a name ("Welcome back!", detected with localStorage) and a guest text. It can show once per session as a small toast, or permanently as a strip.
- **Where:** header group (strip) or any page (toast, self-mounting). Data: `customer.firstName` (extra context), localStorage for "returning".
- **Settings:** logged-in message ("Welcome back, {name}!"), returning-guest message, first-visit message (blank = hide), style (strip / toast), show once per session, link label and URL, colours.
- **Why it works:** being greeted by name feels like a shop that knows you, and that warmth makes shoppers more willing to buy.
- **Complexity:** S

---

## Remove doubt

### 8. Size Guide Drawer (`size-guide`, prefix `SIZ`)
- **Evidence (6 wins / 5 brands):** RYZ-7 clearer naming of the size-guide link (**+15.0%**) · OCE-314 size-finder tool instead of a plain size table (**+10.0%**) · SNO-1467 + (no key, Apparel basics) the same finder behind "Not sure which size?" · CHE-7 working fit tool replacing a broken one · GIE-253 updated fit section.
- **What it does:** a clear link with a ruler icon ("Not sure about your size? Find it in 30 seconds") opens a side drawer with two tabs. **Find my size** asks 2–3 quick questions (height, weight, fit preference) and recommends a size from a merchant-entered range table; a button selects that size in the theme's variant picker when it can find it. **Size chart** shows the table in cm/in with a toggle. It is different from the Fit Confidence Meter, which only shows how a product fits.
- **Where:** product page directly below the size selector. Data: settings (size table, ranges); product variants (to match option names).
- **Settings:** link text ("Not sure about your size?"), drawer title, size table (rows: size, chest, waist, hip, height min/max, weight min/max), units default (cm/in), questions on/off, fit preference labels (Snug / Regular / Loose), "Select this size" on/off, colours.
- **Why it works:** size doubt is the top reason to leave a clothing product page. A quick answer from your own measurements is easier than reading a table.
- **Complexity:** L

### 9. Free Returns Note (`free-returns`, prefix `RET`)
- **Evidence (9 wins / 7 brands):** TWE-38 highlight the 100-day trial in the cart (**+7.4%**) · SNO-210 "free shipping & returns" next to the price (**+5.5%**) · SNO-256 free returns text in the cart (**+3.0%**) · HOF-374 delivery and return info in the cart (**+3.0%**) · HAP-309 bold "100-day risk-free trial" block below Add to cart · GIE-276 "free returns" replacing "express shipping" in the benefits · BLA-22 clearer shipping and return cost wording in the cart · TOU-531 "free and non-binding" right above the main button · TOU-724 free rebooking and cancellation badge.
- **What it does:** one high-contrast line or a small block about the **returns process**: "Free returns within 100 days, no questions asked". Optional 3 mini steps (Send it back → We refund → Done), with a link to the policy. It is different from the Money-Back Guarantee Seal: this is about returns being free and easy, not a quality guarantee.
- **Where:** cart page above the checkout button (where most wins happened), or product page next to the price / below Add to cart. Data: settings only.
- **Settings:** headline ("Free returns for 100 days"), sub-line ("Changed your mind? Send it back for free."), style (line / block with steps), show 3 steps, step texts, icon (box / arrow / shield), policy link, colours.
- **Why it works:** shoppers hesitate when a wrong purchase might cost them money. Knowing they can send it back for free takes that fear away.
- **Complexity:** S

### 10. Care & Use Guide (`care-guide`, prefix `CAR`)
- **Evidence (2 wins / 2 brands):** HOF-314 product cleaning guide on the product page (**+6.2%**) · (no key, Supplements) how to take it: intake and dosage on product pages.
- **What it does:** a compact guide in 3–5 numbered steps with icons ("1 Rinse warm · 2 No dishwasher · 3 Dry fully"), or a "How to use" timing row ("Morning · 1 scoop · 300 ml water"). It can be collapsed into a single "How to use & care" toggle. The content comes per product from a metafield, with the widget steps as the fallback.
- **Where:** product page below the description or below Add to cart. Data: settings, `proven.care` metafield (JSON list of steps).
- **Settings:** title ("How to use & care"), mode (steps / dosage row), steps (icon, title, text) up to 5, start collapsed, show step numbers, colours.
- **Why it works:** knowing the product is easy to use and lasts a long time if cared for makes the price feel worth it.
- **Complexity:** S

### 11. Results Timeline (`results-timeline`, prefix `TML`)
- **Evidence (3 wins / 3 brands):** AG1-5 "Your first 30 days" timeline with the changes to expect (**+1.0%**) · LIV-88 reworked cleanse timeline (**+1.8%**) · BBX-7 "journey" section showing the order and end result of a modular product set.
- **What it does:** a vertical (mobile) or horizontal (desktop) timeline of 3–5 milestones, each with a time label, short title and line ("Day 1 · Feel the difference", "Week 2 · More energy", "Day 30 · A new habit"). An optional final card links to the matching product or bundle.
- **Where:** product page below the description; landing pages. Data: settings, optional `proven.timeline` metafield.
- **Settings:** heading ("Your first 30 days"), milestones (label, title, text, optional image) up to 5, orientation (auto / vertical / horizontal), small print ("Individual results vary"), colours.
- **Why it works:** showing what will happen and when sets clear expectations. Shoppers can picture the result, so they commit more easily.
- **Complexity:** S

### 12. What's in the Box (`whats-inside`, prefix `BOX`)
- **Evidence (6 wins / 4 brands):** BLA-428 explain each massage-gun head included (**+10.4%**) · LIV-214 describe the contents of a bundle (**+4.2%**) · SNO-2004 show bundle contents in the cart (**+1.1%**) · VET-148 updated "what's included" picture on the product page · VET-350 opened box with contents on product cards · VET-412 sample report preview on the product page.
- **What it does:** a tidy grid of included items, each with a thumbnail, name, quantity and one line on what it's for ("4 × massage heads: ball for large muscles…"). There is an optional "flat-lay" hero image of everything together and an optional "Preview" link to a sample (PDF or image) in a lightbox.
- **Where:** product page below the buy box or description. Data: settings, `proven.inside` metafield (JSON list).
- **Settings:** heading ("What's in the box"), hero image, items (image, name, quantity, purpose) up to 8, layout (grid / list), sample preview label and file/image, colours.
- **Why it works:** seeing exactly what you get makes the product concrete, and a full box feels like more value for the money.
- **Complexity:** S

### 13. Option Guide (`option-guide`, prefix `OPT`)
- **Evidence (4 wins / 4 brands):** LIV-247 clearer button text for each quantity option (**+7.1%**) · BLA-335 highlight the different hardness options instead of the trial (**+5.0%**) · AG1-368 "why choose this option" lines on the one-time vs subscription cards · VET-485 "how often do I need it?" help under the quantity selector.
- **What it does:** under the variant picker, a short "Best for…" note for the **currently selected option** that updates when the shopper switches ("Medium: best for side sleepers who like firm support"). An optional "Help me choose" toggle lists every option with its note. It listens to the theme's variant changes (`variant:change` / URL `?variant=`).
- **Where:** product page directly below the variant picker or quantity selector. Data: product variants and options; notes keyed by option value in settings or `proven.options` metafield.
- **Settings:** option name to describe ("Firmness"), note per option value (Soft: "Best for…"), "Help me choose" label, show all options list, icon, colours.
- **Why it works:** choosing between options is hard when they only differ by name. A one-line "best for" lets shoppers pick themselves instead of guessing, so they buy instead of leaving.
- **Complexity:** M

### 14. Spec Meters (`spec-meters`, prefix `MTR`)
- **Evidence (4 wins / 3 brands):** OCE-297 show the support level of sports bras on the product page (**+5.9%**) · OCE-777 the same support level on collection and home pages · BBX-14 core facts (piece count, size, format) in the first view (**+2.9%**) · SCH-1466 highlight absorbency level.
- **What it does:** 1–4 labelled meters, dots or bars on a 5-step scale ("Support ●●●●○ Strong", "Absorbency ●●●○○", "Warmth ●●○○○"), plus optional key-fact chips ("1,240 pieces · 38 × 22 cm"). Values come per product from a metafield, so one widget serves the whole catalogue. Different from the Fit Confidence Meter, which is a single fit scale.
- **Where:** product page under the title or price, or below the variant picker. Data: `proven.specs` metafield (JSON), settings as default labels.
- **Settings:** meters (label, value 1–5, low/high end labels) up to 4, style (dots / bar / segments), key-fact chips, compact mode, colours.
- **Why it works:** a quick visual scale answers "is this the right one for me?" at a glance, without reading the full description.
- **Complexity:** S

### 15. Use-Case Switcher (`scenario-switcher`, prefix `SCN`)
- **Evidence (5 tests / 2 brands, 4 wins on one brand):** BLA-355 improved sleep-position slider on the pillow page (**+5.4%**) · BLA-249 badge showing the correct posture on each position (**+1.1%**) · BLA-191 image of the correct spine position · BLA-154 better placement of the sleep-positions section. Caveat: OCE-95 "fit on different body types" images in the gallery (−1.3%, segment winner only).
- **What it does:** a row of tabs or chips for situations ("Side sleeper · Back sleeper · Stomach sleeper", or "Running · Yoga · Everyday"). Each one swaps in an image and 2–3 lines on how the product helps in that case, with an optional "recommended" badge on the image.
- **Where:** product page below the buy box or description. Data: settings (scenarios); optional link from a scenario to a variant.
- **Settings:** heading ("How do you sleep?"), scenarios (label, icon, image, text, badge text) up to 5, layout (tabs / swipe slider), autoplay off/on, colours.
- **Why it works:** shoppers look for their own situation. Showing it directly proves the product solves their problem.
- **Complexity:** M

### 16. Compatibility Checker (`compatibility-check`, prefix `CHK`)
- **Evidence (3 wins / 1 brand):** TON-94 compatibility promises in the first view of the product page (**+5.7%**) · TON-1 highlight compatibility on collection pages (**+1.8%**) · TON-646 "why this fits your printer" note near Add to cart.
- **What it does:** a "Does it fit my …?" box with a search field. The shopper types their model ("HP 305") and gets an instant ✓ "Yes, fits your HP DeskJet 2720" or ✗ with a link to the right product. Under it is a short "Why it fits" line and the list of supported models (collapsed). The model list comes per product (metafield or tags `fits:...`).
- **Where:** product page near Add to cart. Data: `proven.fits` metafield or product tags; settings for texts. No AJAX needed (optional `/search/suggest.json` for the "find the right one" link).
- **Settings:** label ("Check if it fits your device"), placeholder ("e.g. HP 305"), yes/no messages, "Why it fits" text, show the model list, link for "not listed", colours.
- **Why it works:** for accessories and refills, the biggest fear is buying something that doesn't fit. A clear yes removes that fear.
- **Complexity:** M
- Single-brand evidence, but it applies to any store selling accessories, parts, cases or refills.

### 17. Info Tooltips (`info-tooltips`, prefix `TIP`)
- **Evidence (3 wins / 3 brands, no lift):** TON-479 short explainer tooltips for badges such as compatible, guarantee, delivery, returns · (no key, Apparel basics) product page with tooltips · TOU-123 an explanation of why contact details are needed, shown at the input.
- **What it does:** a row of 2–5 short terms with an ⓘ ("Compatible ⓘ · 3-year guarantee ⓘ · Ships today ⓘ"). Tapping or hovering opens a small popover with a 1–2 sentence answer. Keyboard and screen-reader friendly.
- **Where:** product page under the price or Add to cart; also above collection grids. Data: settings only.
- **Settings:** items (label, icon, explanation) up to 5, trigger (tap / hover + tap), layout (inline row / stacked), colours.
- **Why it works:** shoppers get the answer exactly where the question comes up, without leaving the page to search for it.
- **Complexity:** S

### 18. Pick-up in Store (`pickup-highlight`, prefix `PIK`)
- **Evidence (3 wins / 1 brand):** JUM-335 make store pick-up more prominent in the buy box (**+6.5%**) · JUM-923 integrate quick collect in the buy box (**+5.4%**) · JUM-596 make switching to store pick-up easier in the cart.
- **What it does:** for the selected variant, a clear card: "✓ Pick up today at Berlin Mitte, free · Ready in 2 hours", with a "Check other stores" link that opens a list of stores and their availability. It updates on variant change and hides when no store offers pick-up.
- **Where:** product page directly below Add to cart; cart page (store note). Data: `variant.pickup` from `store_availabilities` (extra context).
- **Settings:** headline template ("Pick up today at {store}, free"), unavailable text, "Ready in {time}" on/off, show store list, icon, colours.
- **Why it works:** "free and today" beats waiting days for delivery. Shoppers near a store buy right away.
- **Complexity:** M
- Only for merchants with Shopify local pick-up enabled.

### 19. Add-to-Cart Cheer (`atc-cheer`, prefix `YAY`)
- **Evidence (5 wins / 5 brands):** HOF-246 a personal cheering message in the cart (**+3.5%**) · LUC-44 better add-to-cart notification (**+1.9%**) · SNO-222 congratulation under the button with a short delay before the cart opens (**+1.8%**) · GIE-281 cheering message above the button after clicking (the copy was the only difference) · KIC-93 playful "dunk" animation when adding to cart.
- **What it does:** listens for a successful add to cart (fetch/XHR to `/cart/add`) and shows a short celebration next to the button: a green pill "Great choice! It's on its way to you soon", with a subtle confetti or bounce animation. It stays until the next interaction. It can delay the theme's cart drawer by 0–1.5 s so the message is seen.
- **Where:** app embed or product-page block (self-positions above or below the theme's Add to cart button). Data: listens to cart events; product title for `{product}`.
- **Settings:** messages (rotating list: "Great choice!", "{product} is in your bag"), animation (none / confetti / bounce / check), position (above / below button), delay cart drawer (ms), respect reduced motion, colours.
- **Why it works:** a small "well done" right after the click confirms the decision, so fewer shoppers second-guess it and remove the item.
- **Complexity:** M

---

## Create urgency

### 20. Limited Edition Label (`limited-edition`, prefix `LTD`)
- **Evidence (3 wins / 2 brands):** SNO-606 highlight limited-edition products on the product page (**+0.9%**) · SNO-763 show limited colours in their own "Limited edition" area · BBX-434 honest "last chance" note near price and Add to cart (**+3.0%**).
- **What it does:** a ribbon-style label with copy that appears only on products tagged (for example `limited`, `last-chance`). Examples: "Limited edition · Once it's gone, it's gone" or "Last chance: this set is being retired". It has an optional mini-row "Other limited pieces" (products from a chosen collection via `/collections/<handle>/products.json`).
- **Where:** product page under the title or above Add to cart; collection pages. Data: product tags (extra context), optional collection.
- **Settings:** trigger tag(s), label ("Limited edition"), line ("Once it's gone, it's gone"), variant for last-chance tag ("Last chance"), show "Other limited pieces" row and collection, style (ribbon / pill / banner), colours.
- **Why it works:** a product that won't come back is worth buying now. It is honest scarcity based on how the merchant tags the product, not a fake counter.
- **Complexity:** S

### 21. Recent Purchases Counter (`purchase-counter`, prefix `SLD`)
- **Evidence (6 wins / 2 brands):** SNO-1158 number of pre-orders on the product page (**+6.7%**) · SNO-1157 same, women's range (**+6.4%**) · SNO-53 "more than X sold" badge (**+2.5%**, desktop) · SNO-187 "X people bought this" retest on mobile · NAE-58 "bought X times in the last 30 days" with thresholds (**+1.3%**) · SNO-829 "bought X times in 24 h" (**+0.9%**, segment winner).
- **Caveat:** SNO-1159 (−5.5%), SNO-818 (−1.3%), SNO-1038 (−1.9%). Use real numbers, round them **down** to thresholds, and show nothing below a minimum.
- **What it does:** "🔥 1,000+ bought in the last 30 days" under the price. The number is a per-product value the merchant sets (metafield), rounded down to thresholds (50+, 100+, 500+, 1,000+). The pre-order mode reads "250+ already pre-ordered". It is different from the Bestseller Badge: a number, not a label, and no live-viewer simulation.
- **Where:** product page under the price or near Add to cart. Data: `proven.sold` metafield (number) or tag `sold:1200`; settings for thresholds.
- **Settings:** message ("{count} bought in the last 30 days"), pre-order message ("{count} already pre-ordered"), thresholds (50, 100, 250, 500, 1000), minimum to show (50), icon, colours.
- **Why it works:** when many others bought something, it must be good. A real, rounded number gives that signal without overselling.
- **Complexity:** S

### 22. Cart Reservation Timer (`cart-timer`, prefix `HLD`)
- **Evidence (10 wins / 9 brands):** LUA-51 scarcity message in the cart (**+5.7%**) · OCE-97 urgency message in the cart (**+3.9%**) · LUA-185 "in high demand" nudge for returning visitors and in the cart (**+3.2%**) · HOF-377 "items in your cart aren't reserved" (**+3.1%**) · RYZ-25 no-reservation notice in the cart (**+2.0%**) · TWE-59 reservation timer bar at the top of the cart · VET-51 reservation timer in the cart · SCH-10 urgency message in the cart · BLA-113 scarcity message in the cart · CHR-21 no-reservation nudge in the cart.
- **What it does:** the **cart-page** counterpart of the Low-Stock Nudge. It has two modes. **Timer**: "Your items are reserved for 09:59", a countdown that starts when the cart first gets an item (stored in localStorage) and changes to "Complete your order soon, items aren't reserved" at zero. **Note**: no timer, just "Popular items in your cart sell out fast. Items aren't reserved." Hidden when the cart is empty (`/cart.js`).
- **Where:** cart page above the line items or above the checkout button. Data: `/cart.js` (item count, cart token for the timer key).
- **Settings:** mode (timer / note), minutes (10), timer text ("Your cart is reserved for {time}"), expired text, note text, icon (clock / fire), style (bar / inline), colours.
- **Why it works:** a gentle reminder that items can sell out moves shoppers to finish now instead of "later", which often never comes.
- **Complexity:** S
- The proof pipeline counts these tests for stock-urgency today; keep both, but tag cart tests for this section.

### 23. Sale Shortcut Tiles (`sale-tiles`, prefix `OFF`)
- **Evidence (2 wins / 2 brands):** SNO-229 Black Friday section on home and collection pages linking straight to the 10% / 30% / 50% deals (**+10.6%**) · OCE-627 clickable deal entries by discount level during the sale.
- **What it does:** a row of 3–4 big tiles: "Up to 30% off", "Up to 50% off", "Up to 70% off", "Under €25". Each links to a collection or filtered URL, with an optional live product count (`/collections/<handle>/products.json`) and a sale colour. It auto-hides after an end date.
- **Where:** home page below the hero; top of the sale collection. Data: settings (tiles and links), optional collection counts.
- **Settings:** heading ("Shop the sale by discount"), tiles (label, sub-label, link/collection, colour) up to 4, show product counts, end date (hide after), layout (row / 2×2), colours.
- **Why it works:** sale shoppers want the biggest deals fast. Shortcuts by discount level take them there in one tap instead of digging through filters.
- **Complexity:** S

---

## Raise order value

### 24. Free Gift Progress (`free-gift-progress`, prefix `GFT`)
- **Evidence (6 wins / 4 brands):** SNO-495 bucket-hat gift in the cart (**+4.0%**) · SNO-649 free gifts in the cart during the sale (**+3.3%**) · SNO-702 gift voucher as a free gift in the cart (**+2.5%**) · LUA-282 better display of the free gift in the cart (**+2.0%**) · VET-62 progress bar to a free product at €70, with gift choice · (no key, Supplements) free gift in the cart.
- **What it does:** shows the gift with a picture and a progress bar: "Spend €18 more and get a free Bucket Hat (worth €25)". When the threshold is reached it says "Unlocked! Your free gift is in the cart" and **adds the gift variant** with `/cart/add.js` (with a line property `_gift`). If the cart falls below the threshold it removes the gift with `/cart/change.js`. Different from the Free Shipping Progress, which is about shipping. The price of the gift must be 0 through an automatic discount the merchant sets up; the block tells them how.
- **Where:** cart page above the checkout button; product page under Add to cart (teaser). Data: `/cart.js`, `/products/<handle>.js` (gift variant), `moneyFormat`.
- **Settings:** threshold (€70), gift product, choice of up to 3 gift variants (shopper picks), progress text ("Spend {amount} more for a free {gift}"), unlocked text, auto-add on/off, auto-remove on/off, show gift value ("worth €25"), colours.
- **Why it works:** getting something for free feels like a reward. Shoppers happily add one more item to unlock it, which grows the order.
- **Complexity:** L

### 25. Subscribe & Save Callout (`subscribe-save`, prefix `SUB`)
- **Evidence (6 wins / 4 brands):** SNO-846 show a subscription option at a discount on targeted product pages (**+3.6%**) · SEE-29 clearer subscription option (**+0.3%**) · VET-76 clearer subscription benefits and simpler choice · VET-214 upgrade-to-subscription in the cart · VET-218 subscription questions answered on the product page · AG1-368 "best for…" lines on subscription vs one-time cards.
- **What it does:** two option cards, "One-time purchase €29.90" and "Subscribe & save 15% €25.40 / delivery". Each has a "best for" line, 3 benefit ticks (Skip or cancel anytime · Free shipping · Never run out) and a delivery-frequency select. Choosing a card sets the `selling_plan` input in the theme's product form. The cart mode shows "Switch to subscription and save €4.50" on eligible lines and swaps the line with `/cart/change.js` (selling_plan).
- **Where:** product page above Add to cart; cart page. Data: product `selling_plan_groups` from `/products/<handle>.js`, selected variant price/allocations, `/cart.js`. Hidden when the product has no selling plans.
- **Settings:** default selection (subscription / one-time), card titles, "best for" lines ("Best for building a daily habit" / "Best if you want to try it first"), benefits list, show savings as % or amount, cart upgrade on/off and text, colours.
- **Why it works:** a clear saving plus "cancel anytime" makes subscribing feel like a good deal with no commitment. That raises the value of every customer.
- **Complexity:** L

### 26. Added-to-Cart Popup (`added-popup`, prefix `ADD`)
- **Evidence (6 wins / 5 brands):** TON-3 a centred cart popup with clear buttons instead of the cart drawer on desktop (**+11.6%**) · LUC-73 retest of the redesigned add-to-cart popup (**+11.5%**) · JUM-958 quantity selector right after adding (**+5.6%**) · SNO-1346 popup with two buttons and a cross-sell row after adding (**+2.1%**) · JUM-808 simpler add-to-cart overlay · ONU-569 add-to-cart popup from collection pages.
- **Caveat:** OCE-191 popup with cross-sells (−4.5%, segment winner) and TON-123 popup on the cart *icon* (−29.4%). Keep it simple, open only after an add, and keep cross-sells optional and small.
- **What it does:** after a successful add, a centred modal with "✓ Added to cart", the product image, title, variant and price, and a **quantity stepper** (updates via `/cart/change.js`). It has a cart subtotal, two buttons ("Checkout" primary, "Continue shopping" secondary) and an optional row of 2–3 one-tap add-ons from `/recommendations/products.json?intent=complementary`. It can replace or follow the theme's drawer.
- **Where:** app embed (self-mounting overlay), on product and collection pages. Data: cart events, `/cart.js`, `/recommendations/products.json`, `moneyFormat`.
- **Settings:** headline ("Added to your cart"), cheering line ("Good choice!"), show quantity stepper, show add-ons and count (0–3), primary button (Checkout / View cart), suppress theme drawer on/off, devices (desktop / mobile / both), colours.
- **Why it works:** a clear "it's in your cart, what next?" moment with one obvious next step cuts confusion. Shoppers move to checkout or add a second unit while their intent is high.
- **Complexity:** L

### 27. Shop the Look (`shop-the-look`, prefix `LOK`)
- **Evidence (4 wins / 2 brands):** SNO-1945 "Shop the look" as a secondary button below Add to cart (**+8.6%**) · SNO-1085 shop-the-look section on collection pages (**+2.9%**) · OCE-495 shop-the-look highlighting bundle products on bestseller pages (**+1.1%**) · OCE-136 lookbook section on the home page (**+0.1%**, segment winner).
- **Caveat:** SNO-1079 the same section on the home page (−1.8%). It works best on product and collection pages.
- **What it does:** a lifestyle photo with **hotspots** on each item. Tapping a hotspot shows a mini card (image, price, size select, "Add") that adds the product with `/cart/add.js`. A side list shows all items with "Add all to cart". The button mode is a secondary "Shop the look" button under Add to cart that opens the same view in a drawer. Different from Complete the Look, which is a product list without a photo.
- **Where:** product page (button mode below Add to cart), collection page, home page. Data: settings (image, hotspots with product handles), `/products/<handle>.js`.
- **Settings:** mode (section / button + drawer), image, hotspots (x %, y %, product) up to 6, heading ("Shop the look"), button label, "Add all" on/off, colours.
- **Why it works:** shoppers see the whole outfit or set styled together and can buy all of it in one go instead of hunting for each piece.
- **Complexity:** L

### 28. Cart Savings Summary (`cart-savings`, prefix `CSV`)
- **Evidence (4 wins / 4 brands):** RYZ-9 strike-through prices in the cart (**+7.9%**) · SEE-23 show the bulk discount in the cart (**+6.2%**) · MMI-9 show the savings in the cart · (no key, Apparel basics) clearer price display in the cart after the big sale.
- **What it does:** a green summary above the checkout button: "You're saving €23.50 on this order 🎉". It adds the compare-at savings (from `/products/<handle>.js` per line) and the cart discounts (`total_discount` from `/cart.js`). An optional breakdown lists "Sale prices −€15.00 · Code SUMMER −€8.50". Hidden when the savings are 0. Different from the Savings Highlight, which works on one product's price.
- **Where:** cart page above the checkout button. Data: `/cart.js`, `/products/<handle>.js` (compare_at_price), `moneyFormat`.
- **Settings:** message ("You're saving {amount} on this order"), show breakdown, include compare-at savings, minimum to show (€1), icon, colours.
- **Why it works:** seeing the total you save right before paying confirms you got a good deal. Shoppers feel smart and finish the order instead of having second thoughts.
- **Complexity:** M

### 29. Second-Item Offer (`second-item-offer`, prefix `DUO`)
- **Evidence (3 wins / 2 brands):** SEE-23 communicate the bulk discount in the cart (**+6.2%**) · SNO-1833 "get X% off a second product" on the product page (**+2.8%**) · SNO-2310 retest of the same on another range.
- **What it does:** on the product page, a callout "Buy 2, get 20% off the second one", with a "+ Add a second one" button that adds quantity 2 via `/cart/add.js`. In the cart it adds a nudge per eligible line: "Add 1 more and save €6". The discount itself is the merchant's automatic discount; the block only explains it.
- **Where:** product page below the price or above Add to cart; cart page. Data: selected variant price, `/cart.js`, `moneyFormat`.
- **Settings:** offer type (% off second item / buy X save Y), value (20 %), product-page text ("Get {value} off your second one"), cart nudge text ("Add 1 more and save {amount}"), apply to (all products / collection / tag), button label, colours.
- **Why it works:** a visible saving on the next unit makes "one more" feel like money saved, not money spent.
- **Complexity:** M
- It overlaps the Bundle & Save Picker in spirit, but it is an offer callout and cart nudge, not a quantity selector.

### 30. Promo Code Box (`promo-code-box`, prefix `COD`)
- **Evidence (4 wins / 3 brands):** LIV-187 discount code field open by default in the cart (**+2.1%**) · SCH-1276 active promotion and code shown prominently on the cart page, with copy and "Copied" confirmation · SCH-33 code field exposed on the cart page · POP-440 code field visible in the cart.
- **Caveat:** ASM-29 won by *collapsing or hiding* an empty code field. Show an **active campaign code**, never an empty field.
- **What it does:** a dashed "coupon" box: "SUMMER20 · 20% off everything until Sunday" with a **Copy** button ("Copied ✓" for 3 s), plus optional "Apply now". Apply now goes to `/discount/SUMMER20?redirect=<current page>` so Shopify applies it at checkout. An optional end date hides the box automatically.
- **Where:** cart page above the checkout button; product page below the price. Data: settings only.
- **Settings:** code, offer line ("20% off everything"), end date, Copy label / copied label, show "Apply now", style (dashed coupon / slim bar), colours.
- **Why it works:** shoppers who know a code exists, but not where to find it, leave to search for it. Handing it to them keeps them in the shop.
- **Complexity:** S

### 31. Discount Applied Banner (`discount-applied`, prefix `DSC`)
- **Evidence (3 wins / 3 brands):** SNO-452 success message and automatic apply when a partner discount link is used (**+14.3%**) · LUA-251 success message when a code from a link is applied (**+4.1%**) · VET-146 the same on desktop.
- **What it does:** when a visitor arrives through a discount link (`?discount=CODE` or `/discount/CODE`, which Shopify stores in the `discount_code` cookie), a top banner or toast confirms: "🎉 Your code SAVE15 is active. 15% off will be applied at checkout." It stays on every page for the session (dismissible) and can show again in the cart. It can apply a code from a custom URL parameter (`?code=`) with a hidden request to `/discount/CODE`.
- **Where:** app embed, top of every page (self-mounting); optional cart line. Data: URL, `discount_code` cookie, settings for per-code texts.
- **Settings:** message ("Your code {code} is active. {offer} at checkout."), per-code offer texts (code → "15% off"), style (top bar / toast), show on cart, extra URL parameter to watch, colours.
- **Why it works:** shoppers who clicked a promise want proof it worked. Confirming the discount removes doubt, so they shop with the reward in mind.
- **Complexity:** M

---

## Help shoppers find

### 32. Sold-Out Alternatives (`sold-out-alternatives`, prefix `ALT`)
- **Evidence (3 wins / 2 brands):** OCE-145 suggest similar products when the product is sold out (**+21.7%**) · OCE-161 show available options when the chosen size is sold out (**+5.6%**) · SNO-423 product suggestions on sold-out products (**+3.3%**).
- **What it does:** watches the selected variant. When it is unavailable, it shows "This one's sold out, but these are in stock" with 2–4 product cards (image, title, price, Add), right below the disabled button. Products come from `/recommendations/products.json?intent=related`, keeping only available products, or from a chosen collection. In size mode it first lists **other in-stock sizes and colours** of the same product. It hides itself again when the shopper picks an available variant.
- **Where:** product page directly below Add to cart. Data: product variants + selected variant, `/recommendations/products.json`, `/products/<handle>.js`.
- **Settings:** heading ("Sold out, but these are in stock"), source (related / collection), number of products (2–4), show same-product options first, quick add on/off, colours.
- **Why it works:** a sold-out page is a dead end. Offering a close, available alternative turns a lost visit into a sale.
- **Complexity:** M

### 33. Recently Viewed (`recently-viewed`, prefix `RCV`)
- **Evidence (2 wins / 2 brands):** LUA-157 "recently viewed" row (max 4) below the recommendations on product pages (**+7.1%**) · OCE-458 recently viewed on product pages (−0.5%, segment winner).
- **What it does:** records product handles in localStorage on every product view. It then shows the last 4–8 viewed products (excluding the current one) in a swipeable row with image, title, price and optional quick add, fetched via `/products/<handle>.js`. Hidden for first-time visitors. Has a "Clear" link.
- **Where:** product page below the recommendations; also cart, collection, home or 404. Data: localStorage, `/products/<handle>.js`.
- **Settings:** heading ("Recently viewed"), max products (4), layout (row / grid), quick add, show on (product / cart / collection / home), colours.
- **Why it works:** shoppers compare several products before deciding. Bringing back what they already liked saves them the search and closes the loop to a purchase.
- **Complexity:** M

### 34. Product Finder (`product-finder`, prefix `FND`)
- **Evidence (4 wins / 4 brands):** NAE-9 "What's your goal?" section moved right below the hero (**+8.4%**) · VET-348 entry points to a symptom-based product finder on home, menu and collection pages · TON-481 use-case chips ("fast delivery", "best value", "stock up") on collection pages · TOU-124 a quick self-assessment question in the guided flow.
- **What it does:** two modes. **Goal tiles**: one question with 3–6 big tiles ("Sleep better", "More energy", "Recovery"), each linking to a collection or product. **Quiz**: 2–4 questions with tap answers, then a result card with 1–3 recommended products (with Add, via `/products/<handle>.js`) and a "see all" link. Answers map to results in the settings (simple rule table). The last answer is kept in localStorage to welcome shoppers back to their result.
- **Where:** home page below the hero; top of collection pages; any landing page. Data: settings, `/products/<handle>.js`.
- **Settings:** mode (goal tiles / quiz), heading ("What's your goal?"), questions and answers (icon, label), result rules (answer combo → products/collection), result heading ("Your match"), quick add, colours.
- **Why it works:** many shoppers know their problem, not the product name. Starting from their goal leads them to the right product instead of an overwhelming catalogue.
- **Complexity:** L

### 35. Jump Menu (`jump-nav`, prefix `JMP`)
- **Evidence (2 wins / 2 brands, no lift):** VET-632 sticky anchor menu on product pages with all sections open, jumping to each one · TWE-42 "back to top" button on product pages.
- **What it does:** a slim sticky bar of chips ("Details · How to use · Reviews · FAQ") that appears after scrolling past the buy box and scrolls smoothly to sections. The targets are picked by heading text or CSS selectors in the settings, or found automatically from app blocks and `h2`s on the page. The active chip highlights while scrolling. An optional round **back-to-top** button appears after one screen of scrolling.
- **Where:** product page, any long page (self-mounting). Data: the page's DOM only.
- **Settings:** links (label + heading text or selector) or "auto from headings", show after (px), position (top / bottom on mobile), back-to-top on/off, hide on desktop, colours.
- **Why it works:** on long product pages shoppers lose their way. One tap to the answer they need, and back up to the button, keeps them moving toward buying.
- **Complexity:** M

### 36. Article Summary (`article-summary`, prefix `SUM`)
- **Evidence (2 wins / 2 brands):** BLA-328 a summary box at the top of blog articles (**+26.0%** more add-to-carts) · TON-200 a "find the right product" section at the bottom of info pages.
- **What it does:** at the top of a blog article, a "Key takeaways" box with 3–5 bullet points, an optional reading time, and a table of contents built from the article's headings (jump links). Optional "Products in this article" cards (2–3 products, Add via `/cart/add.js`) at the top or bottom. Takeaways and products can be set per article through an article metafield, with the widget as the fallback.
- **Where:** blog article template (top and/or bottom); info pages. Data: `article` (extra context: title, headings), `article.metafields.proven.summary`, `/products/<handle>.js`.
- **Settings:** title ("In short"), bullet points, show reading time, show table of contents, products (up to 3), product heading ("Shop the products from this article"), position (top / bottom / both), colours.
- **Why it works:** readers get the point in seconds and see the matching product right away. Content readers become shoppers.
- **Complexity:** M

### 37. Split Product Hero (`split-hero`, prefix `HRO`)
- **Evidence (4 wins / 2 brands):** LIV-106 split the home-page hero (**+5.9%**) · LIV-83 feature the main product line right under the hero (**+4.0%**) · HAP-4 split the hero into 2–3 product sections · HAP-185 model comparison in the header hero (e.g., model 3 vs 3+).
- **What it does:** a full-width section split into 2–3 panels. Each panel has its own image, headline, one-line "best for" text, price "from €29" (live from `/products/<handle>.js`) and a button straight to the product or collection. On mobile the panels stack or swipe.
- **Where:** home page directly below (or instead of) the theme's hero; top of collection pages. Data: settings, `/products/<handle>.js`, `moneyFormat`.
- **Settings:** panels (image, headline, text, product or collection, button label) 2–3, show "from" price, image height, text position, mobile layout (stack / swipe), colours.
- **Why it works:** instead of one generic banner, shoppers see the main choices at once and go straight to the one that fits them. Fewer clicks, faster decisions.
- **Complexity:** M

### 38. Exit-Intent Popup (`exit-intent`, prefix `EXI`)
- **Evidence (5 wins / 2 brands):** SNO-1801 popup with bestsellers when leaving product and collection pages (**+6.8%**) · SNO-722 later timing: 90 s instead of 45 s on all devices (**+4.0%**) · SNO-1799 bestseller popup on another range (**+2.6%**) · SNO-1796 the same on the home page (**+2.4%**, segment winner) · POP-719 60 s instead of 45 s on mobile.
- **Caveat:** HOF-337 won by *removing* a newsletter popup that showed on arrival (+3.9%). Never show it on arrival; once per session at most.
- **What it does:** a modal shown **once per session**. On desktop it opens when the mouse leaves toward the tab bar. On mobile it opens after a delay (default 60 s) or on a fast scroll up. The **bestsellers** content shows 3–4 products from a collection (`/collections/<handle>/products.json`) with Add buttons. The **offer** content shows a headline plus a code with Copy. It never shows on cart or checkout, or right after an add to cart.
- **Where:** app embed (self-mounting overlay), every page except cart. Data: `/collections/<handle>/products.json`, `moneyFormat`, sessionStorage.
- **Settings:** content (bestsellers / offer code), headline ("Wait! Our bestsellers"), collection, number of products (4), code and offer text, mobile delay (60 s), desktop exit trigger on/off, pages (product / collection / home), frequency (once per session / once per X days), colours.
- **Why it works:** a well-timed last look at the most-loved products gives shoppers who were about to leave a reason to stay.
- **Complexity:** M

---

## Summary table

| # | Handle | Name | Prefix | Goal | Page | Wins / brands | Best lift | Size |
|---|---|---|---|---|---|---|---|---|
| 1 | expert-pick | Expert Pick | EXP | Build trust | Product, home | 6 / 5 | +2.6% | S |
| 2 | press-logos | As Seen On Logos | PRS | Build trust | Home, product, any | 3 / 3 | +1.0% | S |
| 3 | certified-seals | Certified Quality Seals | SEA | Build trust | Product | 3 / 3 | +2.9% | S |
| 4 | store-rating | Store Rating Badge | RTG | Build trust | Product, sitewide (floating) | 4 / 4 | +9.4% | M |
| 5 | popularity-badge | Popularity Badge | POP | Build trust | Product, collection | 3 / 3 | +10.0% | S |
| 6 | customer-photos | Customer Photo Wall | UGC | Build trust | Product, collection, home | 4 / 3 | +1.4% | M |
| 7 | personal-welcome | Personal Welcome | HEY | Build trust | Sitewide | 2 / 1 | +2.6% | S |
| 8 | size-guide | Size Guide Drawer | SIZ | Remove doubt | Product | 6 / 5 | +15.0% | L |
| 9 | free-returns | Free Returns Note | RET | Remove doubt | Cart, product | 9 / 7 | +7.4% | S |
| 10 | care-guide | Care & Use Guide | CAR | Remove doubt | Product | 2 / 2 | +6.2% | S |
| 11 | results-timeline | Results Timeline | TML | Remove doubt | Product | 3 / 3 | +1.8% | S |
| 12 | whats-inside | What's in the Box | BOX | Remove doubt | Product | 6 / 4 | +10.4% | S |
| 13 | option-guide | Option Guide | OPT | Remove doubt | Product | 4 / 4 | +7.1% | M |
| 14 | spec-meters | Spec Meters | MTR | Remove doubt | Product | 4 / 3 | +5.9% | S |
| 15 | scenario-switcher | Use-Case Switcher | SCN | Remove doubt | Product | 5 / 2 | +5.4% | M |
| 16 | compatibility-check | Compatibility Checker | CHK | Remove doubt | Product | 3 / 1 | +5.7% | M |
| 17 | info-tooltips | Info Tooltips | TIP | Remove doubt | Product, collection | 3 / 3 | – | S |
| 18 | pickup-highlight | Pick-up in Store | PIK | Remove doubt | Product, cart | 3 / 1 | +6.5% | M |
| 19 | atc-cheer | Add-to-Cart Cheer | YAY | Remove doubt | Product (embed) | 5 / 5 | +3.5% | M |
| 20 | limited-edition | Limited Edition Label | LTD | Create urgency | Product, collection | 3 / 2 | +3.0% | S |
| 21 | purchase-counter | Recent Purchases Counter | SLD | Create urgency | Product | 6 / 2 | +6.7% | S |
| 22 | cart-timer | Cart Reservation Timer | HLD | Create urgency | Cart | 10 / 9 | +5.7% | S |
| 23 | sale-tiles | Sale Shortcut Tiles | OFF | Create urgency | Home, collection | 2 / 2 | +10.6% | S |
| 24 | free-gift-progress | Free Gift Progress | GFT | Raise order value | Cart, product | 6 / 4 | +4.0% | L |
| 25 | subscribe-save | Subscribe & Save Callout | SUB | Raise order value | Product, cart | 6 / 4 | +3.6% | L |
| 26 | added-popup | Added-to-Cart Popup | ADD | Raise order value | Product, collection (embed) | 6 / 5 | +11.6% | L |
| 27 | shop-the-look | Shop the Look | LOK | Raise order value | Product, collection, home | 4 / 2 | +8.6% | L |
| 28 | cart-savings | Cart Savings Summary | CSV | Raise order value | Cart | 4 / 4 | +7.9% | M |
| 29 | second-item-offer | Second-Item Offer | DUO | Raise order value | Product, cart | 3 / 2 | +6.2% | M |
| 30 | promo-code-box | Promo Code Box | COD | Raise order value | Cart, product | 4 / 3 | +2.1% | S |
| 31 | discount-applied | Discount Applied Banner | DSC | Raise order value | Sitewide (embed) | 3 / 3 | +14.3% | M |
| 32 | sold-out-alternatives | Sold-Out Alternatives | ALT | Help shoppers find | Product | 3 / 2 | +21.7% | M |
| 33 | recently-viewed | Recently Viewed | RCV | Help shoppers find | Product, any | 2 / 2 | +7.1% | M |
| 34 | product-finder | Product Finder | FND | Help shoppers find | Home, collection | 4 / 4 | +8.4% | L |
| 35 | jump-nav | Jump Menu | JMP | Help shoppers find | Product, any (embed) | 2 / 2 | – | M |
| 36 | article-summary | Article Summary | SUM | Help shoppers find | Blog article | 2 / 2 | +26.0% | M |
| 37 | split-hero | Split Product Hero | HRO | Help shoppers find | Home, collection | 4 / 2 | +5.9% | M |
| 38 | exit-intent | Exit-Intent Popup | EXI | Help shoppers find | Sitewide (embed) | 5 / 2 | +6.8% | M |

By goal: Build trust 7 · Remove doubt 12 · Create urgency 4 · Raise order value 8 · Help shoppers find 7. Sizes: 16 S · 16 M · 6 L.

All 38 prefixes are unique and clash with none of the 25 existing ones (BAR BEN BST BND CAT CMP CTL DLV FTR FIT FSB REV SAV STK TRS VID ACC GUA STY CNT QLT WHY PRM PPU TAB).

## Build plan: 6 batches for 6 builder agents

Each batch groups sections that share a technique, so one agent builds the shared helper once. The size points add up as S = 1, M = 2, L = 3.

| Batch | Theme | Sections | Points |
|---|---|---|---|
| **1. Badges & labels** | Small, mostly static blocks; settings + product tags/metafields | store-rating (M, floating mode), popularity-badge (S), purchase-counter (S), press-logos (S), certified-seals (S), limited-edition (S), pickup-highlight (M), sale-tiles (S) | 10 |
| **2. Content blocks** | Image + text layouts, per-product metafield content, popovers, lightbox | expert-pick (S), customer-photos (M), results-timeline (S), whats-inside (S), care-guide (S), article-summary (M), spec-meters (S), info-tooltips (S) | 10 |
| **3. Product-form helpers** | Variant-aware: the shared variant-change listener, writing into the theme's product form (variant, selling plan) | option-guide (M), scenario-switcher (M), compatibility-check (M), size-guide (L), subscribe-save (L) | 12 |
| **4. Cart money blocks** | `/cart.js` refresh and the cart-change listener, money formatting, `/cart/add.js` / `/cart/change.js` | free-gift-progress (L), cart-savings (M), cart-timer (S), promo-code-box (S), free-returns (S), second-item-offer (M) | 10 |
| **5. Overlays & event listeners** | Self-mounting app embeds: add-to-cart interception, exit detection, URL/cookie reading, sticky positioning | added-popup (L), atc-cheer (M), exit-intent (M), discount-applied (M), personal-welcome (S), jump-nav (M) | 12 |
| **6. Product discovery lists** | Product cards from AJAX (recommendations, collections, handles), quick add, hotspots | sold-out-alternatives (M), recently-viewed (M), shop-the-look (L), product-finder (L), split-hero (M) | 12 |

Notes for builders:
- Batches 4, 5 and 6 should share one **cart helper** (add, change, refresh theme cart, money format) and one **product card** component. Build them first in batch 6 and reuse them, or agree on a shared `ps-runtime.js` up front.
- Batch 5 owns the **add-to-cart event bus** (wrapping `fetch` for `/cart/add`). atc-cheer and added-popup must not both suppress the theme drawer, so give them one shared setting.
- Batch 3 owns the **variant-change listener** (theme `variant:change` events, `?variant=` URL changes, form `id` input changes). sold-out-alternatives in batch 6 needs it too.

## Regex rules for the proof pipeline

Same style as `SECTION_RULES` in `scripts/proof-data/build.py`: matched against the lower-cased test name; the excludes add to the shared `REMOVAL` pattern. They were run against all 839 winners, and each rule matches the evidence listed above with no stray tests. Three hand-cited tests have names the rules can't match, so they stay hand-assigned: HAP-184 (press-logos, certified-seals), AG1-368 (subscribe-save) and HAP-185 (split-hero only). purchase-counter and added-popup also match their losing tests (SNO-1159, SNO-818, OCE-191). That is intended: the negative lifts then show up honestly in the median.

```python
NEW_SECTION_RULES = {
    "expert-pick": r"expert (testimonial|tesimonial|section|modal)|expertsection|travel expert|authority recommendation|mitarbeiter-quote|staff (pick|quote)",
    "press-logos": r"aus dem tv|as seen (on|in)|media logos?|press (logos?|mentions)|known from",
    "certified-seals": r"t[üu]v|certificate|zertifikat|in-house lab|test ?winner|testsieger|certified",
    "store-rating": r"sticky reviews widget|company reviews|trusted ?shops (company )?reviews|social proof below the (cart|atc)",
    "popularity-badge": r"shop popularity|customers love|top badges|social proof badge on printer|share of users choosing",
    "customer-photos": r"\bugc\b|user.generated|review.?bilder|social proof element with images|look images|customer photos",
    "personal-welcome": r"greet users|first name|personali[sz]ed add.to.cart message",
    "size-guide": r"size kick|size guide|größe finden|meine größe|truefit|passform section|nicht sicher welche größe",
    "free-returns": r"free returns?|kostenlose?r? (versand (&|und) )?retoure|retouren|return costs|\d+ (day|tage) (testing|trial|probe)|probeputzen|free (rebooking|and non-binding)|non-binding|cancellation badge|delivery and return info",
    "care-guide": r"cleaning|pflege|care (guide|instructions)|intake|dosage|einnahme|how to (use|take)",
    "results-timeline": r"timeline|first \d+ days|journey.?section",
    "whats-inside": r"what.?s inside|was ist enthalten|contents|content (description|overview)|sample report|clarify .* heads",
    "option-guide": r"why choose each option|option cards|hardness configurations|clarify quantity selection|quantity guidance",
    "spec-meters": r"support (level|description)|bra support|absorbency|core.?information",
    "scenario-switcher": r"sleep positions?|spine position|position slider|body types",
    "compatibility-check": r"compatib|why it fits|fits your",
    "info-tooltips": r"tool ?tipps?|tooltips?|explaining section|explanation for",
    "pickup-highlight": r"pick.?up in store|abholung|abhol|quick collect|click (&|and) collect",
    "atc-cheer": r"cheering (beneath|underneath|nudges)|personalized cheering|dunk animation|add.to.cart (message|notification)",
    "limited-edition": r"limited edition|letzt?e chance|last chance",
    "purchase-counter": r"pre-?orders?|times bought|bought x times|produkte verkauft|personen haben|product order stats|people (bought|purchased)",
    "cart-timer": r"reservation timer|reserv(ed|ation)? (notice|nudge|message)|not reserved|no reservation|(urgency|scarcity) (message|messaging|nudging).*(cart|drawer)|(cart|drawer).*(urgency|scarcity)",
    "sale-tiles": r"discount.?section to hp|by discount level|discount level|black friday.?discount section",
    "free-gift-progress": r"free gifts?|gift goodie|free product|gift voucher as free gift|cart free gift",
    "subscribe-save": r"subs?cri|\babo\b|abo.?option",
    "added-popup": r"cart popup instead|atc pu?op.?ups?|atc pupups|add to cart overlay|cart pop.?up with|amount selector after atc",
    "shop-the-look": r"shop the look|lookbook(?! to)",
    "cart-savings": r"savings in cart|cart - add strike prices|price presentation in cart|bulk discount in cart",
    "second-item-offer": r"off a second product|bulk discount in cart|buy (one|1|2) get",
    "promo-code-box": r"discount code field|coupon code field|voucher field|promo message on cart|promo code",
    "discount-applied": r"success message.*(discount|code)|code (was )?applied|apply discount code|discount code has been activated",
    "sold-out-alternatives": r"sold.?out.*(alternative|suggestion)|(alternative|suggestion).*sold.?out|product suggestions if",
    "recently-viewed": r"recently viewed products",
    "product-finder": r"product ?finder|was ist dein ziel|use case filter chips|self-assessment question|quiz",
    "jump-nav": r"tab navigation|anchor navigation|back to top",
    "article-summary": r"summary for blog|blog summary|product funnel section|info pages",
    "split-hero": r"split hero|divide hero|feature .* under hero|differentiation in header hero",
    "exit-intent": r"exit.?intent",
}

# Add to SECTION_EXCLUDE (each also gets the shared REMOVAL pattern).
NEW_SECTION_EXCLUDE = {
    "compatibility-check": REMOVAL + r"|social proof",
    "promo-code-box": REMOVAL + r"|collapse and re-design discount code|hide discount code",
    "cart-timer": REMOVAL + r"|checkout",          # checkout timers can't be built as a block
    "free-returns": REMOVAL + r"|checkout",
    "added-popup": REMOVAL + r"|on cart icon",      # TON-123 lost −29%
    "shop-the-look": REMOVAL + r"|on homepage$",    # SNO-1079 lost on the home page
    "purchase-counter": REMOVAL + r"|1 year vs all-time",
    "certified-seals": REMOVAL,
    "press-logos": REMOVAL,
    "expert-pick": REMOVAL,
    "store-rating": REMOVAL,
    "popularity-badge": REMOVAL,
    "customer-photos": REMOVAL + r"|influencer",
    "personal-welcome": REMOVAL,
    "size-guide": REMOVAL,
    "care-guide": REMOVAL,
    "results-timeline": REMOVAL,
    "whats-inside": REMOVAL,
    "option-guide": REMOVAL,
    "spec-meters": REMOVAL,
    "scenario-switcher": REMOVAL,
    "info-tooltips": REMOVAL,
    "pickup-highlight": REMOVAL,
    "atc-cheer": REMOVAL,
    "limited-edition": REMOVAL,
    "sale-tiles": REMOVAL,
    "free-gift-progress": REMOVAL,
    "subscribe-save": REMOVAL,
    "cart-savings": REMOVAL,
    "second-item-offer": REMOVAL,
    "discount-applied": REMOVAL,
    "sold-out-alternatives": REMOVAL,
    "recently-viewed": REMOVAL,
    "product-finder": REMOVAL,
    "jump-nav": REMOVAL,
    "article-summary": REMOVAL,
    "split-hero": REMOVAL,
    "exit-intent": REMOVAL,
}
```

Pipeline notes:
- Some of these tests are matched today by **existing** rules, for example exit-intent tests under bestseller-badge, free gifts under free-shipping-bar, and cart urgency under stock-urgency. When the new rules go in, add excludes to the old rules so each test supports the section it really proves:
  - `bestseller-badge`: `|exit.?intent`
  - `free-shipping-bar`: `|free gifts?|gift goodie|free product`
  - `review-highlights`: `|company reviews|sticky reviews widget|social proof badge on printer`
  - `fit-confidence`: `|size kick|size guide`
  - `complete-the-look`: `|sold.?out|cart pop.?up`
- Clients that need an `industries.json` label before their tests count: all are present already (Schiesser, Giesswein, Popeia, Asmc, Getfitcherries, Motel a Miio, XbyX, Kickz…).
- Rows with no lift (archive winners) still count as wins, but they don't move the median.

## Ideas checked and dropped (no winning evidence, or blocked)

- **Pay-later explainer:** only BLA-84 (bundled with an express checkout change) and payment badges, which Secure Checkout Badges already covers. LUC-46 won by *removing* PayPal.
- **Newsletter / email sign-up popup:** HOF-337 (+3.9%) and SNO-1103 (+2.6%) won by **removing** sign-up popups and bars. The only positive test is SEE-19 (WhatsApp vs email inside an existing popup). Not proven.
- **Before/after slider, video testimonials, ingredient table, FAQ:** no separate winners. Ingredients and FAQ are already covered by Why It's Loved and Product Details Accordion, and video by Product Video Spotlight.
- **Cart one-click upsell:** mixed results. SEE-56 and SVD-80 won, but HOF-61 (+4.0%), RYZ-5 (+8.4%), VET-268 and ASM-27 won by **removing** cart upsells, and ONU-264 lost. Complete the Look already covers the add-on idea.
- **Member price teaser** (ASM-116), **order samples button** (NEW-62), **voice note** (SNO-1151, +1.7%): single tests with no lift or a weak lift; possible later.
- **Size preselect from cart** (SNO-458 +4.3%), **colour swatches, mobile gallery and navigation changes:** they change the theme's own picker, gallery or menu, so they are not allowed as blocks.
