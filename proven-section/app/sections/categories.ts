/**
 * Library browse categories (2026-12-19, inspired by how big section stores group sections by kind).
 * "Quick" categories are lists worked out from data; "type" categories group the proven sections by
 * what they are. Every proven section is in exactly one type: add new sections here too.
 */
export type QuickCategory = "trending" | "in-use" | "saved";

export interface TypeCategory {
  id: string;
  label: string;
  ids: string[];
}

export const QUICK_CATEGORIES: { id: QuickCategory; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "in-use", label: "In use" },
  { id: "saved", label: "Saved" },
];

export const TYPE_CATEGORIES: TypeCategory[] = [
  {
    id: "reviews",
    label: "Reviews & proof",
    ids: [
      "review-highlights",
      "store-rating",
      "customer-photos",
      "why-loved",
      "expert-pick",
      "popularity-badge",
      "purchase-counter",
      "bestseller-badge",
      "press-logos",
    ],
  },
  {
    id: "badges",
    label: "Badges & guarantees",
    ids: ["trust-badges", "certified-seals", "guarantee-seal", "free-returns", "quality-highlights"],
  },
  {
    id: "pricing",
    label: "Pricing & offers",
    ids: [
      "savings-price",
      "price-per-unit",
      "bundle-picker",
      "subscribe-save",
      "second-item-offer",
      "promo-code-box",
      "discount-applied",
      "sale-tiles",
      "promo-banner",
    ],
  },
  {
    id: "urgency",
    label: "Urgency & countdowns",
    ids: ["stock-urgency", "sale-countdown", "limited-edition", "cart-timer"],
  },
  {
    id: "shipping",
    label: "Shipping & delivery",
    ids: ["free-shipping-bar", "delivery-promise", "pickup-highlight"],
  },
  {
    id: "cart",
    label: "Add to cart & cart",
    ids: ["sticky-atc", "added-popup", "atc-cheer", "free-gift-progress", "cart-savings"],
  },
  {
    id: "info",
    label: "Product details",
    ids: [
      "benefit-checklist",
      "feature-callouts",
      "details-accordion",
      "comparison-table",
      "spec-meters",
      "info-tooltips",
      "whats-inside",
      "care-guide",
      "results-timeline",
      "compatibility-check",
      "article-summary",
    ],
  },
  {
    id: "choosing",
    label: "Size & choosing",
    ids: ["fit-confidence", "size-guide", "option-guide", "scenario-switcher", "product-finder"],
  },
  {
    id: "discovery",
    label: "Browse & discover",
    ids: [
      "category-cards",
      "complete-the-look",
      "product-tabs",
      "shop-the-look",
      "recently-viewed",
      "sold-out-alternatives",
      "jump-nav",
    ],
  },
  {
    id: "banners",
    label: "Banners & media",
    ids: ["announcement-bar", "video-spotlight", "split-hero", "personal-welcome", "exit-intent"],
  },
];

const TYPE_OF = new Map<string, string>();
for (const category of TYPE_CATEGORIES) for (const id of category.ids) TYPE_OF.set(id, category.id);

/** The type category id of a section, or undefined for a section not listed yet. */
export function typeOf(sectionId: string) {
  return TYPE_OF.get(sectionId);
}
