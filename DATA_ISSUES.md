# Winning Tests – Data Issues to Revisit

Source: `Winning_Tests.xlsx` + `Winning_Tests_Tickets/` (analysed 2026-11-29).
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
