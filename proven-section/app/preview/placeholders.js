/**
 * Placeholder photos: a merchant's own section shows our sample photos in previews while it has no
 * photo, video, product or collection of its own (user, 2026-12-29: the form stays blank, nothing is
 * filled in for them). Previews only: never saved, never on the store. The first own pick ends it.
 */
const PLACEHOLDERS = new Set([
  "before-after", "bento-gallery", "category-cards", "customer-photos", "empty-cart", "hero-slideshow", "ingredients", "product-finder", "promo-banner",
  "scenario-switcher", "shop-the-look", "split-hero", "story-circles", "video-reels", "video-spotlight", "whats-inside", "why-loved",
]);
const MEDIA = new Set(["image_picker", "video", "video_url", "product", "product_list", "collection"]);

/** @param {string} type @param {Record<string, unknown>} settings @param {{ type: string, id?: string }[]} defs */
export function usesPlaceholders(type, settings, defs) {
  if (!PLACEHOLDERS.has(type)) return false;
  return !defs.some(({ type: kind, id = "" }) => {
    const counts = MEDIA.has(kind) || /^video(_url)?(_\d+)?$/.test(id) || (type === "category-cards" && /^title_\d+$/.test(id));
    const value = settings[id];
    return counts && (Array.isArray(value) ? value.length > 0 : String(value ?? "").trim() !== "");
  });
}
