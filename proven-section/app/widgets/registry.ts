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
  return base;
}

/** Text settings merchants can translate. */
export function translatableIds(type: string): string[] {
  return (WIDGET_DEFS[type]?.settings ?? [])
    .filter((setting) =>
      ["text", "textarea", "richtext", "inline_richtext"].includes(setting.type),
    )
    .map((setting) => setting.id!)
    .filter(Boolean);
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
};
