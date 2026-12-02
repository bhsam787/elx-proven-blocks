# Proof data

`build.py` turns Echologyx's winning tests into `app/data/proof.json` (stats, example tests and hypotheses per section) and `app/data/tests.json` (the Winning tests explorer).

```bash
cd proven-section
.venv/bin/python scripts/proof-data/build.py \
  "../Winning_Tests 1.xlsx" "../Winning_Tests_Tickets" \
  ["../Winning_Tests_Tickets_Missing"] ["../Winning_Tests_New.xlsx"]
```

Sources, merged by test key, with duplicates removed:

1. **The first workbook** (`Winning_Tests.xlsx` or `Winning_Tests 1.xlsx`; pass either). Lift is the revenue per visitor from the client tabs (`ARPU_COLUMN`).
2. **The ABlyft winners workbook** (`Winning_Tests_New*.xlsx`). It's found next to the first workbook automatically, or passed as the 4th argument. Several ABlyft runs of one ticket (markets, helper tests) count as one win, with the smallest counted lift. Ticket-less rows get their English title from `EXTRA_TITLES`.
3. **The ABlyft archive folder** (`Winning_Tests_Tickets_Missing/`: `index.csv`, `NOT_INCLUDED.txt` part B, tickets). It supplies tickets (dates, hypotheses) and any winner that isn't in the workbooks. Those winners have no lift.

### Lift policy

There is one "revenue lift" per test:
- **Revenue per visitor**, variation vs control. For the ABlyft workbook it is computed from the revenue columns (revenue ÷ participants) with "Revenue Certainty" as its confidence.
- **Otherwise the primary uplift**, but only when the primary goal is revenue, purchase or orders. Click, add-to-cart, lead and other goals never count.

A lift is left out of the stats, but the test still counts as a win, when:
- its confidence is below 0.8 (`MIN_CONFIDENCE`);
- |lift| > 60% (`MAX_LIFT`);
- the workbook flags it as a tracking artifact.

Every left-out lift and its reason goes to `lift_exclusions.csv`. Section medians use positive lifts only. Negative lifts still show in `liftSeries`.

## Files

| File | What it holds |
|---|---|
| `build.py` | Matching rules (`SECTION_RULES`, `SECTION_EXCLUDE`), relevance rules (`SECTION_CONCEPT`, `RELEVANT_TESTS`, `HIDE_FROM_EXAMPLES`), the scrubber and the output |
| `industries.json` | Client to industry label. Client names never reach the app |
| `plain_copy.json` | Plain-English title and hypothesis for every test that maps to a section |
| `worklist.py` | Lists tests that still need plain copy, with the ticket text you need to write it |
| `lift_exclusions.csv` | Written by the build: every lift left out of the stats and why (keys and industries, no client names) |

## How a test reaches a section page

1. **Match.** A test belongs to a section when its raw Jira name matches `SECTION_RULES[section]` and not `SECTION_EXCLUDE[section]`. Then `notFor` and `alsoFor` from `plain_copy.json`, and `RELEVANT_TESTS` in `build.py`, override the result. All section stats (wins, brands, lift) use this match.
2. **Show.** A matched test is shown to merchants (as an example or a hypothesis) only when:
   - its plain title doesn't start with "Removed / Hid …",
   - it isn't in `HIDE_FROM_EXAMPLES[section]`,
   - and its plain title or hypothesis matches `SECTION_CONCEPT[section]`. Tests in `RELEVANT_TESTS` or with `alsoFor` skip this check.
3. **Pick.** Examples are the strongest positive full winners, one per industry, up to 6. Hypotheses come from those examples first, then from the other shown tests by lift, up to 3. Only tests that have plain copy are quoted as hypotheses.

The app labels a section **"Early evidence · N tests"** when it has fewer than 3 wins or all of its wins come from one brand (`isEarlyEvidence` in `app/sections/proof.ts`). Nothing is hidden.

All 63 sections have rules: the original 25 plus the 38 from `NEW_SECTIONS.md`. Old rules exclude tests that the new, more specific sections own: exit-intent, free gifts, store reviews, size guides, sold-out alternatives and cart pop-ups.

## plain_copy.json

The key is the Jira key (`"SNO-1015"`). Tests without a ticket use `"name:<test name>"`, as `worklist.py` prints it.

```json
"SNO-1015": {
  "title": "Showed an \"only a few left\" message on low-stock products",
  "hypothesis": "When stock ran low, the product page said only a few were left, so shoppers didn't wait to decide. Revenue per visitor went up.",
  "notFor": ["sale-countdown"],
  "alsoFor": ["stock-urgency"]
}
```

- **title**: what changed, in plain words, up to about 80 characters. "Showed the expected delivery date on product pages".
- **hypothesis**: one or two short sentences, up to about 220 characters. Say what changed, why it helps shoppers, and the result. "We showed the delivery date right under the Add to cart button, so shoppers knew exactly when their order would arrive. More of them bought."
- **notFor** (optional): sections the keyword rules matched but the test isn't really proof of. For example a removal, or a different element that shares a word ("V1 vs V2" isn't a comparison table).
- **alsoFor** (optional): sections the rules missed.

Rules for the copy:

- Never use client, brand, product-line or person names, Jira keys, or third-party brand names. Say "an independent review service", not the service's name.
- No jargon: no PDP, PLP, ATC, CTA, USP, ARPU, CR, AOV, "sitewide", A/B/C, or "IF … THEN … BECAUSE". These are fine: product page, collection page, cart, side cart, checkout, home page, revenue per visitor, conversion rate.
- Translate German tickets.
- When the test is relevant, use the section's core word ("delivery", "reviews", "bundle", "video" …), so `SECTION_CONCEPT` matches.
- Write removals honestly ("Removed the payment icons …") and list every add-type section they match in `notFor`.

## Adding new sections

1. Add the section's rule to `SECTION_RULES`, `SECTION_EXCLUDE` (usually `REMOVAL + "|…"`) and `SECTION_CONCEPT` in `build.py`.
2. List the tests that need copy. The output contains real client names and raw ticket text, so keep it in a temp folder, never in the repo:

   ```bash
   .venv/bin/python scripts/proof-data/worklist.py "../Winning_Tests 1.xlsx" \
     "../Winning_Tests_Tickets" "../Winning_Tests_Tickets_Missing" /tmp/worklist.json \
     [--section new-section-id] [--all]
   ```

   Each row has the id, the client folder, the matched sections, the lift, and the ticket's hypothesis, scenario and acceptance criteria. When that isn't enough, read the full ticket at `Winning_Tests_Tickets[_Missing]/<client>/<KEY>.doc`. It's HTML, so strip the tags.
3. Add an entry to `plain_copy.json` for every row. Set `notFor` on weak matches.
4. Rebuild. The build warns about `plain_copy.json` ids that match no test.
5. Check the new section in `proof.json`: are its examples and hypotheses clearly about the idea? If not, fix it with `notFor`, `HIDE_FROM_EXAMPLES` or the concept regex.
6. Run the scrub check: grep `proof.json` and `tests.json` for every client folder name (with spaces and with underscores removed) and for the jargon above. Both should return 0 in examples and hypotheses. The page label "Sitewide" in `pages` is expected.

The summary numbers (winning tests, brands) must not change when you only edit copy.
