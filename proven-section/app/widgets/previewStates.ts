/**
 * Moments a shopper only sees after doing something (goal reached, code copied,
 * countdown ended…). The editor's preview bar offers them under "Show:" so the
 * merchant can see and edit those texts. The chosen value reaches the section as
 * `window.PS_PREVIEW_STATE` / `PS.previewState` (preview only; never on the store);
 * the section draws that moment instead of its normal first state.
 * Add an entry only when the section's code handles it.
 */
import { fieldApplies } from "./showIf";

/** `show_if`: offered only when the settings match (same rules as setting defs). */
export type PreviewState = { value: string; label: string; show_if?: Record<string, unknown> };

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
  "promo-code-box": [
    { value: "copied", label: "After copying the code" },
    { value: "before", label: "Before start" },
  ],
  "sale-countdown": [
    { value: "before", label: "Before start" },
    { value: "ended", label: "After it ends" },
  ],
  "promo-banner": [{ value: "before", label: "Before start" }],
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
  "personal-welcome": [{ value: "guest", label: "Not logged in", show_if: { guest_message: "$set" } }],
  // Closed dropdown: the preview shows it closed like the store; this opens it to see the steps.
  "care-guide": [{ value: "open", label: "Guide opened", show_if: { display: "closed" } }],
  // Layers shoppers only see after an action: drawn over the page right away.
  "added-popup": [{ value: "added", label: "After add to cart" }],
  "atc-cheer": [{ value: "added", label: "After add to cart" }],
  "exit-intent": [{ value: "open", label: "Popup opened" }],
  "size-guide": [{ value: "open", label: "Drawer open" }],
  "product-finder": [{ value: "result", label: "Result", show_if: { mode: "quiz" } }],
};

/** The moment the editor opens on ("" = the section as shoppers first see it). */
const DEFAULT_STATE: Record<string, string> = {};
export function defaultPreviewState(type: string): string {
  return DEFAULT_STATE[type] ?? "";
}

/** The extra moments the editor can show for this section ("" = normal, always offered). */
export function previewStatesFor(type: string, settings: Record<string, unknown> = {}): PreviewState[] {
  return (STATES[type] ?? []).filter((state) => fieldApplies({ type: "select", show_if: state.show_if } as never, settings));
}
