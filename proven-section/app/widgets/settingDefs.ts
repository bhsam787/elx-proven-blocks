/**
 * The settings lists of the section types and what is worked out from them, without the lists
 * themselves: all 79 together weigh 580 KB. The server knows every one (registry.ts registers
 * them); a page in the browser registers only the section it is about, from its loader's data.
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

export type Settings = Record<string, unknown>;

const known = new Map<string, SettingDef[]>();

/** Makes a section's settings list known here. The first one stays: a page's shorter list never replaces the server's (`replace`: registry.ts, also after a list was edited while the dev server runs). */
export function registerDefs(type: string, defs: SettingDef[], replace = false) {
  if (replace || !known.has(type)) known.set(type, defs);
}

/** A section's settings list ([] for an unknown type). */
export const defsOf = (type: string): SettingDef[] => known.get(type) ?? [];

export function defaultSettings(type: string): Settings {
  const settings: Settings = {};
  for (const setting of defsOf(type)) {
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

/** Text fields that hold keys, tags, dates or numbers, not words shoppers read. */
const TECHNICAL = /(^|_)metafield(_key)?(_\d+)?$|(^|_)tags?(_\d+)?$|_handle$|^(start|end)_(at|date)$|^thresholds$|^url_param$|^phone$/;

/** Text settings merchants can translate. */
export function translatableIds(type: string): string[] {
  return defsOf(type)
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
