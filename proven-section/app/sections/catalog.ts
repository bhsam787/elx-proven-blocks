/**
 * The section library: what each proven section is, why it works and where
 * it goes. The numbers behind each one come from app/data/proof.json (built
 * by scripts/proof-data/build.py from the winning A/B tests).
 */
export type Goal =
  | "Build trust"
  | "Create urgency"
  | "Remove doubt"
  | "Raise order value"
  | "Help shoppers find";

export type PageKind = "Product page" | "Cart" | "Any page" | "Sitewide";

export type Tier = "FREE" | "GROWTH";

export interface SectionDef {
  /** Also the theme block's handle (extensions/proven-sections/blocks/<id>.liquid). */
  id: string;
  name: string;
  /** The promise, in a few words. */
  tagline: string;
  /** Why a merchant wants it, in two sentences. */
  pitch: string;
  goal: Goal;
  page: PageKind;
  /** Theme editor: the template it opens and where the block lands. */
  template: "product" | "cart" | "index" | "collection";
  target: "mainSection" | "newAppsSection" | "sectionGroup:header";
  /** The psychology behind it. */
  principle: string;
  why: string;
  placement: string;
  /** What the merchant sets in the theme editor. */
  setup: string[];
  tier: Tier;
  icon: string;
}

export const SECTIONS: SectionDef[] = [
  {
    id: "fit-confidence",
    name: "Fit Confidence Meter",
    tagline: "End the “will it fit?” hesitation",
    pitch:
      "Shoppers who aren't sure about the size don't buy, or buy and return. A clear fit scale with what other customers said answers the question right where they choose a size.",
    goal: "Remove doubt",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Uncertainty reduction",
    why: "Size doubt is the most common reason to leave an apparel product page. Showing how the item fits, backed by other buyers, takes the risk out of the decision.",
    placement: "Right below the size selector, above Add to cart.",
    setup: ["Set where the marker sits on the scale", "Enter the share of buyers who say it fits", "Optional: show the ‘rarely returned’ note"],
    tier: "GROWTH",
    icon: "ruler",
  },
  {
    id: "comparison-table",
    name: "Us vs. Them Comparison",
    tagline: "Win the comparison before they make it",
    pitch:
      "Shoppers compare you with other shops anyway. Do it for them: a clean side-by-side that makes your advantages obvious in five seconds.",
    goal: "Build trust",
    page: "Any page",
    template: "product",
    target: "newAppsSection",
    principle: "Contrast effect",
    why: "Seen next to an alternative, your strengths look bigger and are easier to remember. It also answers ‘why buy here?’ without a wall of text.",
    placement: "Product page below the description, or on the home page under the hero.",
    setup: ["Name your brand and the comparison column", "List up to six features", "Tick where you win"],
    tier: "GROWTH",
    icon: "check-circle",
  },
  {
    id: "delivery-promise",
    name: "Delivery Date Promise",
    tagline: "“Order in 3h, get it by Thursday”",
    pitch:
      "A concrete delivery date turns ‘sometime next week’ into a plan. With a live order-by countdown it adds gentle urgency, right next to the buy button.",
    goal: "Create urgency",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Concreteness & deadlines",
    why: "A real date is easier to act on than a shipping policy, and the countdown gives a reason to buy now rather than later.",
    placement: "Directly below Add to cart.",
    setup: ["Set your dispatch cutoff time", "Set how many days delivery takes", "Choose whether weekends count"],
    tier: "FREE",
    icon: "truck",
  },
  {
    id: "review-highlights",
    name: "Review Highlights",
    tagline: "Let happy customers do the selling",
    pitch:
      "Your best reviews, beautifully presented where shoppers decide. A rating summary and three standout quotes beat a long review list nobody scrolls to.",
    goal: "Build trust",
    page: "Any page",
    template: "product",
    target: "newAppsSection",
    principle: "Social proof",
    why: "People follow what others like them did. A few specific, credible reviews near the buy decision do more than hundreds hidden at the bottom of the page.",
    placement: "Product page near the top, or the home page below the hero.",
    setup: ["Add your rating and review count", "Paste three of your best reviews", "Optional: link to all reviews"],
    tier: "GROWTH",
    icon: "star",
  },
  {
    id: "announcement-bar",
    name: "Trust Announcement Bar",
    tagline: "Your best promises on every page",
    pitch:
      "Free shipping, easy returns, a 4.8 rating: the reasons to trust you, rotating in a slim bar at the top of every page, from the first second of the visit.",
    goal: "Build trust",
    page: "Sitewide",
    template: "index",
    target: "sectionGroup:header",
    principle: "Primacy effect",
    why: "What shoppers see first frames the whole visit. Leading with your strongest promises lowers the guard before they even reach a product.",
    placement: "Header group, above your theme's header.",
    setup: ["Write up to three short messages", "Pick an icon for each", "Choose rotation speed"],
    tier: "GROWTH",
    icon: "sparkle",
  },
  {
    id: "benefit-checklist",
    name: "Benefit Checklist",
    tagline: "Your reasons to buy, below the button",
    pitch:
      "The four things that make you the safe choice (shipping, returns, warranty, quality) in a tidy checklist exactly where the shopper hesitates.",
    goal: "Remove doubt",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Risk reversal",
    why: "Right before clicking Add to cart, shoppers look for reasons not to. Answering them on the spot keeps the momentum going.",
    placement: "Directly below Add to cart.",
    setup: ["Write up to four benefits", "Pick an icon for each", "Choose list, grid or row"],
    tier: "FREE",
    icon: "check-circle",
  },
  {
    id: "savings-price",
    name: "Savings Highlight",
    tagline: "Make the deal impossible to miss",
    pitch:
      "A struck-through price is easy to overlook. Spell out the saving (‘You save €20, 25%’) and the discount does the work it was meant to.",
    goal: "Raise order value",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Loss aversion",
    why: "An explicit amount saved feels like money you'd lose by waiting. It's processed faster than comparing two prices yourself.",
    placement: "Right below the price.",
    setup: ["Pick a badge style", "Choose amount, percent or both", "Works with your compare-at prices"],
    tier: "GROWTH",
    icon: "tag",
  },
  {
    id: "stock-urgency",
    name: "Low-Stock Nudge",
    tagline: "Honest scarcity that moves shoppers",
    pitch:
      "When stock really is running low, say so. A subtle ‘only 7 left’ bar gives shoppers a reason to decide today instead of ‘later’.",
    goal: "Create urgency",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Scarcity",
    why: "Things that might run out feel more valuable. Shown only when it's true, it nudges without pressure.",
    placement: "Below the variant selector or Add to cart.",
    setup: ["Set the stock level that triggers it", "Edit the message", "Optional: the ‘cart isn't reserved’ note"],
    tier: "GROWTH",
    icon: "fire",
  },
  {
    id: "trust-badges",
    name: "Secure Checkout Badges",
    tagline: "Show it's safe to pay here",
    pitch:
      "The payment methods you accept and the guarantees you give, in one calm row under the buy button. Familiar logos reassure first-time buyers instantly.",
    goal: "Build trust",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Familiarity & safety cues",
    why: "First-time buyers look for signs that paying is safe. Payment logos they know and use every day are the quickest signal there is.",
    placement: "Below Add to cart, or in the cart.",
    setup: ["Payment icons come from your store", "Add up to three trust points", "Choose compact or card style"],
    tier: "FREE",
    icon: "lock",
  },
  {
    id: "bestseller-badge",
    name: "Bestseller Badge",
    tagline: "Show what everyone else is buying",
    pitch:
      "A ‘Bestseller · 1,200 bought this month’ badge tells shoppers they're making the popular, safe choice and makes the decision easier.",
    goal: "Build trust",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Bandwagon effect",
    why: "When many others chose a product, picking it feels less risky. Popularity is a shortcut shoppers use all the time.",
    placement: "Above the product title or next to the price.",
    setup: ["Write your badge text", "Pick a style and icon", "Only use real numbers"],
    tier: "GROWTH",
    icon: "award",
  },
  {
    id: "bundle-picker",
    name: "Bundle & Save Picker",
    tagline: "Sell two or three, not one",
    pitch:
      "Quantity tiers with the saving shown per item turn ‘one, please’ into ‘I'll take three’. Clean selectable cards, set up in a minute.",
    goal: "Raise order value",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Anchoring & value perception",
    why: "Seeing the per-item price drop makes the bigger bundle the obvious deal. The middle option labelled ‘Most popular’ becomes the default.",
    placement: "Replace or sit above the quantity selector.",
    setup: ["Set up to three quantity tiers", "Create the matching discount in Shopify", "Mark one tier ‘Most popular’"],
    tier: "GROWTH",
    icon: "gift",
  },
  {
    id: "free-shipping-bar",
    name: "Free Shipping Progress",
    tagline: "“€12 away from free shipping”",
    pitch:
      "Show shoppers exactly how close they are to free shipping, then celebrate when they get there. One of the simplest ways to grow the cart.",
    goal: "Raise order value",
    page: "Cart",
    template: "cart",
    target: "newAppsSection",
    principle: "Goal-gradient effect",
    why: "The closer people are to a goal, the harder they push to reach it. A progress bar makes the goal visible, and the cheer rewards reaching it.",
    placement: "Cart page above the checkout button.",
    setup: ["Set your free-shipping threshold", "Edit the messages", "Choose the bar color"],
    tier: "GROWTH",
    icon: "truck",
  },
  {
    id: "video-spotlight",
    name: "Product Video Spotlight",
    tagline: "Show it in motion",
    pitch:
      "A short video of the product in use, with three key points beside it. Shoppers see how it moves, fits and works, the way they would in a store.",
    goal: "Remove doubt",
    page: "Any page",
    template: "product",
    target: "newAppsSection",
    principle: "Vividness",
    why: "Motion shows what photos can't (fit, texture, how it works) and keeps shoppers on the page longer.",
    placement: "Product page below the main product section.",
    setup: ["Upload a video or paste a YouTube link", "Add a heading and key points", "Choose video left or right"],
    tier: "GROWTH",
    icon: "play",
  },
  {
    id: "category-cards",
    name: "Shop-by-Category Cards",
    tagline: "Get shoppers to the right shelf",
    pitch:
      "Big, visual category cards (or story bubbles) that take shoppers straight into the right collection instead of scrolling a long list.",
    goal: "Help shoppers find",
    page: "Any page",
    template: "index",
    target: "newAppsSection",
    principle: "Recognition over recall",
    why: "Pictures are recognised faster than category names are read. Fewer clicks to the right products means fewer people leaving.",
    placement: "Home page below the hero, or the top of collection pages.",
    setup: ["Pick up to six collections", "Choose cards, tiles or story bubbles", "Optional: show product counts"],
    tier: "GROWTH",
    icon: "box",
  },
  {
    id: "feature-callouts",
    name: "Feature Callouts",
    tagline: "Point out what makes it special",
    pitch:
      "An image with tappable hotspots that explain each feature in place: the fabric, the zip, the pocket. Details shoppers would otherwise miss.",
    goal: "Remove doubt",
    page: "Any page",
    template: "product",
    target: "newAppsSection",
    principle: "Guided attention",
    why: "Pointing at a detail makes people look at it, and features explained in place are remembered far better than a spec list.",
    placement: "Product page below the main product section.",
    setup: ["Upload a product image", "Place up to four hotspots", "Write a title and text for each"],
    tier: "GROWTH",
    icon: "eye",
  },
  {
    id: "complete-the-look",
    name: "Complete the Look",
    tagline: "One-tap add-ons that grow the order",
    pitch:
      "Matching products with a one-tap Add button, right on the product page. Shoppers finish the outfit (or the routine) without leaving the page.",
    goal: "Raise order value",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Choice architecture",
    why: "Suggesting the natural next item at the right moment makes adding it effortless. It also catches shoppers whose first choice is sold out.",
    placement: "Below Add to cart or the product description.",
    setup: ["Uses Shopify's product recommendations", "Or pick the products yourself", "Choose row or grid"],
    tier: "GROWTH",
    icon: "cart",
  },
  {
    id: "details-accordion",
    name: "Product Details Accordion",
    tagline: "All the answers, none of the clutter",
    pitch:
      "Materials, care, shipping and FAQs in tidy rows that open on tap. Shoppers find the answer they need without a wall of text pushing the buy button out of sight.",
    goal: "Remove doubt",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Progressive disclosure",
    why: "Showing a little and revealing more on demand keeps the page scannable, while every question still has an answer one tap away.",
    placement: "Below Add to cart or the product description.",
    setup: ["Write up to five rows", "Pick an icon for each", "Optionally use your product description"],
    tier: "GROWTH",
    icon: "layers",
  },
  {
    id: "guarantee-seal",
    name: "Money-Back Guarantee Seal",
    tagline: "Take the risk off the shopper",
    pitch:
      "A confident guarantee seal next to the buy button: “30-day money-back guarantee”. When trying costs nothing, saying yes gets a lot easier.",
    goal: "Build trust",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Risk reversal",
    why: "A guarantee moves the risk from the buyer to you. Fewer shoppers walk away over a “what if it's not right?” doubt.",
    placement: "Directly below Add to cart, or in the cart.",
    setup: ["Set the number of days", "Write your promise", "Link your returns policy"],
    tier: "FREE",
    icon: "shield",
  },
  {
    id: "sticky-atc",
    name: "Smart Sticky Add to Cart",
    tagline: "The buy button, always one tap away",
    pitch:
      "A slim bar with the product, price and Add to cart that slides in only after shoppers scroll past your buy button, the version that won, not the one that nags.",
    goal: "Raise order value",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Reduced friction",
    why: "Shoppers who scroll to read reviews or details can buy the moment they're convinced, without scrolling back. Shown only then, it never covers the page for no reason.",
    placement: "Anywhere on the product page: it attaches itself to the bottom of the screen.",
    setup: ["Choose top or bottom on desktop", "Pick the button text", "It follows the chosen variant by itself"],
    tier: "GROWTH",
    icon: "cart",
  },
  {
    id: "sale-countdown",
    name: "Sale Countdown Banner",
    tagline: "Make the deadline impossible to ignore",
    pitch:
      "A live countdown to the end of your sale, as a bold banner or neat timer boxes. Real deadlines turn “maybe later” into “now”, especially during Black Friday.",
    goal: "Create urgency",
    page: "Product page",
    template: "product",
    target: "mainSection",
    principle: "Deadline effect",
    why: "A visible end time makes the offer feel scarce and gives a concrete reason to decide today. Use it only for sales that really end.",
    placement: "Below the price or above Add to cart; works as a full-width banner too.",
    setup: ["Set when your sale ends", "Write the message", "Choose banner, boxes or inline"],
    tier: "GROWTH",
    icon: "clock",
  },
];

export const GOALS: Goal[] = [
  "Build trust",
  "Remove doubt",
  "Create urgency",
  "Raise order value",
  "Help shoppers find",
];

export const PAGES: PageKind[] = ["Product page", "Cart", "Any page", "Sitewide"];

export function findSection(id: string) {
  return SECTIONS.find((section) => section.id === id);
}

/** Theme editor deep link that opens the template and adds the block. */
export function addToThemeUrl(shop: string, apiKey: string, section: SectionDef) {
  const params = new URLSearchParams({
    template: section.template,
    addAppBlockId: `${apiKey}/${section.id}`,
    target: section.target,
  });
  return `https://${shop}/admin/themes/current/editor?${params.toString()}`;
}
