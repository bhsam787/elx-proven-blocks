import type { CardProduct } from "../../cart-core/src/types";
import type { UiTextKey } from "../../cart-core/src/translations";

/** UI state the renderer reads (owned by behavior.ts / preview.ts). */
export interface RenderState {
  discountOpen?: boolean;
  discountValue?: string;
  discountError?: string;
  noteOpen?: boolean;
  /** Line keys / block ids with a request in flight. */
  busy?: Record<string, boolean>;
  /** Errors per line key (e.g. "Only 2 left"). */
  lineErrors?: Record<string, string>;
  /** Variant ids just added from an upsell or gift (shows "Added"). */
  added?: Record<string, boolean>;
  /** Selected variant per upsell card ("<blockId>:<productId>" → variant id). */
  variants?: Record<string, number>;
  /** Notice block id whose popover is open. */
  popover?: string | null;
  /** Reservation end (ms since epoch). */
  reserveEnd?: number;
  /** Bundle gift just taken out because its offer isn't complete any more (its title). */
  giftGone?: string;
  /** Clock for countdowns (ms). */
  now?: number;
}

export interface RenderContext {
  /** Formats presentment minor units. */
  money(cents: number): string;
  /** Presentment units per shop-currency unit (Shopify.currency.rate). */
  rate: number;
  locale?: string;
  /** Market handle (rewards thresholds per market). */
  market?: string;
  /** Presentment currency ISO code (rewards thresholds per currency). */
  currency?: string;
  /** A built-in word, translated. */
  ui(word: UiTextKey): string;
  routes: { root: string; cart: string; checkout: string };
  device: "desktop" | "phone";
  /** Products for upsell and gift blocks, by block id. */
  products: Record<string, CardProduct[]>;
  /** The add-on product per add-on block id. */
  addons: Record<string, CardProduct | undefined>;
  /** Payment type SVG markup (from Liquid, trusted). */
  paymentIcons?: string[];
  /** Inventory left per variant id (only tracked, deny-oversell variants; from the embed). */
  stock?: Record<string, number>;
  /** Express checkout buttons are available (storefront slot, or preview mock). */
  express?: boolean;
  state: RenderState;
  /** Admin preview: placeholders where storefront data is missing. */
  preview?: boolean;
  /** Admin preview: the block being edited is shown even when its rules hide it for this cart. */
  reveal?: string;
}
