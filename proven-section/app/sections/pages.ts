/**
 * Which store pages each section fits (2026-12-19, user: the Page filter's "Any page" told merchants
 * nothing; show real pages like Home and Collection). A section can fit several pages.
 * Sections in REQUIRED_PAGES (widgets/placement.ts) only work on their page and stay there.
 * Not listed here → falls back to the catalog `page` (Product page → product, Cart → cart,
 * Sitewide → every page, Any page → home + product). Add new sections here when they fit more pages.
 */
export type FitPage = "home" | "product" | "collection" | "cart" | "blog" | "every";

export const FIT_PAGES: { id: FitPage; label: string; short: string }[] = [
  { id: "home", label: "Home page", short: "Home" },
  { id: "product", label: "Product page", short: "Product" },
  { id: "collection", label: "Collection page", short: "Collection" },
  { id: "cart", label: "Cart", short: "Cart" },
  { id: "blog", label: "Blog & articles", short: "Blog" },
  { id: "every", label: "Every page (bars & pop-ups)", short: "Every page" },
];

const FIT: Record<string, FitPage[]> = {
  // Proven, "Product page" sections that also work elsewhere
  "trust-badges": ["product", "cart", "home"],
  "guarantee-seal": ["product", "cart"],
  "delivery-promise": ["product", "cart"],
  "sale-countdown": ["product", "home", "collection"],
  "benefit-checklist": ["product", "home"],
  "certified-seals": ["product", "home"],
  "quality-highlights": ["product", "home"],
  "why-loved": ["product", "home"],
  "shop-the-look": ["product", "home", "collection"],
  "info-tooltips": ["product", "collection"],
  "expert-pick": ["product", "home"],
  "added-popup": ["product", "collection"],
  // Cart sections with a second home
  "free-gift-progress": ["cart", "product"],
  "free-shipping-bar": ["cart", "product"],
  "promo-code-box": ["cart", "product"],
  "free-returns": ["cart", "product"],
  // Proven, "Any page"
  "comparison-table": ["product", "home"],
  "review-highlights": ["home", "product", "collection"],
  "video-spotlight": ["home", "product"],
  "category-cards": ["home", "collection"],
  "feature-callouts": ["home", "product"],
  "promo-banner": ["home", "collection", "blog"],
  "product-tabs": ["home", "collection"],
  "store-rating": ["home", "product", "cart"],
  "press-logos": ["home", "product"],
  "sale-tiles": ["home", "collection"],
  "customer-photos": ["home", "product", "collection"],
  "article-summary": ["blog"],
  "recently-viewed": ["home", "product", "collection", "cart", "blog"],
  "product-finder": ["home", "collection"],
  "split-hero": ["home", "collection"],
  // Popular, "Any page"
  faq: ["product", "home", "collection"],
  "hero-slideshow": ["home", "collection"],
  "before-after": ["home", "product"],
  "stats-counter": ["home"],
  "text-marquee": ["home", "product", "collection"],
  "how-it-works": ["home", "product"],
  "video-reels": ["home", "product", "collection"],
  "blog-posts": ["home", "blog", "product"],
  "bento-gallery": ["home", "collection"],
  "product-spotlight": ["home", "collection"],
  "story-circles": ["home", "collection"],
};

const FROM_CATALOG: Record<string, FitPage[]> = {
  "Product page": ["product"],
  Cart: ["cart"],
  Sitewide: ["every"],
  "Any page": ["home", "product"],
};

export const pagesOf = (entry: { id: string; page: string }): FitPage[] =>
  FIT[entry.id] ?? FROM_CATALOG[entry.page] ?? [];

/** Also at home on content pages (About us, FAQ, landing pages). */
const CONTENT_PAGE = new Set(["faq", "stats-counter", "how-it-works", "press-logos", "certified-seals", "article-summary", "results-timeline", "hero-slideshow", "split-hero", "before-after", "product-finder", "bento-gallery", "video-spotlight", "why-loved", "review-highlights", "comparison-table"]);

/** The pages a section fits, as Shopify page types (Placement tab, preview page picker). Every page → all. */
export function fitPageTypes(entry: { id: string; page: string }): string[] {
  const pages = pagesOf(entry);
  if (!pages.length || pages.includes("every")) return ["product", "collection", "cart", "index", "search", "blog", "page"];
  return [...pages.map((page) => (page === "home" ? "index" : page)), ...(CONTENT_PAGE.has(entry.id) ? ["page"] : [])];
}

/** Old ?page= links used the catalog names ("Product page"); map them to the new ids. */
export function fitPageParam(value: string | null): FitPage | null {
  if (!value) return null;
  if (FIT_PAGES.some((page) => page.id === value)) return value as FitPage;
  const old = FROM_CATALOG[value];
  return old && old.length === 1 ? old[0] : null;
}

export const fitPageLabel = (id: string) =>
  FIT_PAGES.find((page) => page.id === id)?.label ?? id;

/** Short text for a card badge: "Home · Product", or "Home · Product +2". */
export function pagesBadge(entry: { id: string; page: string }): string {
  const pages = pagesOf(entry).map(
    (id) => FIT_PAGES.find((page) => page.id === id)?.short ?? id,
  );
  return pages.length > 2
    ? `${pages.slice(0, 2).join(" · ")} +${pages.length - 2}`
    : pages.join(" · ");
}

/** Full list for the section page: "Home, Product and Collection pages". */
export function pagesText(entry: { id: string; page: string }): string {
  const pages = pagesOf(entry).map(
    (id) => FIT_PAGES.find((page) => page.id === id)?.short ?? id,
  );
  return pages.length > 1
    ? `${pages.slice(0, -1).join(", ")} & ${pages[pages.length - 1]}`
    : (pages[0] ?? "");
}
