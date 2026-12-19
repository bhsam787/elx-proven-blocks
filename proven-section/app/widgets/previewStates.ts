/**
 * Moments a shopper only sees after doing something (goal reached, code copied,
 * countdown ended…). The editor's preview bar offers them under "Show:" so the
 * merchant can see and edit those texts. The chosen value reaches the section as
 * `window.PS_PREVIEW_STATE` / `PS.previewState` (preview only; never on the store);
 * the section draws that moment instead of its normal first state.
 * Add an entry only when the section's code handles it.
 */
export type PreviewState = { value: string; label: string };

const STATES: Record<string, PreviewState[]> = {
  "free-shipping-bar": [
    { value: "reached", label: "Goal reached" },
    { value: "empty", label: "Empty cart" },
  ],
  "free-gift-progress": [
    { value: "reached", label: "Gift unlocked" },
    { value: "added", label: "Gift in the cart" },
    { value: "empty", label: "Empty cart" },
  ],
  "second-item-offer": [
    { value: "added", label: "After adding 2" },
    { value: "cart", label: "Cart page reminder" },
  ],
  "promo-code-box": [{ value: "copied", label: "After copying the code" }],
  "sale-countdown": [{ value: "ended", label: "After it ends" }],
  "stock-urgency": [
    { value: "low", label: "Low stock" },
    { value: "plenty", label: "Plenty in stock" },
  ],
  "compatibility-check": [
    { value: "fits", label: "It fits" },
    { value: "nofit", label: "It doesn't fit" },
    { value: "short", label: "Search too short" },
  ],
  "discount-applied": [{ value: "other", label: "A code not on your list" }],
};

/** The extra moments the editor can show for this section ("" = normal, always offered). */
export function previewStatesFor(type: string): PreviewState[] {
  return STATES[type] ?? [];
}
