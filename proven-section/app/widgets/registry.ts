import { DESIGN_KEY } from "./design";
import { cleanPlacement, PLACE_KEY } from "./placement";
/**
 * Widget types and their settings forms. Each definition is the settings
 * list the theme block used to have (Shopify schema format), now edited in
 * the app: app/widgets/defs/<type>.json.
 */
export interface SettingDef {
  type: string;
  id?: string;
  label?: string;
  content?: string;
  info?: string;
  default?: unknown;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  limit?: number;
  placeholder?: string;
  /**
   * Editor only: show this field only when it applies. Each key is another setting id;
   * the value is what it must be (true/false, one value, or a list of values). The
   * special key "$text" shows it when any text setting contains that string
   * (e.g. "{amount}"); "$any": [rule, …] passes when one rule does; the value "$set" means "not blank". All keys must match.
   */
  show_if?: Record<string, unknown>;
}


export interface WidgetDef {
  name: string;
  settings: SettingDef[];
}

const files = import.meta.glob<WidgetDef>("./defs/*.json", {
  eager: true,
  import: "default",
});

export const WIDGET_DEFS: Record<string, WidgetDef> = Object.fromEntries(
  Object.entries(files).map(([file, def]) => [
    file.replace(/^.*\/(.+)\.json$/, "$1"),
    def,
  ]),
);

export type Settings = Record<string, unknown>;

export function defaultSettings(type: string): Settings {
  const def = WIDGET_DEFS[type];
  const settings: Settings = {};
  for (const setting of def?.settings ?? []) {
    if (!setting.id) continue;
    settings[setting.id] =
      setting.default ??
      (setting.type === "checkbox"
        ? false
        : setting.type === "range"
          ? setting.min
          : setting.type === "product_list"
            ? []
            : "");
  }
  return settings;
}

/** Only known settings, with defaults for anything missing. */
export function cleanSettings(type: string, input: Settings): Settings {
  const base = defaultSettings(type);
  for (const key of Object.keys(base)) {
    if (key in input) base[key] = input[key];
  }
  // The Design tab's styles ride along with the settings.
  const design = input?.[DESIGN_KEY];
  if (design && typeof design === "object") base[DESIGN_KEY] = design;
  // So do its tags and "Show on" rules (Placement tab).
  const place = cleanPlacement(input?.[PLACE_KEY]);
  if (place) base[PLACE_KEY] = place;
  return base;
}

/** Text fields that hold keys, tags, dates or numbers, not words shoppers read. */
const TECHNICAL = /(^|_)metafield(_key)?(_\d+)?$|(^|_)tags?(_\d+)?$|_handle$|^(start|end)_(at|date)$|^thresholds$|^url_param$|^phone$/;

/** Text settings merchants can translate. */
export function translatableIds(type: string): string[] {
  return (WIDGET_DEFS[type]?.settings ?? [])
    .filter((setting) =>
      ["text", "textarea", "richtext", "inline_richtext"].includes(setting.type),
    )
    .map((setting) => setting.id!)
    .filter((id) => id && !TECHNICAL.test(id));
}

/** Whether a text setting has words in it (rich text: not just empty tags). */
export const hasText = (value: unknown): value is string =>
  typeof value === "string" && value.replace(/<[^>]+>/g, "").trim() !== "";

/**
 * The translations that count: filled in, for a translatable field whose main text
 * (in `source`) is filled in too. So a cleared text or a removed list item doesn't
 * live on in the other languages.
 */
export function usableTranslations(
  type: string,
  source: Settings,
  translations: unknown,
): Record<string, Record<string, string>> {
  const ids = translatableIds(type).filter((id) => hasText(source[id]));
  const out: Record<string, Record<string, string>> = {};
  for (const [locale, values] of Object.entries((translations ?? {}) as Record<string, Settings | null>)) {
    if (!/^[a-zA-Z0-9-]{2,12}$/.test(locale) || !values || typeof values !== "object") continue;
    const kept: Record<string, string> = {};
    for (const id of ids) {
      const value = values[id];
      if (hasText(value)) kept[id] = value;
    }
    if (Object.keys(kept).length) out[locale] = kept;
  }
  return out;
}

/** Three-letter code prefixes: what merchants see in widget IDs. */
export const CODE_PREFIX: Record<string, string> = {
  "announcement-bar": "BAR",
  "benefit-checklist": "BEN",
  "bestseller-badge": "BST",
  "bundle-picker": "BND",
  "category-cards": "CAT",
  "comparison-table": "CMP",
  "complete-the-look": "CTL",
  "delivery-promise": "DLV",
  "feature-callouts": "FTR",
  "fit-confidence": "FIT",
  "free-shipping-bar": "FSB",
  "review-highlights": "REV",
  "savings-price": "SAV",
  "stock-urgency": "STK",
  "trust-badges": "TRS",
  "video-spotlight": "VID",
  "details-accordion": "ACC",
  "guarantee-seal": "GUA",
  "sticky-atc": "STY",
  "sale-countdown": "CNT",
  "quality-highlights": "QLT",
  "why-loved": "WHY",
  "promo-banner": "PRM",
  "price-per-unit": "PPU",
  "product-tabs": "TAB",
  "store-rating": "RTG",
  "popularity-badge": "POP",
  "purchase-counter": "SLD",
  "press-logos": "PRS",
  "certified-seals": "SEA",
  "limited-edition": "LTD",
  "pickup-highlight": "PIK",
  "sale-tiles": "OFF",
  "expert-pick": "EXP",
  "customer-photos": "UGC",
  "results-timeline": "TML",
  "whats-inside": "BOX",
  "care-guide": "CAR",
  "article-summary": "SUM",
  "spec-meters": "MTR",
  "info-tooltips": "TIP",
  "option-guide": "OPT",
  "scenario-switcher": "SCN",
  "compatibility-check": "CHK",
  "size-guide": "SIZ",
  "subscribe-save": "SUB",
  "free-gift-progress": "GFT",
  "cart-savings": "CSV",
  "cart-timer": "HLD",
  "promo-code-box": "COD",
  "free-returns": "RET",
  "second-item-offer": "DUO",
  "added-popup": "ADD",
  "atc-cheer": "YAY",
  "exit-intent": "EXI",
  "discount-applied": "DSC",
  "personal-welcome": "HEY",
  "jump-nav": "JMP",
  "sold-out-alternatives": "ALT",
  "recently-viewed": "RCV",
  "shop-the-look": "LOK",
  "product-finder": "FND",
  "split-hero": "HRO",
  // Popular sections (app/sections/popular.ts)
  "faq": "FAQ",
  "hero-slideshow": "SLS",
  "before-after": "BAF",
  "addon-extras": "XTR",
  "stats-counter": "NUM",
  "text-marquee": "MRQ",
  "how-it-works": "HOW",
  "ingredients": "ING",
  "video-reels": "RLS",
  "blog-posts": "BLG",
  "spec-table": "SPC",
  "chat-button": "CHT",
  "bento-gallery": "BNT",
  "empty-cart": "EMC",
  "product-spotlight": "SPT",
  "story-circles": "CIR",
};
