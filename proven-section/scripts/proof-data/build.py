"""
Builds app/data/proof.json: the evidence behind every section in the library.

Reads the winning-test workbook (Winning_Tests.xlsx) and the exported Jira
tickets (Winning_Tests_Tickets/<Client>/<KEY>.doc), matches every winning test
to the sections it supports, and writes per-section stats plus a few example
tests and hypotheses. Client names never leave this script: tests are labelled
by industry (industries.json) and names are scrubbed from every text.

Extra winners from the ABlyft archive (Winning_Tests_Tickets_Missing/:
index.csv + <Client>/<KEY>.doc, plus the ticket-less rows in section B of
NOT_INCLUDED.txt) count too. They are not in the workbook, so they have no
lift; their dates come from the tickets. The folder is the optional third
argument and defaults to the sibling of the tickets folder.

    python3 -m venv .venv && .venv/bin/pip install openpyxl pandas beautifulsoup4
    .venv/bin/python scripts/proof-data/build.py \
        "/path/to/Winning_Tests.xlsx" "/path/to/Winning_Tests_Tickets" \
        ["/path/to/Winning_Tests_Tickets_Missing"]
"""
import csv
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
    "stock-urgency": r"reserv|low stock|stock level|scarcity|urgency|countdown|timer|sold out|ausverkauft|only \d+ left|sell.?out risk",
    "fit-confidence": r"\bfit\b|truefit|true to size|passt|passform|returned|retour|size (guide|table|kick|advice|recommend)|größe|sizing",
    "delivery-promise": r"deliver|lieferung|lieferzeit|dispatch|arrive|shipping information|shipping time|delivery time|expected delivery",
    "benefit-checklist": r"\busps?\b|benefit|advantage|vorteil|key features|unique selling",
    "review-highlights": r"(?<!p)review|trustpilot|rating|stars?\b|testimonial|social proof|bewertung|kundenstimmen",
    "savings-price": r"strike|discount|sav(e|ing)|price (presentation|display)|display of (discounted )?prices?|rabatt|absolute",
    "trust-badges": r"payment|paypal|trust|secure|siegel|cancellation badge|(trust|payment|security|secure|safe|quality|guarantee|money.?back) ?(badge|seal|icon)s?|klarna",
    "comparison-table": r"comparison|compare|vergleich|\bvs\.?\b|versus",
    "announcement-bar": r"top banner|announcement|usp bar|header ?bar|topbar|top bar|trust-infused",
    "bestseller-badge": r"bestseller|best seller|lieblings|bandwagon|popular|favou?rite|liking|trending|most loved|highlight .*products with (a )?badge",
    "bundle-picker": r"bundle|quantity|menge|second product|x% off|volume|multipack|\d+\s?(er|x)\s?(set|pack)|matching sets|sets? upsell",
    "free-shipping-bar": r"free shipping|cheering|shipping cost|versandkosten|threshold|gratisversand|kostenlos|free gift",
    "video-spotlight": r"video",
    "category-cards": r"category (card|tile|overview|bubble|images?)|category (\(collection\) )?entry on|story (menu|icons?|category|highlights)|collection card|kategorie|shop by|sub ?categor(y|ies) with|image chips",
    "feature-callouts": r"call ?outs?\b|hotspot|feature highlight|highlight (key|the|product)|clickable feature|icons? (for|with) feature",
    "complete-the-look": r"upsell|cross.?sell|recommend|reco-?container|also bought|complete the look|alternative product|add.?on (product|button)",
    "details-accordion": r"faq|frequently asked|question|dropdown|accordion|as tabs|details (dropdown|info)|read more|shorter product description|material (text|dropdown)|description box|bullet points?|product description",
    "guarantee-seal": r"guarantee|garantie|money.?back|risk.?free|warranty|gewährleistung",
    "sticky-atc": r"(add|show|display) sticky (atc|add.to.cart|buy ?box|button|cta)|sticky atc only after|buy ?box content on .*sticky|sticky (atc|add to cart) button on (pdp|cart)|size of (the )?sticky (atc|add.to.cart)",
    "sale-countdown": r"countdown|timer|sales? event|urgency messag|limited.time|ends in|black friday|bfcm|black week|cyber",
    # New sections (see SECTION_CANDIDATES.md, part A).
    "quality-highlights": r"sub-?headline|subtitles? (for|on|to) (targeted )?(products|pdps?)|add subtitles|quality explanation|beneath the title|after every product title|to (the )?product title|change product title|kaltgepresst|aus bio|absorbency|made in (germany|the eu|eu)\b|value communication|product usps like",
    "why-loved": r"a\+ ?content|section with feature call ?outs|quality promise section|beschreibung mit icons|so beliebt|why (our|it'?s|customers)|ingredients|who it'?s for|how products combine|combine well",
    "product-tabs": r"(damen|women).?[-/]?.?(herren|men) toggle|gender (specific|selection|toggle)|add quick (atc|add)|bestselling products section|section with product categories and products|atc and variant switch on (plp|collection)",
    "promo-banner": r"sale banner|banners? sitewide|weeks banner|campaign banner|promo(tion)? banner|sales element|category banner|in-grid tile|breaking content|hero images? to .*(plp|collection)",
    "price-per-unit": r"price ?(per|/) ?(portion|pair|day|unit|serving|piece|kg|litre|liter|wear|use)|per portion|grundpreis|unit price|price difference between",
    # The 38 sections of NEW_SECTIONS.md (rules checked against every winner there).
    "expert-pick": r"expert (testimonial|tesimonial|section|modal)|expertsection|travel expert|authority recommendation|mitarbeiter-quote|staff (pick|quote)|recommended by experts",
    "press-logos": r"aus dem tv|as seen (on|in)|media logos?|press (logos?|mentions)|known from",
    "certified-seals": r"t[üu]v|certificate|zertifikat|in-house lab|test ?winner|testsieger|certified",
    "store-rating": r"sticky reviews widget|company reviews|trusted ?shops (company )?reviews|social proof below the (cart|atc)",
    "popularity-badge": r"shop popularity|customers love|top badges|social proof badge on printer|share of users choosing",
    "customer-photos": r"\bugc\b|user.generated|review.?bilder|social proof element with images|look images|customer photos",
    "personal-welcome": r"greet users|first name|personali[sz]ed add.to.cart message",
    "size-guide": r"size kick|size guide|größe finden|meine größe|truefit|passform section|nicht sicher welche größe|size finder|fit (tool|section)",
    "free-returns": r"free returns?|kostenlose?r? (versand (&|und) )?retoure|retouren|return costs|\d+ (day|tage) (testing|trial|probe)|probeputzen|free (rebooking|and non-binding)|non-binding|cancellation badge|delivery and return info",
    "care-guide": r"cleaning|pflege|care (guide|instructions)|intake|dosage|einnahme|how to (use|take)",
    "results-timeline": r"timeline|first \d+ days|journey.?section",
    "whats-inside": r"what.?s inside|what.?s included|was ist enthalten|contents|content (description|overview)|sample report|clarify .* heads",
    "option-guide": r"why choose each option|option cards|hardness configurations|clarify quantity selection|quantity guidance",
    "spec-meters": r"support (level|description)|bra support|absorbency|core.?information",
    "scenario-switcher": r"sleep positions?|spine position|position slider|body types",
    "compatibility-check": r"compatib|why it fits|fits your",
    "info-tooltips": r"tool ?tipps?|tooltips?|explaining section|explanation for",
    "pickup-highlight": r"pick.?up in store|abholung|abhol|quick collect|click (&|and) collect",
    "atc-cheer": r"cheering (beneath|underneath|nudges|message)|personalized cheering|dunk animation|add.to.cart (message|notification)",
    "limited-edition": r"limited edition|letzt?e chance|last chance",
    "purchase-counter": r"pre-?orders?|times bought|bought x times|produkte verkauft|personen haben|product order stats|people (bought|purchased)",
    "cart-timer": r"reservation timer|reserv(ed|ation)? (notice|nudge|message)|not reserved|no reservation|(urgency|scarcity) (message|messaging|nudging).*(cart|drawer)|(cart|drawer).*(urgency|scarcity)",
    "sale-tiles": r"discount.?section to hp|by discount level|discount level|black friday.?discount section",
    "free-gift-progress": r"free gifts?|gift goodie|free product|gift voucher as free gift|cart free gift",
    "subscribe-save": r"subs?cri|\babo\b|abo.?option",
    "added-popup": r"cart popup instead|atc pu?op.?ups?|atc pupups|add to cart overlay|cart pop.?up with|amount selector after atc",
    "shop-the-look": r"shop the look|lookbook(?! to)",
    "cart-savings": r"savings in (the )?cart|cart - add strike prices|price presentation in cart|bulk discount in cart",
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

# Tests a rule matches that don't support the section: removing or hiding the
# element (the sections add things), or a different element that shares a word.
REMOVAL = (r"^([^-:|]{0,25}[-:|] ?)?(remove[sd]?|removing|hide|hiding|reverse test)\b(?!.*\b(and|&) (add|show|display)\b)"
           r"|\bremove (the )?section\b")
SECTION_EXCLUDE = {
    "sticky-atc": r"remove sticky|non.sticky",
    "comparison-table": REMOVAL + r"|\d+\s*%?\s*vs\.?\s*\d+|model vs|discounted vs|menu",
    "stock-urgency": REMOVAL + r"|sold.out products",
    "benefit-checklist": REMOVAL,
    "review-highlights": REMOVAL,
    "savings-price": REMOVAL + r"|discount code|coupon|promo code",
    "trust-badges": REMOVAL + r"|checkout payment|payment (options by|step)|social proof",
    "announcement-bar": REMOVAL,
    "bestseller-badge": REMOVAL + r"|bestseller slider",
    "free-shipping-bar": REMOVAL,
    "video-spotlight": REMOVAL,
    "category-cards": REMOVAL + r"|mobile menu|navigation",
    "feature-callouts": REMOVAL,
    "complete-the-look": REMOVAL + r"|recommendation badge",
    "details-accordion": r"(hide|remove|ausblenden)\W+(the )?dropdowns?|dropdowns? (ausblenden|hidden)",
    "guarantee-seal": REMOVAL,
    "bundle-picker": REMOVAL + r"|quantity selector and atc in one row",
    "sale-countdown": REMOVAL,
    "quality-highlights": REMOVAL + r"|konfigurator|configurator|exchange subheadline|change product title",
    "why-loved": REMOVAL,
    "product-tabs": REMOVAL,
    "promo-banner": REMOVAL + r"|cookie|mega.?menu",
    "price-per-unit": REMOVAL,
    # New sections: removals never prove them, plus the losers NEW_SECTIONS.md names.
    "compatibility-check": REMOVAL + r"|social proof",
    "promo-code-box": REMOVAL + r"|collapse and re-design discount code|hide discount code",
    "cart-timer": REMOVAL + r"|checkout",          # checkout timers can't be built as a block
    "free-returns": REMOVAL + r"|checkout",
    "added-popup": REMOVAL + r"|on cart icon",
    "shop-the-look": REMOVAL + r"|on homepage$",
    "purchase-counter": REMOVAL + r"|1 year vs all-time",
    "customer-photos": REMOVAL + r"|influencer",
}
for _section in SECTION_RULES:
    SECTION_EXCLUDE.setdefault(_section, REMOVAL)
# Tests the new, more specific sections now own (NEW_SECTIONS.md, pipeline notes).
SECTION_EXCLUDE["bestseller-badge"] += r"|exit.?intent"
SECTION_EXCLUDE["free-shipping-bar"] += r"|free gifts?|gift goodie|free product"
SECTION_EXCLUDE["review-highlights"] += r"|company reviews|sticky reviews widget|social proof badge on printer"
SECTION_EXCLUDE["fit-confidence"] += r"|size kick|size guide"
SECTION_EXCLUDE["complete-the-look"] += r"|sold.?out|cart pop.?up"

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
# Tabs without a control/variation ARPU pair: the revenue-per-visitor uplift sits next to the conversion and
# order-value uplifts (ARPU = CR x AOV), which is how the column is recognised and checked (2026-12-24).
# Newshades: total ARPU uplift; Vetevo: only its newer rows have it (the older ones are conversion rate only).
UPLIFT_COLUMN = {"Newshades": 31, "Vetevo": 46}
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
            # These tabs start with the test name, which can name another test ("Follow-Up VET-386");
            # the "KEY | name" cell is the reliable one.
            if tab in UPLIFT_COLUMN and len(row) > 1 and re.match(r"^\s*[A-Z][A-Z0-9]{1,4}-\d+\s*\|", str(row[1] or "")):
                key = test_key(row[1])
            if not key:
                continue
            lift = None
            if tab in ARPU_COLUMN:
                col = ARPU_COLUMN[tab]
                a, b, c = (num(cell) for cell in row[col:col + 3])
                if a and b and c is not None and abs((b / a - 1) - c) < 0.003:
                    lift = c
            elif tab in UPLIFT_COLUMN:
                col = UPLIFT_COLUMN[tab]
                a, b, c = (num(cell) for cell in row[col:col + 3])
                if a is not None and b and c and abs((1 + b) * (1 + c) - 1 - a) < 0.0015:
                    lift = a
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


# Ticket-less ABlyft winners (NOT_INCLUDED.txt, part B) only have an internal,
# mostly German test name. These are the English titles the app shows; None
# skips a row (a duplicate of a ticket that is already counted).
EXTRA_TITLES = {
    "1K5-1 Heyflow A/B Test: Kontakteingabe Slide new Text": "New text on the contact step of the quote form",
    "1k5-au-1 Remove Navigation & Footer Items on targeted Landingpages": None,  # same test as KOM-4
    "IH-CartDrawer-1 | Low stock flag": "Show a low stock flag in the cart drawer",
    "DE XX077 | Cart free Gift": "Add a free gift to the cart",
    "DE_PDP_Kurspages_Buybox_oben": "Move the buy box to the top of program product pages",
    "CH_ALL_10%_Aktion_Elemente": "Show the 10% campaign elements on all pages",
    "X031 PDP Taste Swatches 2.0": "Redesign the flavour swatches on product pages",
    "DE_Starke_Mitte_Social_Proof_Section": "Add a social proof section to product pages",
    "XX027 | Kombinierbarkeit Fließtext": "Add a text section on how products combine well",
    "DE_PDP_nur_Programmseiten_USP_Icons_Boxen": "Show USP icon boxes on program product pages",
    "DE X032 | PDP Ingredients Overview": "Add an ingredients overview to product pages",
    "DE_Programmseiten_Social_Proof_Section": "Add a social proof section to program pages",
    "DE_PDP_Dropdown_ausblenden (PB + PP)": "Hide the dropdowns on product pages",
    "CH_PDP_Dropdown_ausblenden (PB + PP)": "Hide the dropdowns on product pages (second store)",
    "DE_Homepage_Banner_Verlinkung_Lass_Locker": "Change where the home page banner links to",
    "CH_Mengenselektor_neues_Design": "New design for the quantity selector",
    "DE_Programmseiten_USP_Boxen_unter_ATC": "Show USP boxes below the ATC button on program pages",
    "XX021_CH_Cart_Drawer_Individuelle_Cross_Sells": "Show personalised cross-sells in the cart drawer",
    "CH_Wunsch-Sets_Upsell_passende_Sets": "Upsell matching sets on product pages",
    "DE_Announcement_Bar_Klare_Aminos_Launch": "Announce a product launch in the announcement bar",
    "DE_CH_Announcement_bar": "Add an announcement bar",
    "XBYX_ANNOUNCEMENT_BAR_TEST_03": "Test new messages in the announcement bar",
    "DE_PLP_AMZ_Layout": "Marketplace-style layout on collection pages",
    "DE_Checkout_Telefonnummer": "Change the phone number field in checkout",
    "CH_PDP_Inhaltsstoffe_komprimiert_anzeigen": "Show the ingredients in a compact view on product pages",
    "DE_Darmzeit_Set_30TageGeld": "Add a 30-day money-back guarantee to a product set",
    "DE_A/B Test Shaker im Warenkorb hinzufügen Button": "Add-on button for a matching accessory in the cart",
    "DE_PDP_Einnahme&Dosierung_90/10_Check": "Show how to take it (intake and dosage) on product pages",
    "CH_PDP_Mengenselektor_Minus_statt_Spare": "Quantity selector: show the discount as a minus amount instead of \"save\" (second store)",
    "XX011_DE_CLP_Collection_Story_Highlights": "Add story highlights to collection pages",
    "DE_PDP_Mengenselektor_Minus_statt_Spare": "Quantity selector: show the discount as a minus amount instead of \"save\"",
    "XX006_DE_PDP_Für_Wen_Geeignet": "Add a \"who it's for\" section to product pages",
    "DE_Homepage_Banner_Energie_Geschmäcker": "Show the flavours in the home page banner",
}
# Some clients appear under two names across the sources.
CLIENT_ALIASES = {"Sivasdescalzo": "SVD"}


def read_extra_winners(folder):
    """Winners from the ABlyft archive: index.csv rows plus ticket-less rows."""
    rows = []
    index = os.path.join(folder, "index.csv")
    if os.path.exists(index):
        with open(index, encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                rows.append({"client": row["Client"].strip(), "key": test_key(row["Key"]),
                             "name": re.sub(r"\s+", " ", row["Summary"]).strip()})
    notes = os.path.join(folder, "NOT_INCLUDED.txt")
    if os.path.exists(notes):
        part = None
        for line in open(notes, encoding="utf-8-sig"):
            if re.match(r"^[A-Z]\)", line):
                part = line[0]
                continue
            cells = line.rstrip("\n").split("\t")
            if part != "B" or len(cells) < 2 or cells[0] == "Client":
                continue
            name = re.sub(r"\s+->.*$", "", cells[1]).strip()
            if re.search(r"\bA/?A\b", name):  # A/A tests aren't real winners
                continue
            title = EXTRA_TITLES.get(name, name)
            if title:
                rows.append({"client": cells[0].strip(), "key": None, "name": title})
    for row in rows:
        row["client"] = CLIENT_ALIASES.get(row["client"], row["client"])
    return rows


# The ABlyft winners workbook (Winning_Tests_New.xlsx, "All Winners"): the same
# tests as the archive folder, plus a few more, with their ABlyft results.
# Lift policy (one number per test, "revenue lift"):
#   1. revenue per visitor, variation vs control, from the revenue columns
#      (revenue / participants), with the workbook's revenue certainty;
#   2. otherwise the primary uplift, but only when the primary goal is revenue,
#      purchases or orders. Click, add-to-cart, lead and other goals never count.
# A lift is left out of the stats (the test still counts as a win) when its
# confidence is below 80 %, it is beyond ±60 %, or the workbook flags the test
# as a tracking artifact. lift_exclusions.csv lists every left-out lift.
CONTROL_REVENUE = "Control Revenue (participants / orders)"
VARIATION_REVENUE = "Variation Revenue (participants / orders)"
REVENUE_GOAL = re.compile(r"(?i)revenue|purchase|\border")
MIN_CONFIDENCE = 0.8
MAX_LIFT = 0.6
KEY_ONLY = re.compile(r"^[A-Z][A-Z0-9]{1,4}-\d{1,4}$")


def revenue_cell(text):
    """"€106,399.15 (48,484 / 1,134)" -> (revenue, participants, orders)."""
    found = re.search(r"(\d[\d,]*(?:\.\d+)?)\s*\(\s*([\d,]+)\s*/\s*([\d,]+)\s*\)", str(text or ""))
    return tuple(float(part.replace(",", "")) for part in found.groups()) if found else None


def ablyft_lift(row):
    """(lift, None) when the lift counts, (None, reason) when it doesn't."""
    goal = str(row.get("Primary Goal") or "").strip()
    control, variation = revenue_cell(row.get(CONTROL_REVENUE)), revenue_cell(row.get(VARIATION_REVENUE))
    if control and variation and control[0] > 0 and control[1] and variation[1]:
        lift = (variation[0] / variation[1]) / (control[0] / control[1]) - 1
        confidence = num(row.get("Revenue Certainty"))
    elif REVENUE_GOAL.search(goal):
        lift, confidence = num(row.get("Primary Uplift")), num(row.get("Primary Confidence"))
    else:
        return None, f"no revenue data; primary goal is not revenue ({goal or 'none'})"
    if lift is None or math.isnan(lift):
        return None, "no lift value"
    if str(row.get("Flag") or "").startswith("ART"):
        return None, f"flagged as a tracking artifact (revenue lift {lift:+.1%})"
    if abs(lift) > MAX_LIFT:
        return None, f"implausible lift {lift:+.1%}"
    if confidence is None or confidence < MIN_CONFIDENCE:
        return None, f"confidence {confidence if confidence is not None else 'missing'} below {MIN_CONFIDENCE}"
    return lift, None


def norm_name(text):
    return re.sub(r"[^a-z0-9äöüß%]+", " ", str(text or "").lower()).strip()


EXTRA_TITLES_NORM = {norm_name(k): v for k, v in EXTRA_TITLES.items()}


def english_title_of(test_id, test_name):
    """A ticket-less ABlyft test's English title (EXTRA_TITLES), "" to skip, None if unknown."""
    for candidate in (f"{test_id} {test_name}", str(test_id)):
        wanted = norm_name(candidate)
        for name, title in EXTRA_TITLES_NORM.items():
            if wanted and (name == wanted or name.startswith(wanted + " ") or wanted.startswith(name + " ")):
                return title if title else ""
    return None


def find_new_workbook(xlsx):
    folder = os.path.dirname(os.path.abspath(xlsx))
    found = sorted(glob.glob(os.path.join(folder, "Winning_Tests_New*.xlsx")))
    found = [f for f in found if os.path.abspath(f) != os.path.abspath(xlsx) and not os.path.basename(f).startswith("~$")]
    return found[0] if found else None


def read_new_winners(path):
    """One record per test from the ABlyft winners workbook (duplicates merged)."""
    sheet = pd.read_excel(path, sheet_name="All Winners")
    groups, order = {}, []
    for _, row in sheet.iterrows():
        row = {k: (None if isinstance(v, float) and math.isnan(v) else v) for k, v in row.items()}
        test_id = str(row.get("Test ID") or "").strip()
        name = str(row.get("Test Name") or "").strip()
        name = "" if name in ("—", "-", "–", "nan") else name
        key = test_key(test_id) if KEY_ONLY.match(test_id) else None
        if key:
            ident, title = key, name or test_id
        else:
            title = english_title_of(test_id, name)
            if title == "":
                continue  # a duplicate of a ticketed test (see EXTRA_TITLES)
            if title is None:
                print(f"No English title for ABlyft test {test_id!r}: add it to EXTRA_TITLES", file=sys.stderr)
                title = name or test_id
            ident = f"name:{title}"
        lift, reason = ablyft_lift(row)
        people = num(str(row.get("Participants") or "").replace(",", "")) or 0
        record = {"ident": ident, "key": key, "name": title, "client": CLIENT_ALIASES.get(row["Client"], row["Client"]),
                  "row": row, "lift": lift, "reason": reason, "people": people}
        if ident not in groups:
            order.append(ident)
            groups[ident] = []
        groups[ident].append(record)
    merged = []
    for ident in order:
        runs = groups[ident]
        # Several ABlyft runs of one ticket (markets, helper tests): one win. Its
        # lift is the median run's (the lower middle for an even count), else the
        # biggest run's reason. Not the best run: no cherry-picking.
        counted = sorted((r for r in runs if r["lift"] is not None), key=lambda r: r["lift"])
        best = counted[(len(counted) - 1) // 2] if counted else max(runs, key=lambda r: r["people"])
        best = dict(best, runs=len(runs))
        if len(runs) > 1 and best["lift"] is not None:
            best["reason"] = None
        merged.append(best)
    return merged


def ticket_device(ticket):
    found = re.search(r"Devices?:\s*\W*(Mobile|Desktop|Tablet)", ticket.get("Target Segment 1: Include", ""), re.I)
    return found.group(1).title() if found else "All devices"


def make_scrubber(clients):
    names = set()
    for client in clients:
        names.add(client)
        names.add(client.replace("_", " "))
    # Brand words that appear in test names but aren't the tab name.
    names.update(["BLACKROLL", "Ocean's Apart", "Oceans Apart", "Luca Faloni", "Betty Bossi",
                  "Nature Heart", "Nature Elements", "Twenty Three", "Toner Partner", "Live Fresh",
                  "Twentythree", "horizn", "horizn studios", "Sivasdescalzo", "Siva's descalzo",
                  "Get Fit Cherries", "Getfitcherries", "Cherries", "Motel a Miio", "Motel-a-Miio", "Motelamiio",
                  "X by X", "XbyX", "1Komma5", "1Komma5°", "1Komma5grad", "Einskommafünf", "Komma5",
                  "ASMC", "Kickz", "Mofakult", "Mofakultwear", "Etuui", "Fitjeans", "Popeia", "Giesswein",
                  "Schiesser", "Gießwein", "Bluebricks", "Newshades", "Vetevo", "Tintencenter",
                  # Product lines and programs of the new clients.
                  "Darmzeit", "Figurzeit", "Kraftzeit", "Klare Aminos", "Rimoco", "Darm-Liebe", "Kollagen Kick",
                  "Areia", "Alegria", "Woolpops", "Wool Peak", "Merino Runners",
                  "Lass Locker", "Heyflow", "Mil-Tec", "Tasmanian Tiger", "Clawgear", "Lowa"])
    pattern = re.compile(r"\b(" + "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")(?:'?s)?\b", re.I)
    url = re.compile(r"https?://\S+|\b[\w-]+\.(com|de|ch|at|co\.uk|eu|nl)\b\S*", re.I)

    # Test keys (SNO-1221 …) and product-line names point at a client too.
    # Keys are upper case or hyphenated: "Test 80% vs 100%" or "42.90" must survive.
    test_key = re.compile(r"\s*[(\[]?\b(?i:re-?test|follow[- ]?up( test)?( of)?( winner)?|copy of)?\s*\b([A-Z]{2,5}[-_ ]?|(?i:[a-z]{2,5})-)\d{1,4}\b[)\]]?")
    product_words = [
        (r"\baluguss\b", "cast-aluminium"), (r"\b(food|saft)kur\b", "cleanse"), (r"\bjuice clen?se\b", "juice cleanse"),
        (r"\bwurmtest\b", "test kit"), (r"\bwiederbeschichtungs?\b", "recoating"),
        (r"for recovery base[^,]*(, [^,]+)*", "for targeted products"), (r"\bfascia gun\b", "massage gun"),
        (r"\bfounders?\b", "founder"),
        (r"\b1875 (plp|collection page)", "collection page"), (r"\bss\d{2}\b", "new-season"),
        (r"\bprime league( price)?", "member price"), (r"\btourlane ?care\b", "flexible booking"),
        (r"\b(influencer )?(andrew )?huberman\b", "an influencer"), (r"\btrue ?fit\b", "fit advice"),
        (r"\btrusted ?shops\b", "shop-review"),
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
    (r"\bSRP\b", "search results"), (r"\bA(RP|PR)U\b", "revenue per visitor"), (r"\bAOV\b", "average order value"),
    (r"(?i)\s*-?\s*\bsite-?wide\b", " on every page"),
    (r"\bCVR\b", "conversion rate"), (r"\bCR\b", "conversion rate"), (r"\bthe the\b", "the"),
]


def plain(text):
    for pattern, word in JARGON:
        text = re.sub(pattern, word, text)
    return text


def clean_title(name, scrub):
    name = re.sub(r"^\W*[A-Z]{2,5}[-_ ]?\d+\s*(\(\w+\))?\s*[|:_-]\s*", "", str(name))
    name = re.sub(r"^\s*\"|\"\s*$", "", name)
    name = plain(scrub(name))
    name = re.sub(r"^(product page|collection page|home page|cart|checkout|sitewide)\s*[-/:]\s*(.+)$", lambda m: f"{m.group(2)} ({m.group(1)})", name, flags=re.I)
    name = re.sub(r"(\s*-\s*){2,}", " - ", name)
    name = re.sub(r"\s*-\s*(?i:follow[- ]?up|re-?test)( of)?\s*$", "", name)
    name = re.sub(r"\s{2,}", " ", name).strip(" -:")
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
    if re.search(r"(?i)\b(wir|und|der|die|das|wenn|dann)\b", text) or re.search(r"(?i)\bbecause\W*$", text):
        return None
    return text if len(text) <= 320 else text[:317].rsplit(" ", 1)[0] + "…"


def hypothesis_of(ticket, scrub):
    text = english_hypothesis(scrub(ticket.get("Hypothesis", "")))
    return plain(text) if text else None


# Plain-English copy (plain_copy.json): test id -> {title, hypothesis, notFor?,
# alsoFor?}. The id is the Jira key ("SNO-1015") or "name:<test name>" for a
# ticket-less test. Written by hand from the tickets: no jargon, no names. See
# README.md in this folder. Tests without an entry keep the cleaned Jira title
# and are never quoted as a hypothesis.
PLAIN_PATH = os.path.join(HERE, "plain_copy.json")

# What a test must be about to be shown (examples, hypotheses) on a section.
# Checked against the plain title + hypothesis, so a keyword match on the raw
# Jira name alone isn't enough to put a test in front of merchants.
SECTION_CONCEPT = {
    "stock-urgency": r"stock|left|sold out|scarc|reserv|running out|sell(s|ing)? (out|fast)|hurry|urgen|timer|countdown|before (it|they)'?s? gone",
    "fit-confidence": r"\bfit|size|sizing",
    "delivery-promise": r"deliver|arriv|dispatch|ships?\b|shipping (time|info|details)|same.day|when .{0,30}(get|receive)",
    "benefit-checklist": r"benefit|reasons?|advantage|why (to )?buy|checklist|what (you|they) get|key points",
    "review-highlights": r"review|rating|stars?\b|customers (say|said|love)|testimonial|social proof|other (shoppers|customers|people)",
    "savings-price": r"sav(e|ing)|discount|original price|crossed.out|was price|% off|lower price|deal",
    "trust-badges": r"trust|payment|secure|safe|badge|seal|icon|return",
    "comparison-table": r"compar|side by side|side-by-side|versus|differen",
    "announcement-bar": r"announcement|top bar|bar at the (very )?top|header bar|top of (every|each|the) page|top banner|banner at the top",
    "bestseller-badge": r"best ?sell|popular|favou?rite|most loved|trending|badge|label",
    "bundle-picker": r"bundle|quantit|packs?\b|sets?\b|more than one|several|second (item|product|pair)|multi|buy (2|two|3|three)",
    "free-shipping-bar": r"free (shipping|delivery|gift)|shipping cost|delivery cost|away from|threshold|cheer",
    "video-spotlight": r"video",
    "category-cards": r"categor|collection (card|tile|image)|shop by|tiles?|icons? for",
    "feature-callouts": r"call.?outs?|feature|labels? on|hotspot|point(s|ed)? (out|to)|highlight",
    "complete-the-look": r"goes with|go with|pair(s|ed)? (well|with)|matching|recommend|alternative|add.?on|other products|complete|upsell|extra item|add (a|one) more|together|cross.?sell|similar",
    "details-accordion": r"accordion|collaps|dropdown|expand|faq|questions?|tabs?\b|shorter|description|details|fold",
    "guarantee-seal": r"guarantee|warranty|money.back|risk|refund",
    "sticky-atc": r"sticky|stays? (on screen|visible|in view)|while (they )?scroll|follows",
    "sale-countdown": r"countdown|timer|sale|black friday|ends?\b|limited|campaign|deal|event|offer",
    "quality-highlights": r"quality|subtitle|line (under|below)|(under|below|beneath|after) the (product )?(title|name)|made (in|from|of)|material|organic|absor",
    "why-loved": r"why|ingredients|who (it|they)'?s? (is )?for|quality promise|rich content|icons|combine|section",
    "product-tabs": r"tabs?\b|toggle|switch|quick.add|add to cart (button )?(right )?(on|from|in) (the )?collection|bestselling products|product categories",
    "promo-banner": r"banner|tile|promo|campaign|hero image|in the (product )?grid",
    "price-per-unit": r"per (day|pair|portion|serving|unit|piece|use|wear|kg|litre)|price difference|unit price|cost a day",
    "expert-pick": r"expert|specialist|staff|recommended by|professional|doctor|quote",
    "press-logos": r"as seen|media|press|\btv\b|logos?|known from|featured",
    "certified-seals": r"certif|seal|lab\b|test winner|tested|safety|logo|approved",
    "store-rating": r"store (review|rating)|company review|shop review|reviews? widget|rating|rated|happy customers|stars?\b|reviews",
    "popularity-badge": r"popular|customers love|top\b|badge|chose|choose|share of|loved",
    "customer-photos": r"customer (photos?|images?|pictures|content)|photos?|images?|user|look|real people",
    "personal-welcome": r"first name|greet|personal|welcome",
    "size-guide": r"size|fit\b",
    "free-returns": r"return|trial|risk.free|cancel|rebook|non-binding|refund",
    "care-guide": r"care|clean|wash|how to (use|take)|dosage|intake|instructions",
    "results-timeline": r"timeline|first \d+ days|journey|what to expect|over time|weeks?\b|step",
    "whats-inside": r"inside|included|contents?|in the box|what you get|comes with|sample|heads?\b",
    "option-guide": r"option|choose|which (one|size|pack)|quantity|hardness|guid",
    "spec-meters": r"support level|level|absorb|scale|meter|core (facts|info)|key facts|at a glance|first view",
    "scenario-switcher": r"position|scenario|use case|slider|body types?|sleep",
    "compatibility-check": r"compatib|fits? (your|with)|works with",
    "info-tooltips": r"tooltip|explain|info icon|explanation",
    "pickup-highlight": r"pick.?up|collect|in store",
    "atc-cheer": r"cheer|congrat|message|notification|animation|after (adding|clicking)",
    "limited-edition": r"limited|last chance|edition|exclusive",
    "purchase-counter": r"sold|bought|pre-?order|people (bought|ordered)|times|counter|orders",
    "cart-timer": r"reserv|timer|urgen|scarc|high demand|held|sell out|running out",
    "sale-tiles": r"sale|deal|discount|% off|black friday|tiles?",
    "free-gift-progress": r"free (gift|product)|gift|goodie",
    "subscribe-save": r"subscri|recurring|repeat order",
    "added-popup": r"pop.?up|overlay|after adding|added to (the )?cart|confirmation",
    "shop-the-look": r"look|outfit|styled|complete",
    "cart-savings": r"sav(e|ings)|discount|strike|crossed|price",
    "second-item-offer": r"second|bulk|more than one|buy (2|two|one)|multi",
    "promo-code-box": r"code|voucher|coupon|promotion",
    "discount-applied": r"applied|apply|success|discount link|code",
    "sold-out-alternatives": r"sold.?out|out of stock|alternative|similar|available",
    "recently-viewed": r"recently viewed|viewed",
    "product-finder": r"finder|quiz|goal|question|use.case|self.assessment|match|which product",
    "jump-nav": r"anchor|jump|menu|back to top|navigation|tabs?\b",
    "article-summary": r"summary|blog|article|info pages?|guide",
    "split-hero": r"hero|split|under the (top )?banner|first screen|top of the home",
    "exit-intent": r"exit|leav|pop.?up|timing",
}

# Hand-picked exceptions on top of the rules and the concept check, by section.
# RELEVANT_TESTS adds a test the keyword rules miss; HIDE_FROM_EXAMPLES keeps a
# matched test in the stats but never shows it as an example or hypothesis.
# (Per-test notFor / alsoFor in plain_copy.json do the same from the copy side.)
RELEVANT_TESTS = {
    # Names the rules can't match (NEW_SECTIONS.md, "Regex rules").
    "press-logos": {"HAP-184"},
    "certified-seals": {"HAP-184"},
    "subscribe-save": {"AG1-368"},
    "split-hero": {"HAP-185"},
}
HIDE_FROM_EXAMPLES = {
    # Exit pop-ups that show bestsellers: about popularity, but not a badge.
    "bestseller-badge": {"SNO-1801", "SNO-1799", "SNO-1796"},
    # A store-reviews section: belongs to Review highlights, not to the badges.
    "trust-badges": {"LUA-69"},
}

# A test that takes something away never proves a section that adds it.
REMOVAL_TITLE = re.compile(r"(?i)^(we )?(removed?|removing|hid|hide|hiding|took (away|out)|dropped|turned off)\b")


def apply_plain_copy(tests, scrub):
    plain = {}
    if os.path.exists(PLAIN_PATH):
        with open(PLAIN_PATH, encoding="utf-8") as handle:
            plain = {k: v for k, v in json.load(handle).items() if not k.startswith("_")}
    used = set()
    for t in tests:
        entry = plain.get(t["id"])
        t["plain"] = bool(entry)
        t["notFor"] = set()
        t["alsoFor"] = set()
        if not entry:
            continue
        used.add(t["id"])
        # The scrubber still runs: a safety net in case a name slips into the copy.
        t["title"] = scrub(entry["title"])
        t["hypothesis"] = scrub(entry["hypothesis"]) if entry.get("hypothesis") else None
        t["notFor"] = set(entry.get("notFor", []))
        t["alsoFor"] = set(entry.get("alsoFor", []))
    unknown = sorted(set(plain) - used)
    if unknown:
        print(f"plain_copy.json: {len(unknown)} ids match no test:", ", ".join(unknown[:10]), file=sys.stderr)


def sections_of(t):
    """The sections a test supports: keyword rules, minus notFor, plus alsoFor."""
    found = []
    for section_id, pattern in SECTION_RULES.items():
        exclude = SECTION_EXCLUDE.get(section_id)
        ruled = re.search(pattern, t["raw"]) and not (exclude and re.search(exclude, t["raw"]))
        forced = t["id"] in RELEVANT_TESTS.get(section_id, ()) or section_id in t.get("alsoFor", ())
        if (ruled or forced) and section_id not in t.get("notFor", ()):
            found.append(section_id)
    return found


def shows_for(section_id, t):
    """Whether a matched test may be shown to merchants as proof for a section."""
    if t["id"] in HIDE_FROM_EXAMPLES.get(section_id, ()) or REMOVAL_TITLE.search(t["title"]):
        return False
    if t["id"] in RELEVANT_TESTS.get(section_id, ()) or section_id in t.get("alsoFor", ()):
        return True
    text = f"{t['title']} {t['hypothesis'] or ''}".lower()
    return bool(re.search(SECTION_CONCEPT[section_id], text))


def median(values):
    values = sorted(values)
    if not values:
        return None
    mid = len(values) // 2
    return values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2


def collect(xlsx, tickets_folder, extra_folder=None, new_xlsx=None):
    """Every winning test (workbook + ABlyft workbook + archive), before plain copy."""
    industries = json.load(open(os.path.join(HERE, "industries.json")))
    workbook = openpyxl.load_workbook(xlsx, data_only=True)
    lifts = arpu_lifts(workbook)
    tickets = read_tickets(tickets_folder)

    winners = pd.read_excel(xlsx, sheet_name="All Winners")
    notes = pd.read_excel(xlsx, sheet_name="Notes").dropna(subset=["Tests in source"])
    extra_rows = read_extra_winners(extra_folder) if extra_folder else []
    extra_tickets = read_tickets(extra_folder) if extra_folder else {}
    new_rows = read_new_winners(new_xlsx) if new_xlsx else []
    scrub = make_scrubber(set(winners["Client"].unique()) | {r["client"] for r in extra_rows}
                          | {r["client"] for r in new_rows} | set(CLIENT_ALIASES))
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
            "id": key or f"name:{name}",
            "ticket": ticket,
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
            "hypothesis": hypothesis_of(ticket, scrub),
        })

    known = {t["key"] for t in tests if t["key"]}
    extra_count = 0
    exclusions = []
    # ABlyft winners workbook: lift per the lift policy, dates from the row or ticket.
    for record in new_rows:
        if record["ident"] in known:
            continue
        known.add(record["ident"])
        row = record["row"]
        ticket = extra_tickets.get(record["key"] or "") or tickets.get(record["key"] or "", {})
        start = pd.to_datetime(row.get("Start Date"), errors="coerce")
        end = pd.to_datetime(row.get("End Date"), errors="coerce")
        if pd.isna(start) and ticket.get("Start date (test)"):
            start = pd.to_datetime(ticket.get("Start date (test)"), errors="coerce")
            end = pd.to_datetime(ticket.get("End date (test)") or None, errors="coerce")
        days = (end - start).days if pd.notna(start) and pd.notna(end) else None
        device = str(row.get("Device") or "")
        extra_count += 1
        industry = industries.get(record["client"], "D2C brand")
        if record["reason"]:
            exclusions.append({"test": record["ident"], "industry": industry, "reason": record["reason"],
                               "goal": str(row.get("Primary Goal") or ""), "runs": record["runs"]})
        tests.append({
            "key": record["key"],
            "id": record["ident"],
            "ticket": ticket,
            "client": record["client"],
            "industry": industry,
            "title": clean_title(record["name"], scrub),
            "raw": record["name"].lower(),
            "full": True,
            "result": "Winner",
            "device": "All devices" if device.lower().startswith("all") or not device else device.title(),
            "lift": record["lift"],
            "year": int(start.year) if pd.notna(start) else None,
            "start": start.date().isoformat() if pd.notna(start) else None,
            "days": days if days and 0 < days < 400 else None,
            "hypothesis": hypothesis_of(ticket, scrub),
        })

    # ABlyft archive winners not in that workbook: no lift, dates from the ticket.
    for row in extra_rows:
        row_id = row["key"] or f"name:{row['name']}"
        if row_id in known:
            continue
        known.add(row_id)
        ticket = extra_tickets.get(row["key"] or "", {})
        start = pd.to_datetime(ticket.get("Start date (test)") or None, errors="coerce")
        end = pd.to_datetime(ticket.get("End date (test)") or None, errors="coerce")
        days = (end - start).days if pd.notna(start) and pd.notna(end) else None
        extra_count += 1
        tests.append({
            "key": row["key"],
            "id": row["key"] or f"name:{row['name']}",
            "ticket": ticket,
            "client": row["client"],
            "industry": industries.get(row["client"], "D2C brand"),
            "title": clean_title(row["name"], scrub),
            "raw": row["name"].lower(),
            "full": True,
            "result": "Winner",
            "device": ticket_device(ticket),
            "lift": None,
            "year": int(start.year) if pd.notna(start) else None,
            "start": start.date().isoformat() if pd.notna(start) else None,
            "days": days if days and 0 < days < 400 else None,
            "hypothesis": hypothesis_of(ticket, scrub),
        })
    missing = sorted({t["client"] for t in tests if t["client"] not in industries})
    if missing:
        print("No industry label for:", ", ".join(missing), file=sys.stderr)
    for t in tests:  # the same caps for the old workbook's lifts
        if t["lift"] is not None and abs(t["lift"]) > MAX_LIFT:
            exclusions.append({"test": t["id"], "industry": t["industry"], "reason": f"implausible lift {t['lift']:+.1%}", "goal": "", "runs": 1})
            t["lift"] = None
    with open(os.path.join(HERE, "lift_exclusions.csv"), "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["test", "industry", "goal", "runs", "reason"])
        writer.writeheader()
        writer.writerows(exclusions)
    print(f"Lifts left out of the stats: {len(exclusions)} (lift_exclusions.csv)", file=sys.stderr)
    return tests, notes, extra_count, scrub


def main(xlsx, tickets_folder, extra_folder=None, new_xlsx=None):
    tests, notes, extra_count, scrub = collect(xlsx, tickets_folder, extra_folder, new_xlsx)
    apply_plain_copy(tests, scrub)
    section_of = {index: sections_of(t) for index, t in enumerate(tests)}

    sections = {}
    for section_id in SECTION_RULES:
        matched = [t for index, t in enumerate(tests) if section_id in section_of[index]]
        with_lift = [t for t in matched if t["lift"] is not None]
        positive = [t["lift"] for t in with_lift if t["lift"] > 0]
        # Only tests that are plainly about this section's idea are shown.
        shown = [t for t in matched if shows_for(section_id, t)]
        examples = sorted(
            [t for t in shown if t["lift"] is not None and t["lift"] > 0 and t["full"]],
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
        # Examples come first (they are the strongest), then the rest by lift.
        hypotheses = []
        for test in picked + sorted(shown, key=lambda t: (t["lift"] or 0, t["full"]), reverse=True):
            if test["plain"] and test["hypothesis"] and test["hypothesis"] not in hypotheses:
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
            # The app ranks "Winning right now" from these on the day itself (sections/proof.ts).
            "winDates": sorted((t["start"] for t in matched if t["start"]), reverse=True),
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
        "testsRun": int(notes["Tests in source"].sum()) + extra_count,
        "medianLift": round(median([l for l in measured if l > 0]), 4),
        "measured": len(measured),
        "since": min(t["year"] for t in tests if t["year"]),
        "generatedAt": date.today().isoformat(),
    }
    # Every winning test, anonymized, for the in-app test explorer.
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
        print(f"{section_id:22s} wins={data['wins']:3d} brands={data['brands']:2d} measured={data['measured']:3d} median={data['medianLift']} best={data['bestLift']} ex={len(data['examples'])} hyp={len(data['hypotheses'])}")


if __name__ == "__main__":
    if len(sys.argv) > 3:
        extra = sys.argv[3]
    else:
        extra = os.path.join(os.path.dirname(os.path.abspath(sys.argv[2]).rstrip(os.sep)), "Winning_Tests_Tickets_Missing")
    new_book = sys.argv[4] if len(sys.argv) > 4 else find_new_workbook(sys.argv[1])
    print("ABlyft winners workbook:", new_book or "none", file=sys.stderr)
    main(sys.argv[1], sys.argv[2], extra if os.path.isdir(extra) else None, new_book)
