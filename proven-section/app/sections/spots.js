// Where each section sits on the demo pages: its recommended placement
// (catalog.ts `placement`), so previews show it where it works best.
// Add every new section that is not simply "under Add to cart" (product stage)
// or "under the main product" (section stage).

/**
 * Product pages. In the buy box: badge (above the title), title (under it),
 * price (under it), options (between the variant picker and Add to cart),
 * buy (instead of the Add to cart row), atc (under it), desc (under the
 * description).
 * Outside it: below (full width, under the main product).
 * @type {Record<string, string>}
 */
const PRODUCT_SPOT = {
  "bestseller-badge": "badge",
  "quality-highlights": "title",
  "popularity-badge": "title",
  "limited-edition": "title",
  "spec-meters": "title",
  "savings-price": "price",
  "price-per-unit": "price",
  "purchase-counter": "price",
  "sale-countdown": "price",
  "info-tooltips": "price",
  "second-item-offer": "price",
  "promo-code-box": "price",
  "fit-confidence": "options",
  "stock-urgency": "options",
  "bundle-picker": "options",
  "option-guide": "options",
  "compatibility-check": "options",
  "size-guide": "options",
  "subscribe-save": "options",
  "addon-extras": "options",
  "complete-the-look": "desc",
  "details-accordion": "desc",
  "care-guide": "desc",
  "spec-table": "desc",
  "whats-inside": "below",
  ingredients: "below",
  "atc-cheer": "buy",
};

/**
 * Page sections (stage "section") whose own page is not the product page.
 * @type {Record<string, string>}
 */
const OWN_PAGE = {
  "category-cards": "index",
  "product-tabs": "index",
  "press-logos": "index",
  "sale-tiles": "index",
  "product-finder": "index",
  "split-hero": "index",
  faq: "index",
  "hero-slideshow": "index",
  "stats-counter": "index",
  "text-marquee": "index",
  "how-it-works": "index",
  "video-reels": "index",
  "blog-posts": "index",
  "chat-button": "index",
  "bento-gallery": "index",
  "product-spotlight": "index",
  "story-circles": "index",
  "promo-banner": "collection",
  "article-summary": "article",
};

/**
 * Home page: hero (instead of the theme's banner), top (above it), low (after
 * the products); the rest go right under the banner.
 * @type {Record<string, string>}
 */
const HOME_SPOT = { "hero-slideshow": "hero", "split-hero": "hero", "story-circles": "top", faq: "low", "blog-posts": "low", "how-it-works": "low" };

/** Sections that stick to the bottom of the screen on any page. */
const DOCKED = ["sticky-atc", "chat-button"];

/** @param {string} id */
export const isDocked = (id) => DOCKED.includes(id);

/** @param {string} id @param {string} stage the section's stage (stages.json) */
export const productSpot = (id, stage) => PRODUCT_SPOT[id] ?? (stage === "section" ? "below" : "atc");

/** @param {string} id */
export const homeSpot = (id) => HOME_SPOT[id] ?? "under";

/** The page type a section's own demo shows. @param {string} id @param {string} stage */
export const ownPage = (id, stage) => (stage === "section" ? (OWN_PAGE[id] ?? "product") : stage === "cart" ? "cart" : stage === "product" || stage === "popup" ? "product" : stage === "header" ? "index" : "");
