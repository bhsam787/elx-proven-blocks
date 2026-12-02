# Winning Tests – Data Issues to Revisit

Source: `Winning_Tests.xlsx` (now `Winning_Tests 1.xlsx`) + `Winning_Tests_Tickets/` (analysed 2026-11-29). Section H covers `Winning_Tests_New.xlsx` (2026-12-02).
Tick items off as they are fixed.

## A. Missing tickets (37 winners have no Jira ticket)
- [ ] **16 Ryzon IDs not in Jira** (no RYZ project visible): RYZ-74, RYZ-68, RYZ-66, RYZ-67, RYZ-61, RYZ-51, RYZ-49, RYZ-50, RYZ-52, RYZ_40, RYZ_33, RYZ_25, RYZ_09, RYZ_05, RYZ_07, RYZ_02 – find where Ryzon tickets live (other Jira site / Airtable?).
- [ ] **JUM-9** "Develop new Jumbo Cart Page" – doesn't exist in Jira. The result PDF is named `COO-9 _ ...`, so the real key is probably **COO-9**.
- [ ] **20 rows with no ticket ID** – 16 Snocks, 1 Ryzon ("Sitewide - Add Animation for Search", sheet says `RYZ-63 (Desktop)`), 3 BettyBossi. Full list in `Winning_Tests_Tickets/NOT_INCLUDED.txt`.

## B. Dates
- [ ] **AG1 dates cut off** ("10/30/2...") – comes from the image-only `ag1.pdf`. AG1-2, AG1-4, AG1-5 and AG1-33 parse as the year 2002, which gives fake durations of up to 8,472 days. Use the test start/end dates in the Jira tickets instead.
- [ ] **AG1 test names cut off** ("add social proof below...") – take the full names from the tickets.
- [ ] **41 winners have no start/end date** – all 38 Blackroll and all 3 BettyBossi rows.
- [ ] **LIV-150** – the ticket's test end date (2023-07-25) is before its start date (2023-07-27).

## C. Metrics / lift
- [ ] **ARPU columns have no headers** in the client tabs (only Onuia has a header row). I mapped them by spotting control/variant/change column triplets. Check that mapping, especially Hofmann, Horizon, KoRo and SVD.
- [ ] **No ARPU lift found for 217 winners**:

  | Clients | Missing |
  |---|---|
  | Snocks | 41 |
  | Vetevo, Newshades, Tourlane, Happybrush, Nature_Heart, BettyBossi, Christ | all of their rows |
  | Blackroll | 21 |
  | OceansApart | 12 |
  | Others | a few each |

- [ ] **Vetevo has conversion rate only** in Book1. The ARPU figures from `vetevo.pdf` (column J) cover only 11 tests and disagree with Book1. Decide which source to trust.
- [ ] **Tourlane and Christ have no metrics at all** (values are NaN).
- [ ] **BettyBossi numbers are text in Swiss format** ("CHF8,57", "4,08%", "1.265.960"). Convert them to real numbers.
- [ ] **42 "winners" have negative ARPU**. Most are segment winners, or won on conversion rate rather than revenue. Check these full winners:

  | Client | Tests |
  |---|---|
  | Hofmann | HOF-287 |
  | Snocks | SNO-1159, SNO-1025, SNO-224, SNO-55 |
  | Blackroll | BLA-380 |
  | Luca Faloni | LUC-283, LUC-315 |
  | TonerPartner | TON-51, TON-93, **TON-123 (−29%)**, TON-283 |
  | Jumbo | JUM-223 |
  | Seeberger | SEE-102 |
  | OceansApart | OCE-95, OCE-263 |

## D. Result labels / classification
- [ ] **Result labels are inconsistent** – the same partial-win result is spelled 9 different ways ("segment winner (desktop)" vs "(desktop devices)", "Segment Winner", "Section Winner"…). Standardise to one list.
- [ ] **Device spellings are inconsistent** – "All Device" (AG1) vs "All Devices"; one AG1 row (AG1-403) has "–" as its device.
- [ ] **Win rate is overstated for some clients** – the Hofmann, Snocks and KoRo source data held only winners (100%), so their win rate can't be calculated.

## E. Duplicates / variants
- [ ] **Exact duplicates:**
  - ONU-261 and ONU-264 each appear twice (Onuia)
  - SNO-222 appears twice
- [ ] **Desktop/mobile split rows** (fine, but count them as one test when counting): SNO-722, VET-32, VET-62, VET-63, VET-173.
- [ ] **Variant suffixes** – NAT-65 / NAT-65 V2, OCE-3-1/-2/-4, OCE-249/-249-1, OCE-263/-263-1. Decide whether each counts as one test or several.

## F. Ticket hygiene
- [ ] **SNO-55** – Jira status is "Won't do", but the sheet says winner.
- [ ] **7 tickets "Ready to Launch", not Done** – AG1-368, AG1-401, AG1-402, AG1-403, TOU-124, TOU-581, TOU-611. Were they really tested?
- [ ] **12 Snocks tickets are type "Story", not "experiment"** – SNO-43, 45, 50, 51, 53, 59, 88, 90, 91, 175, 181, 187.
- [ ] **117 tickets have no (or almost no) hypothesis.**
- [ ] **108 tickets have no preview link**, so the testing tool (ABlyft or Kameleoon) is unknown.
- [ ] **Time tracking is blank or zero** – "Design Loop Counter" is empty in every ticket, and "PM Time Spent" is always 0.
- [ ] **Typos in the goal field** ("profit amrgin tracking", "profitmargin") – standardise them.

## G. Analysis caveats
- Page area and change type were guessed from keywords in the test names; 106 tests are "Other / unclear". These need tagging by hand to be reliable.
- Build effort (design + dev hours) is missing for many tickets, so the finding that effort doesn't affect lift is only rough.

## H. ABlyft winners workbook (`Winning_Tests_New.xlsx`, analysed 2026-12-02)

Scope (from its Notes sheet): ABlyft archived tests that ABlyft marks as a winner on the primary goal and that are **not** in `Winning_Tests_Tickets/` or the first workbook. 9 A/A tests are already excluded. The first workbook is now named `Winning_Tests 1.xlsx` at the root; `build.py` takes either name.

What's in it:
- **171 rows, 19 clients, all "winner".** Columns include ABlyft ID, participants, primary goal, primary uplift and confidence, control and variation revenue (revenue, participants, orders), RPV and AOV, revenue uplift, certainty and verdict, a Flag, and the Jira status.
- **No overlap with the first workbook** (0 shared keys).
- **It covers the whole `Winning_Tests_Tickets_Missing/` folder.** All 125 keyed tests in `index.csv` are in it, and the ticket-less tests in `NOT_INCLUDED.txt` part B are in it under their ABlyft names.
- **It adds 7 tests** nobody had before. Their Jira tickets return 404:
  - TT-1, TT-8, TT-10 and TT-19 (TT-1, TT-8 and TT-10 are removals);
  - LUA-314, LUA-316 and LUA-343.
- **The new totals are 846 winning tests** (was 839), 39 brands and 31 industries. The new client Newshades already had a label.

Issues:
- [ ] **Duplicate keys are separate ABlyft runs of one ticket:**
  - CHE-7: main and helper;
  - CHE-416: US, and AU/DE/CA/GB/NL;
  - CHE-437: 4 runs, with markets and helpers;
  - SCH-1407: main and helper.
  - The build counts each as **one** win and uses the **smallest** counted lift (conservative). For CHE-437 the lifts range from +0.6% to +28.5%.
- [ ] **29 rows have no Jira key** (`Test ID` is the ABlyft name):
  - 26 XbyX internal names (German);
  - 2 for 1komma5;
  - IH-CartDrawer-1 for Sivasdescalzo.
  - `build.py` gives them the English titles in `EXTRA_TITLES`.
  - Some XbyX names look like keys ("DE X032", "XX027", "XX077", "X031") but aren't Jira keys. They are matched by name, not as X03-2 and so on.
- [ ] **KOM-4 = 1k5-au-1.** It's the same 1komma5 landing-page test, in ABlyft and Jira. It counts once. 1K5-1 (form text) is a separate, ticket-less win.
- [ ] **Primary goals are mixed.** 103 are revenue, 13 purchase, and the rest are clicks, add-to-cart or leads. A test can win its click goal while revenue is flat or down. "Revenue Verdict": 110 winner, 38 inconclusive, 10 loser, 3 with no revenue goal (1komma5 lead goals).
- [ ] **The revenue columns show the variation with the best revenue uplift**, not always the variation that won the primary goal. That leans a little optimistic for multi-variation tests.
- [ ] **Implausible or low-confidence values:**
  - ASM-8: +319,903% on a click goal. Flagged as an artifact (ART).
  - GIE-512: +2,278,735%. ART.
  - LUC-12: +709,026%. ART.
  - SCH-45: +376.7%. ART.
  - XBX-51: +175%. ART.
  - LUA-28: +1,397% on revenue. ART.
  - ASM-5, ASM-2 and others are "winners" at 2–17% confidence. Flagged as low-confidence count goals (CNT).
  - 14 rows have primary confidence below 0.8.
- [ ] **XBX-20 won its goal, but revenue per visitor fell** from €205.63 to €166.36 (−19%). It's kept as a win with its negative lift, so the median stays honest. 11 counted wins in this workbook have a negative revenue lift (ASM-27 −12.7%, MMI-9 −7.6%, …).
- [ ] **40 rows have no start date:** 30 XbyX, 4 Twenty_Three, 3 Luamaya, 2 1komma5 and 1 Sivasdescalzo. The build falls back to the ticket dates where there's a ticket.
- [ ] **Date range:** 2022-12-08 to 2026-10-22.
- [ ] **Some test names are German** (XbyX "Test Name" column, a few Jira summaries). Every test that maps to a section now has plain-English copy in `plain_copy.json`. The remaining German titles are fixed too.

### Lift policy used by `build.py` (2026-12-02)

For each test, one "revenue lift":
1. **Revenue per visitor**, variation vs control, computed from the revenue columns as revenue ÷ participants. Its confidence is the workbook's "Revenue Certainty". This matches the workbook's "Revenue Uplift" for all 168 rows that have revenue data.
2. Otherwise, the **primary uplift**, but only when the primary goal is revenue, purchase or orders. Click, add-to-cart, lead and other goals never count as revenue lift.

The lift is **left out of the stats** in three cases:
- its confidence is below 0.8;
- |lift| > 60%;
- the workbook flags the test as a tracking artifact (ART).

The test still counts as a win. The ±60% cap applies to the first workbook too, and nothing there is above it (its maximum is +38%). Every left-out lift is listed with its reason in `proven-section/scripts/proof-data/lift_exclusions.csv`: 41 at the 2026-12-02 build. That file holds test keys and industries, not client names.

Result: **588 tests now have a lift** (was 465). The median positive lift is +3.0% (was +2.9%).
