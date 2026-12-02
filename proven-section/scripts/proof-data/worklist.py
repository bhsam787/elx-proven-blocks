"""
Lists the tests that still need plain copy in plain_copy.json, with the ticket
text you need to write it (see README.md). Nothing here reaches the app: the
output holds real client names and raw Jira text, so keep it out of the repo.

    .venv/bin/python scripts/proof-data/worklist.py \
        "/path/to/Winning_Tests.xlsx" "/path/to/Winning_Tests_Tickets" \
        "/path/to/Winning_Tests_Tickets_Missing" /tmp/worklist.json [--all] [--section ID]

By default only tests that map to a section and have no entry yet are listed.
--all lists every mapped test; --section limits the list to one section.
"""
import json
import re
import sys

import build


def ticket_text(ticket, field, limit):
    text = re.sub(r"\s+", " ", ticket.get(field, "") or "").strip()
    return text[:limit]


def main(xlsx, tickets, extra, out, everything=False, only=None):
    tests, _, _, scrub = build.collect(xlsx, tickets, extra, build.find_new_workbook(xlsx))
    build.apply_plain_copy(tests, scrub)
    rows = []
    for t in tests:
        sections = build.sections_of(t)
        if not sections or (only and only not in sections) or (t["plain"] and not everything):
            continue
        ticket = t["ticket"]
        rows.append({
            "id": t["id"],
            "client": t["client"],  # for reading the ticket only, never copy it
            "sections": sections,
            "lift": t["lift"],
            "name": t["raw"],
            "hypothesis": ticket_text(ticket, "Hypothesis", 700),
            "scenario": ticket_text(ticket, "Scenario", 500),
            "criteria": ticket_text(ticket, "Acceptance Criteria", 700),
        })
    rows.sort(key=lambda r: (-(r["lift"] or 0)))
    with open(out, "w") as handle:
        json.dump(rows, handle, ensure_ascii=False, indent=1)
    print(f"{len(rows)} tests written to {out}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    section = None
    if "--section" in sys.argv:
        section = sys.argv[sys.argv.index("--section") + 1]
        args.remove(section)
    main(*args[:4], everything="--all" in sys.argv, only=section)
