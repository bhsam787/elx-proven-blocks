# New section candidates

Analysis of 2026-12-02. Sources:
- the 340 winning tests in `Winning_Tests.xlsx` that match no section today;
- the 125 tickets in `Winning_Tests_Tickets_Missing/` (ABlyft archive winners), plus the 31 ticket-less XbyX and other rows listed in its `NOT_INCLUDED.txt`.

**Important:** the "Missing" winners are **not** in `Winning_Tests.xlsx`. That has two effects:
- the app's proof data doesn't count them yet;
- they have no lift numbers (ABlyft only marks them as winners).

"Lift" below therefore comes from the spreadsheet tests only.

## A. New sections worth building

| # | Section | Winners (new + old) | Typical lift | Key tickets | Notes |
|---|---|---|---|---|---|
| 1 | **Quality highlights**: one line or 2–4 small badges under the title or price ("100% organic cotton · Made in EU", "Cold-pressed") | 11 (4 + 7) | +3.4% (+2.3 … +8.3) | POP-403, SCH-1466, GIE-512, TWE-22, LIV-107, ONU-3, LIV-38, SNO-181, LIV-56, SNO-175, BLA-56 | Per-product text from a metafield, fallback from settings. Small block |
| 2 | **Why it's loved**: image + text rows (A+ style), "Why our … is so popular", ingredients, "who it's for" | 11 (5 + 6) | +4.7% (+1.4 … +7.8) | GIE-284, SCH-504, XbyX X032/XX006/XX027, HOF-222, SNO-59, SEE-30, OCE-66, SNO-1324, SNO-1326 | SCH-504: on mobile it won inside a dropdown, so offer a "collapsed" option |
| 3 | **Tabbed product slider**: Women/Men (or any) tabs over a product row with quick add | 8 (5 + 3) | +2.1% (+1.5 … +4.8) | GIE-391, GIE-277, GIE-442, POP-4, XBX-51, SNO-483, SNO-494, ONU-427 | Home page and collections. Quick add replaces the theme cards' missing quick-ATC (POP-4, XBX-51) |
| 4 | **Promo / sale banner**: a campaign banner for home and collections ("+121 new items up to 50% off") | 8 (4 + 4) | +4.1% (+0.8 … +5.3) | SCH-1458, SCH-1459, POP-786, GIE-372, OCE-42, SEE-247, LUC-277, SNO-813 | SCH-1459: red beat purple. Show what's new in the sale |
| 5 | **Price per portion / unit**: "€1.20 per portion", "€6 per pair" | 4 (1 + 3) | +3.6% (+1.1 … +12.9) | XBX-10, SNO-207, LIV-138, BLA-318 | Computed from price ÷ portions setting or metafield |
| 6 | **Popularity / authority badge**: "489k+ customers love us", "Recommended by experts" | 4 (3 + 1) | (new tests, no lift) | MMI-6, XBX-37, XbyX social-proof sections, SNO-187 | SNO-1159 (a pre-order counter) lost −5.5%: keep it a static claim, not a live counter |
| 7 | **Promo code box**: show the active code with Copy (product and cart page) | 4 (3 + 1) | +2.1% | SCH-1276, SCH-33, POP-440, LIV-187 | ASM-29 won by *hiding* the code field in the drawer: show an active campaign code, not an empty field |
| 8 | **Exit-intent popup** (app embed): bestsellers or code when leaving | 4 (1 + 3) | +4.0% (+2.6 … +6.8) | POP-719, SNO-722, SNO-1801, SNO-1799 | Delay matters (POP-719: 60 s beat 45 s on mobile) |
| 9 | **Add-to-cart cheer** (app embed): a short confirmation or celebration after adding | 4 (2 + 2) | +1.9% | GIE-281, KIC-93, LUC-44, SNO-1949 | |

## B. Adds proof to existing sections

| Section | New winners |
|---|---|
| Category cards (bubbles style = story menu) | SCH-45, SCH-876, POP-138, POP-439, GIE-317, GIE-351, CHE-370, BLA-92, POP-9, GIE-232, GIE-474, SCH-84, SCH-953. Strongest new cluster: a "story menu" proven layout for collection pages |
| Delivery promise | **SCH-1004** (concrete dates instead of "3–5 days"), POP-2, POP-6 |
| Benefit checklist | MOF-6, LUC-3, XBX-35, GIE-276, LUA-88, XbyX "USP boxes under ATC" ×2 |
| Trust badges | LUC-3, POP-2, SCH-196 (payment badges under the cart button) |
| Announcement bar | **ASM-8** (trust header bar), GIE-372, XbyX announcement bars ×3 |
| Free-shipping bar (cheering) | **MMI-3**, GIE-281, XbyX cart free gift |
| Savings price | MMI-9, SCH-333, ASM-115, SCH-1279 |
| Fit confidence | GIE-253, CHE-7 |
| Video spotlight | CHE-115, POP-637, SCH-818, CHE-416 |
| Stock urgency | SCH-24, SCH-10, Sivasdescalzo low-stock flag |
| Sale countdown | SCH-14 |
| Sticky add-to-cart | **CHE-10**, SCH-194 (smaller bar won) |
| Comparison table | GIE-507 |
| Details accordion | SCH-504, ASM-15 |
| Review highlights | CHE-269, XbyX social-proof sections |
| Bestseller badge | MMI-6, SCH-238 |
| Bundle picker | XbyX quantity selector ×3, XbyX sets upsell |
| Complete the look | XBX-20, XbyX cart cross-sells, XbyX shaker add-on |

## C. Not possible as a theme app block ("Quick wins" playbook material)

- **Navigation and menu:** ETU-1, POP-10, LUC-114, SCH-875, SCH-1022, SCH-1460, SCH-411, CHE-437
- **Checkout:** SCH-52, SCH-154, POP-320
- **Filters:** GIE-315, GIE-328, SCH-1275, LUA-28
- **Theme product cards:** GIE-280, MOF-4, MOF-18, ASM-5, CHE-270, SCH-86/1362/87, LUC-26, SCH-1080, SCH-363
- **Gallery layout:** SCH-201, LUC-12, POP-214, TWE-104, POP-5, ASM-9
- **Button colour:** CHE-272, MMI-4, VET-697
- **Removals:** KOM-4, FJN-38, ASM-2, ASM-27, MMI-5
- **Price tests:** POP-147, POP-518
- **Other theme changes:** ASM-28, SCH-198, SCH-280, SCH-1465, LUC-9, NEW-117
- **Small extras:** TWE-42 (back to top), ASM-116 (member price)

## Constraints

- **Liquid budget:** 82.5 KB of 100 KB is used, which leaves about 17 KB, room for roughly 4–5 more blocks. More than that needs the Liquid trim or a JS-rendered approach.
- **New clients need an industry label** in `scripts/proof-data/industries.json` before their tests can count:
  - Schiesser, Giesswein, Popeia, Asmc, Getfitcherries, Motel a Miio, XbyX, Mofakult, Etuui, Fitjeans, Kickz, 1komma5, Sivasdescalzo.
- **`build.py` change:** it has to read `Winning_Tests_Tickets_Missing/index.csv` as extra winners (no lift, no dates). Without that, none of section B's proof shows in the app.
