"""
Builds app/data/proof.json: the evidence behind every section in the library.

Reads the winning-test workbook (Winning_Tests.xlsx) and the exported Jira
tickets (Winning_Tests_Tickets/<Client>/<KEY>.doc), matches every winning test
to the sections it supports, and writes per-section stats plus a few example
tests and hypotheses. Client names never leave this script: tests are labelled
by industry (industries.json) and names are scrubbed from every text.

    python3 -m venv .venv && .venv/bin/pip install openpyxl pandas beautifulsoup4
    .venv/bin/python scripts/proof-data/build.py \
        "/path/to/Winning_Tests.xlsx" "/path/to/Winning_Tests_Tickets"
"""
import glob
import json
import math
import os
import re
import sys
from datetime import date

import openpyxl
import pandas as pd
from bs4 import BeautifulSoup

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "app", "data", "proof.json")

# Which test names support which section. A test can support several.
SECTION_RULES = {
    "stock-urgency": r"reserv|low stock|stock level|scarcity|urgency|countdown|timer|sold out|ausverkauft|only \d+ left",
    "fit-confidence": r"\bfit\b|true to size|passt|returned|retour|size (guide|table|kick|advice|recommend)|größe|sizing",
    "delivery-promise": r"deliver|lieferung|lieferzeit|dispatch|arrive|shipping information|shipping time|delivery time|expected delivery",
    "benefit-checklist": r"\busps?\b|benefit|advantage|vorteil|key features|unique selling",
    "review-highlights": r"review|trustpilot|rating|stars?\b|testimonial|social proof|bewertung|kundenstimmen",
    "savings-price": r"strike|discount|sav(e|ing)|price (presentation|display)|display of (discounted )?prices?|rabatt|absolute",
    "trust-badges": r"payment|paypal|trust|secure|siegel|badge|klarna",
    "comparison-table": r"comparison|compare|vergleich|\bvs\.?\b|versus",
    "announcement-bar": r"top banner|announcement|usp bar|header bar|topbar|top bar|trust-infused",
    "bestseller-badge": r"bestseller|best seller|lieblings|bandwagon|popular|favou?rite|liking|trending|most loved",
    "bundle-picker": r"bundle|quantity|menge|second product|x% off|volume|multipack|\d+\s?(er|x)\s?(set|pack)",
    "free-shipping-bar": r"free shipping|cheering|shipping cost|versandkosten|threshold|gratisversand|kostenlos",
    "video-spotlight": r"video",
    "category-cards": r"category (card|tile|overview|bubble)|story menu|collection card|kategorie|shop by",
    "feature-callouts": r"callout|hotspot|feature highlight|highlight (key|the|product)|clickable feature|icons? (for|with) feature",
    "complete-the-look": r"upsell|cross.?sell|recommend|reco-?container|also bought|complete the look|alternative product",
    "details-accordion": r"faq|frequently asked|question|dropdown|accordion|as tabs|details (dropdown|info)|read more|shorter product description|material (text|dropdown)|description box|bullet points?|product description",
    "guarantee-seal": r"guarantee|garantie|money.?back|risk.?free|warranty|gewährleistung",
    "sticky-atc": r"(add|show|display) sticky (atc|add.to.cart|buy ?box|button|cta)|sticky atc only after|buy ?box content on .*sticky|sticky (atc|add to cart) button on (pdp|cart)",
    "sale-countdown": r"countdown|timer|sales? event|urgency messag|limited.time|ends in|black friday|bfcm|black week|cyber",
}

# Tests a rule matches that don't support the section (e.g. removing one).
SECTION_EXCLUDE = {
    "sticky-atc": r"remove sticky|non.sticky",
}

PAGE_RULES = [
    ("Checkout", r"checkout|payment|paypal|form field|contact information"),
    ("Cart", r"cart|basket|warenkorb|mini.?cart"),
    ("Product page", r"pdp|product (detail )?page|buy ?box|atc|add.?to.?cart|size|variant|image gallery|thumbnail"),
    ("Collection page", r"plp|collection|category|listing|product (card|box|tile)"),
    ("Home page", r"homepage|home page|hero"),
    ("Navigation", r"navigation|menu|search|header"),
    ("Sitewide", r"sitewide|site-wide|banner|usp bar"),
]

# Which column of each client tab holds ARPU (control, variant, change).
# Most tabs have no header row; these were found by matching the triplets.
ARPU_COLUMN = {
    "Hofmann": 14, "Snocks": 18, "Luca_Faloni": 17, "Livefresh": 16, "Ryzon": 12,
    "Horizon": 17, "Nature_Elements": 14, "Twenty_Three": 15, "KoRo": 29,
    "TonerPartner": 16, "SVD": 13, "Luamaya": 7, "Jumbo": 15, "Bluebrixx": 17,
    "Seeberger": 15, "Onuia": 15, "OceansApart": 29, "Feelgrounds": 16,
}
ID_RE = re.compile(r"\b([A-Z][A-Z0-9]{1,4})[-_ ]?(\d{1,4})\b")


def num(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return None if isinstance(value, float) and math.isnan(value) else float(value)
    if isinstance(value, str):
        try:
            return float(value.replace("%", "").strip())
        except ValueError:
            return None
    return None


def test_key(text):
    match = ID_RE.search(str(text or ""))
    return f"{match.group(1)}-{int(match.group(2))}" if match else None


def arpu_lifts(workbook):
    lifts = {}
    for tab in workbook.sheetnames[2:]:
        for row in workbook[tab].iter_rows(values_only=True):
            if not any(row):
                continue
            key = test_key(" ".join(str(cell) for cell in row[:4] if cell))
            if not key:
                continue
            lift = None
            if tab in ARPU_COLUMN:
                col = ARPU_COLUMN[tab]
                a, b, c = (num(cell) for cell in row[col:col + 3])
                if a and b and c is not None and abs((b / a - 1) - c) < 0.003:
                    lift = c
            elif tab == "AG1":
                lift = num(row[3])
            elif tab == "Blackroll" and row[5]:
                found = re.search(r"ARPU:\s*([+-]?[\d.]+)%", str(row[5]))
                lift = float(found.group(1)) / 100 if found else None
            if lift is not None and key not in lifts:
                lifts[key] = lift
    return lifts


def read_tickets(folder):
    tickets = {}
    for path in glob.glob(os.path.join(folder, "*", "*.doc")):
        with open(path, encoding="utf-8-sig") as handle:
            soup = BeautifulSoup(handle.read(), "html.parser")
        fields = {}
        for label in soup.select("td.lbl"):
            value = label.find_next_sibling("td")
            fields[label.get_text(strip=True).rstrip(":")] = (
                value.get_text(" ", strip=True) if value else ""
            )
        fields["_title"] = soup.title.get_text() if soup.title else ""
        tickets[os.path.basename(path)[:-4]] = fields
    return tickets


def make_scrubber(clients):
    names = set()
    for client in clients:
        names.add(client)
        names.add(client.replace("_", " "))
    # Brand words that appear in test names but aren't the tab name.
    names.update(["BLACKROLL", "Ocean's Apart", "Oceans Apart", "Luca Faloni", "Betty Bossi",
                  "Nature Heart", "Nature Elements", "Twenty Three", "Toner Partner", "Live Fresh"])
    pattern = re.compile(r"\b(" + "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")\b'?s?", re.I)
    url = re.compile(r"https?://\S+|\b[\w-]+\.(com|de|ch|at|co\.uk|eu|nl)\b\S*", re.I)

    # Test keys (SNO-1221 …) and product-line names point at a client too.
    test_key = re.compile(r"\s*[(\[]?\b(re-?test|follow[- ]?up( test)?( of)?( winner)?|copy of)?\s*[A-Z]{2,5}[-_ ]?\d{1,4}\b[)\]]?", re.I)
    product_words = [
        (r"\baluguss\b", "cast-aluminium"), (r"\b(food|saft)kur\b", "cleanse"), (r"\bjuice clen?se\b", "juice cleanse"),
        (r"\bwurmtest\b", "test kit"), (r"\bwiederbeschichtungs?\b", "recoating"),
        (r"for recovery base[^,]*(, [^,]+)*", "for targeted products"), (r"\bfascia gun\b", "massage gun"),
        (r"\bfounders?\b", "founder"),
    ]

    def scrub(text):
        text = url.sub("the store", str(text or ""))
        text = pattern.sub("the brand", text)
        text = test_key.sub(" ", text)
        for word, generic in product_words:
            text = re.sub(word, generic, text, flags=re.I)
        text = re.sub(r"\(\s*\)|\[\s*\]", "", text)
        text = re.sub(r"_x000D_|\s+", " ", text)
        return text.strip()

    return scrub


JARGON = [
    (r"\bPDPs?\b", "product page"), (r"\bPLPs?\b", "collection page"), (r"\bATC\b", "add to cart"),
    (r"\bHP\b", "home page"), (r"\bLP\b", "landing page"), (r"\bCTA\b", "button"),
    (r"\bUSPs\b", "key benefits"), (r"\bUSP\b", "key benefit"), (r"\bTIC\s*-\s*", ""), (r"\bHDT\s*-\s*", ""),
]


def clean_title(name, scrub):
    name = re.sub(r"^\W*[A-Z]{2,5}[-_ ]?\d+\s*(\(\w+\))?\s*[|:_-]\s*", "", str(name))
    name = re.sub(r"^\s*\"|\"\s*$", "", name)
    name = scrub(name)
    for pattern, plain in JARGON:
        name = re.sub(pattern, plain, name)
    name = re.sub(r"^(product page|collection page|home page|cart|checkout|sitewide)\s*[-/:]\s*(.+)$", lambda m: f"{m.group(2)} ({m.group(1)})", name, flags=re.I)
    name = re.sub(r"\s{2,}", " ", name).strip(" -")
    return name[:1].upper() + name[1:]


def page_of(name):
    lowered = name.lower()
    for page, pattern in PAGE_RULES:
        if re.search(pattern, lowered):
            return page
    return "Sitewide"


def english_hypothesis(text):
    text = re.sub(r"\s+", " ", text or "").strip()
    if not re.match(r"(?i)^(if|when)\b", text) or not re.search(r"(?i)\bthen\b", text):
        return None
    # Hypotheses in German slip in with English keywords; keep English ones.
    if re.search(r"(?i)\b(wir|und|der|die|das|wenn|dann)\b", text):
        return None
    return text if len(text) <= 320 else text[:317].rsplit(" ", 1)[0] + "…"


def median(values):
    values = sorted(values)
    if not values:
        return None
    mid = len(values) // 2
    return values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2


def main(xlsx, tickets_folder):
    industries = json.load(open(os.path.join(HERE, "industries.json")))
    workbook = openpyxl.load_workbook(xlsx, data_only=True)
    lifts = arpu_lifts(workbook)
    tickets = read_tickets(tickets_folder)

    winners = pd.read_excel(xlsx, sheet_name="All Winners")
    notes = pd.read_excel(xlsx, sheet_name="Notes").dropna(subset=["Tests in source"])
    scrub = make_scrubber(winners["Client"].unique())
    tests = []
    for _, row in winners.iterrows():
        key = test_key(row["Test ID"])
        start = pd.to_datetime(row["Start Date"], errors="coerce")
        end = pd.to_datetime(row["End Date"], errors="coerce")
        # Truncated AG1 dates parse as 2002: unusable.
        if pd.notna(start) and start.year < 2015:
            start = pd.NaT
        days = (end - start).days if pd.notna(start) and pd.notna(end) else None
        ticket = tickets.get(key or "", {})
        if days is None and ticket.get("Start date (test)") and ticket.get("End date (test)"):
            s = pd.to_datetime(ticket["Start date (test)"], errors="coerce")
            e = pd.to_datetime(ticket["End date (test)"], errors="coerce")
            if pd.notna(s) and pd.notna(e) and (e - s).days > 0:
                start, days = s, (e - s).days
        result = str(row["Result"]).strip().lower()
        name = str(row["Test Name"])
        # Short AG1 names were cut off in the PDF: the ticket has the full one.
        if name.endswith("...") and ticket:
            name = re.sub(r"^\[[^\]]+\]\s*", "", ticket.get("_title", "")) or name
        tests.append({
            "key": key,
            "client": row["Client"],
            "industry": industries.get(row["Client"], "D2C brand"),
            "title": clean_title(name, scrub),
            "raw": name.lower(),
            "full": result == "winner",
            "result": "Winner" if result == "winner" else "Segment winner",
            "device": {"All Device": "All devices", "All Devices": "All devices"}.get(str(row["Device"]), str(row["Device"]) if str(row["Device"]) not in ("nan", "–") else "All devices"),
            "lift": lifts.get(key) if key else None,
            "year": int(start.year) if pd.notna(start) else None,
            "start": start.date().isoformat() if pd.notna(start) else None,
            "days": days if days and 0 < days < 400 else None,
            "hypothesis": english_hypothesis(scrub(ticket.get("Hypothesis", ""))),
        })

    recent_from = date(2025, 6, 1).isoformat()
    sections = {}
    for section_id, pattern in SECTION_RULES.items():
        exclude = SECTION_EXCLUDE.get(section_id)
        matched = [
            t for t in tests
            if re.search(pattern, t["raw"]) and not (exclude and re.search(exclude, t["raw"]))
        ]
        with_lift = [t for t in matched if t["lift"] is not None]
        positive = [t["lift"] for t in with_lift if t["lift"] > 0]
        examples = sorted(
            [t for t in with_lift if t["lift"] > 0 and t["full"]],
            key=lambda t: t["lift"], reverse=True,
        )
        # The strongest few, one per industry so the list shows breadth.
        picked, seen = [], set()
        for test in examples:
            if test["industry"] in seen:
                continue
            seen.add(test["industry"])
            picked.append(test)
            if len(picked) == 6:
                break
        hypotheses = []
        for test in sorted(matched, key=lambda t: t["lift"] or 0, reverse=True):
            if test["hypothesis"] and test["hypothesis"] not in hypotheses:
                hypotheses.append(test["hypothesis"])
            if len(hypotheses) == 3:
                break
        pages = {}
        for test in matched:
            page = page_of(test["raw"])
            pages[page] = pages.get(page, 0) + 1
        durations = [t["days"] for t in matched if t["days"]]
        sections[section_id] = {
            "wins": len(matched),
            "fullWins": sum(1 for t in matched if t["full"]),
            "brands": len({t["client"] for t in matched}),
            "industries": sorted({t["industry"] for t in matched}),
            "recentWins": sum(1 for t in matched if t["start"] and t["start"] >= recent_from),
            "measured": len(with_lift),
            "medianLift": round(median(positive), 4) if positive else None,
            "bestLift": round(max(positive), 4) if positive else None,
            "medianDays": int(median(durations)) if durations else None,
            "latest": max((t["start"] for t in matched if t["start"]), default=None),
            "pages": dict(sorted(pages.items(), key=lambda kv: -kv[1])),
            "liftSeries": sorted(round(t["lift"], 4) for t in with_lift),
            "examples": [
                {
                    "title": t["title"],
                    "industry": t["industry"],
                    "lift": round(t["lift"], 4),
                    "device": t["device"],
                    "days": t["days"],
                    "year": t["year"],
                }
                for t in picked
            ],
            "hypotheses": hypotheses,
        }

    measured = [t["lift"] for t in tests if t["lift"] is not None]
    summary = {
        "winningTests": len(tests),
        "brands": len({t["client"] for t in tests}),
        "industries": len({t["industry"] for t in tests}),
        "testsRun": int(notes["Tests in source"].sum()),
        "medianLift": round(median([l for l in measured if l > 0]), 4),
        "measured": len(measured),
        "since": min(t["year"] for t in tests if t["year"]),
        "generatedAt": date.today().isoformat(),
    }
    # Every winning test, anonymized, for the in-app test explorer.
    section_of = {}
    for section_id, pattern in SECTION_RULES.items():
        exclude = SECTION_EXCLUDE.get(section_id)
        for index, t in enumerate(tests):
            if re.search(pattern, t["raw"]) and not (exclude and re.search(exclude, t["raw"])):
                section_of.setdefault(index, []).append(section_id)
    explorer = [
        {
            "t": t["title"],
            "i": t["industry"],
            "l": round(t["lift"], 4) if t["lift"] is not None else None,
            "d": t["device"],
            "p": page_of(t["raw"]),
            "y": t["year"],
            "w": t["full"],
            "s": section_of.get(index, []),
        }
        for index, t in enumerate(tests)
    ]
    with open(os.path.join(os.path.dirname(OUT), "tests.json"), "w") as handle:
        json.dump(explorer, handle, ensure_ascii=False, separators=(",", ":"))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as handle:
        json.dump({"summary": summary, "sections": sections}, handle, indent=1, ensure_ascii=False)
    print(json.dumps(summary, indent=1))
    for section_id, data in sections.items():
        print(f"{section_id:20s} wins={data['wins']:3d} brands={data['brands']:2d} median={data['medianLift']} best={data['bestLift']} hyp={len(data['hypotheses'])}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
