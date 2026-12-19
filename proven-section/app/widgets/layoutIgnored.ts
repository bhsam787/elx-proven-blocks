/**
 * Designs (the "look" setting) that set their own layout, so the section's
 * Layout setting changes nothing while they're picked: the editor hides Layout
 * for them. Measured 2026-12-19 by rendering every design with every Layout
 * option at 1280px and 390px and comparing screenshots (Classic always uses
 * Layout). Re-measure when a design's CSS changes.
 */
const LAYOUT_IGNORED: Record<string, string[]> = {
  "addon-extras": ["rail"],
  "benefit-checklist": ["numbered", "panel", "tiles"],
  "bestseller-badge": ["ribbon", "seal", "tag"],
  "blog-posts": ["list"],
  "cart-timer": ["stack", "strip", "tab"],
  "complete-the-look": ["bundle", "editorial"],
  "delivery-promise": ["chip", "ticket", "timeline"],
  "empty-cart": ["list"],
  "feature-callouts": ["diagram", "overlay", "row"],
  "guarantee-seal": ["strip"],
  "how-it-works": ["arrows", "zigzag"],
  "ingredients": ["badges"],
  "limited-edition": ["tab"],
  "popularity-badge": ["headline", "medal"],
  "price-per-unit": ["banner", "receipt", "stat"],
  "purchase-counter": ["banner", "stat", "tag"],
  "sale-tiles": ["ladder", "stickers", "tickets"],
  "savings-price": ["card", "coupon", "headline"],
  "stock-urgency": ["strip", "tag"],
  "video-reels": ["list"],
  "video-spotlight": ["cinema", "overlay"],
  "whats-inside": ["packing", "unboxing", "zigzag"],
};

export const layoutIgnored = (type: string, look: unknown) =>
  typeof look === "string" && (LAYOUT_IGNORED[type]?.includes(look) ?? false);
