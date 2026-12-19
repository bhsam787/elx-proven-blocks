import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** TEMPORARY (development only): what each theme read returned, for debugging the preview. */
export function debugNote(entry: Record<string, unknown>) {
  if (process.env.NODE_ENV === "production") return;
  try {
    appendFileSync(join(tmpdir(), "elx-theme-debug.log"), JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
  } catch {
    // debugging only
  }
}

/**
 * The live theme's look, for the editor preview: fonts, colours, page width,
 * button radius, header colours and the announcement bar. Read from the main
 * theme's settings_data.json and header group (read_themes), so the preview's
 * page around a section looks like the merchant's store. Works with Dawn-family
 * and Horizon-family setting names; anything missing keeps the preview's own.
 */
export interface ThemeStyle {
  name: string;
  bodyFont?: ThemeFont;
  headingFont?: ThemeFont;
  /** Google Fonts stylesheet for the fonts above (most Shopify library fonts are there). */
  fontsHref?: string;
  /** Body text size in px (theme's body scale). */
  bodySize?: number;
  /** Heading size factor (theme's heading scale, 1 = 100%). */
  headingScale?: number;
  background?: string;
  text?: string;
  heading?: string;
  buttonBackground?: string;
  buttonText?: string;
  buttonRadius?: number;
  cardRadius?: number;
  pageWidth?: number;
  header?: { background?: string; text?: string };
  announcement?: { text: string; background?: string; color?: string };
  footer?: { background?: string; text?: string };
  /** The header's menu handle (theme setting, usually "main-menu"). */
  menuHandle?: string;
  /** The header menu's top-level links (needs read_online_store_navigation; else collections are shown). */
  menu?: string[];
  /** Country/currency and language switchers in the header. */
  switchers?: { country: boolean; language: boolean };
  /** Product cards: theme card style and what the collection grid shows on them. */
  card?: { style: "card" | "standard"; align: "left" | "center" | "right"; vendor: boolean; rating: boolean; quickAdd: "none" | "standard" | "bulk" };
  /** Collection page: filter and sort bar, products per row. */
  collection?: { filtering: boolean; filterType: string; sorting: boolean; columns: number; columnsMobile: number };
}

export interface ThemeFont {
  family: string;
  weight: number;
  italic: boolean;
}

const QUERY = `#graphql
  query PreviewTheme {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        name
        files(filenames: ["config/settings_data.json", "sections/header-group.json", "sections/footer-group.json", "templates/collection.json"], first: 4) {
          nodes { filename body { ... on OnlineStoreThemeFileBodyText { content } } }
        }
      }
    }
  }
`;

type Json = Record<string, unknown>;

/** Theme JSON files may start with a /* … *\/ comment. */
const parse = (content: string | undefined): Json | null => {
  if (!content) return null;
  try {
    return JSON.parse(content.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "")) as Json;
  } catch {
    return null;
  }
};

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
const num = (value: unknown) => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const first = (settings: Json | undefined, keys: string[]) => {
  for (const key of keys) {
    const value = str(settings?.[key]);
    if (value) return value;
  }
  return undefined;
};

/** A colour the preview can use (hex, rgb… but no blank or gradient). */
const color = (value: string | undefined) => (value && /^(#|rgb|hsl)/i.test(value) ? value : undefined);

const UPPER = new Set(["dm", "ibm", "pt", "eb", "im", "ui", "jp", "kr", "sc", "tc"]);

/** Shopify font handle ("jost_n4", "dm_sans_i7") → Google family + weight. */
export function fontFromHandle(handle: string | undefined): ThemeFont | undefined {
  const match = handle?.match(/^([a-z0-9_]+)_([ni])([1-9])$/i);
  if (!match) return undefined;
  const family = match[1]
    .split("_")
    .map((word) => (UPPER.has(word.toLowerCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
  return { family, weight: Number(match[3]) * 100, italic: match[2].toLowerCase() === "i" };
}

function fontsHref(fonts: (ThemeFont | undefined)[]) {
  const families = new Map<string, Set<number>>();
  for (const font of fonts) {
    if (!font) continue;
    const weights = families.get(font.family) ?? new Set<number>([400, 700]);
    weights.add(font.weight);
    families.set(font.family, weights);
  }
  if (!families.size) return undefined;
  const query = [...families]
    .map(([family, weights]) => `family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@${[...weights].sort((a, b) => a - b).join(";")}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

/** Horizon page widths are names; Dawn's is a number of px. */
const PAGE_WIDTHS: Record<string, number> = { narrow: 1200, normal: 1400, wide: 1600 };

function schemeColors(scheme: Json | undefined) {
  const settings = (scheme?.settings ?? scheme) as Json | undefined;
  if (!settings) return {};
  const background = color(first(settings, ["background"]));
  const text = color(first(settings, ["text", "foreground"]));
  return {
    background,
    text,
    heading: color(first(settings, ["foreground_heading", "heading", "text"])) ?? text,
    buttonBackground: color(first(settings, ["button", "primary_button_background", "primary"])),
    buttonText: color(first(settings, ["button_label", "primary_button_text"])),
  };
}

const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function themeStyleFrom(
  name: string,
  settingsData: Json | null,
  headerGroup: Json | null,
  collectionTemplate: Json | null = null,
  footerGroup: Json | null = null,
): ThemeStyle | null {
  if (!settingsData) return null;
  // `current` is the settings object, or the name of a preset.
  const current = settingsData.current;
  const presets = (settingsData.presets ?? {}) as Record<string, Json>;
  const settings = (typeof current === "string" ? presets[current] : (current as Json)) ?? {};
  // Newer Horizon themes (Tinker…) keep colours in a palette that other settings point at:
  // "{{ settings.color_palette.background }}". Follow those references.
  const resolve = (value: unknown, depth = 0): string | undefined => {
    const text = str(value);
    const ref = text?.match(/^\{\{\s*settings\.([\w.]+)\s*\}\}$/);
    if (!ref || depth > 3) return text;
    const [key, sub] = ref[1].split(".");
    return resolve(sub ? (settings[key] as Json | undefined)?.[sub] : settings[key], depth + 1);
  };
  const tone = (value: unknown) => color(resolve(value));
  const schemes = (settings.color_schemes ?? {}) as Record<string, Json>;
  const schemeIds = Object.keys(schemes);
  const scheme = (id: string | undefined) => schemeColors(id && schemes[id] ? schemes[id] : undefined);
  // The page's own colours: the first scheme (Dawn "scheme-1", Horizon "scheme-1"); older themes use flat keys.
  const page = schemeIds.length
    ? scheme(schemeIds[0])
    : {
        background: tone(settings.page_background_color) ?? color(first(settings, ["colors_background_1", "color_background"])),
        text: tone(settings.page_text_color) ?? color(first(settings, ["colors_text", "color_text"])),
        heading: tone(settings.page_text_color) ?? color(first(settings, ["colors_text", "color_text"])),
        buttonBackground:
          tone(settings.palette_primary_button_background) ?? color(first(settings, ["colors_accent_1", "color_button"])),
        buttonText:
          tone(settings.palette_primary_button_text) ?? color(first(settings, ["colors_solid_button_labels", "color_button_text"])),
      };

  const bodyFont = fontFromHandle(first(settings, ["type_body_font", "body_font"]));
  const headingFont = fontFromHandle(first(settings, ["type_header_font", "type_heading_font", "heading_font"])) ?? bodyFont;
  const bodyScale = num(settings.body_scale);
  const widthSetting = settings.page_width;
  const pageWidth = num(widthSetting) ?? (typeof widthSetting === "string" ? PAGE_WIDTHS[widthSetting] : undefined);

  const style: ThemeStyle = {
    name,
    bodyFont,
    headingFont,
    fontsHref: fontsHref([bodyFont, headingFont]),
    bodySize: bodyScale ? Math.round(15 * (bodyScale / 100) * 10) / 10 : num(settings.type_size_paragraph),
    headingScale: num(settings.heading_scale) ? num(settings.heading_scale)! / 100 : undefined,
    ...page,
    buttonRadius: num(settings.buttons_radius ?? settings.button_border_radius_primary ?? settings.button_border_radius),
    cardRadius: num(settings.card_corner_radius ?? settings.product_card_corner_radius),
    pageWidth: pageWidth && pageWidth >= 800 && pageWidth <= 2400 ? pageWidth : undefined,
  };

  // Header and announcement bar colours and text, from the header group.
  const sections = (headerGroup?.sections ?? {}) as Record<string, Json>;
  for (const section of Object.values(sections)) {
    if (section?.disabled) continue;
    const type = String(section?.type ?? "");
    const sectionSettings = (section.settings ?? {}) as Json;
    const sectionScheme = scheme(first(sectionSettings, ["color_scheme", "color_scheme_top", "menu_color_scheme"]));
    if (type === "header" && !style.header) {
      const blocks = Object.values((section.blocks ?? {}) as Record<string, Json>);
      const menuBlock = blocks.find((block) => /menu/.test(String(block?.type ?? "")));
      style.header = {
        background: sectionScheme.background ?? tone(sectionSettings.background_color_top ?? sectionSettings.background_color),
        text: sectionScheme.text ?? tone(sectionSettings.text_color) ?? style.text,
      };
      style.menuHandle = str(sectionSettings.menu) ?? str((menuBlock?.settings as Json | undefined)?.menu);
      style.switchers = {
        country: bool(sectionSettings.enable_country_selector ?? sectionSettings.show_country, false),
        language: bool(sectionSettings.enable_language_selector ?? sectionSettings.show_language, false),
      };
    } else if (/announcement/.test(type) && !style.announcement) {
      const blocks = Object.values((section.blocks ?? {}) as Record<string, Json>).filter((block) => !block?.disabled);
      const text = blocks.map((block) => str((block.settings as Json | undefined)?.text)).find(Boolean);
      if (text)
        style.announcement = {
          text: plain(text),
          background: sectionScheme.background ?? tone(sectionSettings.background_color),
          color: sectionScheme.text ?? tone(sectionSettings.text_color) ?? style.text,
        };
    }
  }

  // Footer colours (Dawn "footer", Horizon "footer"/"footer-utilities").
  const footer = Object.values((footerGroup?.sections ?? {}) as Record<string, Json>).find(
    (section) => !section?.disabled && /^footer/.test(String(section?.type ?? "")),
  );
  if (footer) {
    const footerSettings = (footer.settings ?? {}) as Json;
    const footerScheme = scheme(first(footerSettings, ["color_scheme"]));
    style.footer = {
      background: footerScheme.background ?? tone(footerSettings.background_color),
      text: footerScheme.text ?? tone(footerSettings.text_color) ?? style.text,
    };
  }

  // Product cards (theme settings) and the collection grid (its template's main section).
  const grid = Object.values((collectionTemplate?.sections ?? {}) as Record<string, Json>).find((section) =>
    /product-grid|main-collection/.test(String(section?.type ?? "")),
  );
  const gridSettings = (grid?.settings ?? {}) as Json;
  const quick = gridSettings.quick_add ?? (gridSettings.enable_quick_add === true ? "standard" : undefined);
  const align = str(settings.card_text_alignment);
  style.card = {
    style: settings.card_style === "card" ? "card" : "standard",
    align: align === "center" || align === "right" ? align : "left",
    vendor: bool(gridSettings.show_vendor, false),
    rating: bool(gridSettings.show_rating, false),
    quickAdd: quick === "standard" || quick === "bulk" ? quick : "none",
  };
  if (grid) {
    style.collection = {
      filtering: bool(gridSettings.enable_filtering, true),
      filterType: str(gridSettings.filter_type) ?? "horizontal",
      sorting: bool(gridSettings.enable_sorting, true),
      columns: Math.min(6, Math.max(1, num(gridSettings.columns_desktop) ?? 4)),
      columnsMobile: Math.min(2, Math.max(1, num(gridSettings.columns_mobile) ?? 2)),
    };
  }
  return style;
}

const MENU_QUERY = `#graphql
  query PreviewMenu($query: String!) {
    menus(first: 1, query: $query) { nodes { handle items { title } } }
  }
`;

/** The header menu's top-level titles; null without the navigation scope (the preview then shows collections). */
async function readMenu(admin: AdminApiContext, handle: string): Promise<string[] | null> {
  try {
    const response = await admin.graphql(MENU_QUERY, { variables: { query: `handle:${handle}` } });
    const { data } = (await response.json()) as { data?: { menus?: { nodes?: { items?: { title: string }[] }[] } } };
    const titles = (data?.menus?.nodes?.[0]?.items ?? []).map((item) => item.title).filter(Boolean);
    return titles.length ? titles.slice(0, 7) : null;
  } catch (error) {
    // No read_online_store_navigation yet (merchant hasn't granted it): collections instead.
    console.warn("Preview menu not read (navigation access not granted?)", (error as Error)?.message ?? error);
    return null;
  }
}

/** Why the live theme couldn't be read, per shop (shown in the editor). */
const themeErrors = new Map<string, string>();
export const themeReadError = (shop: string) => themeErrors.get(shop) ?? null;

export async function readThemeStyle(admin: AdminApiContext, shop = ""): Promise<ThemeStyle | null> {
  const fail = (reason: string) => {
    themeErrors.set(shop, reason);
    debugNote({ shop, ok: false, reason });
    console.warn(`Preview theme not read for ${shop}: ${reason}`);
    return null;
  };
  try {
    const response = await admin.graphql(QUERY);
    const { data } = (await response.json()) as {
      data?: { themes?: { nodes?: { name: string; files?: { nodes?: { filename: string; body?: { content?: string } }[] } }[] } };
    };
    const theme = data?.themes?.nodes?.[0];
    if (!theme) return fail("no published theme found");
    const file = (name: string) => parse(theme.files?.nodes?.find((node) => node.filename === name)?.body?.content);
    if (!file("config/settings_data.json")) return fail(`couldn't read the settings of "${theme.name}"`);
    const style = themeStyleFrom(
      theme.name,
      file("config/settings_data.json"),
      file("sections/header-group.json"),
      file("templates/collection.json"),
      file("sections/footer-group.json"),
    );
    if (style) {
      const menu = await readMenu(admin, style.menuHandle ?? "main-menu");
      if (menu) style.menu = menu;
    }
    if (style) themeErrors.delete(shop);
    debugNote({ shop, ok: Boolean(style), theme: theme.name, files: theme.files?.nodes?.map((node) => node.filename), style });
    return style;
  } catch (error) {
    const detail = error as { body?: { errors?: unknown }; message?: string };
    return fail(JSON.stringify(detail.body?.errors ?? detail.message ?? String(error)).slice(0, 300));
  }
}
