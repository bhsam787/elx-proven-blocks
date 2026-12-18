import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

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
        files(filenames: ["config/settings_data.json", "sections/header-group.json"], first: 2) {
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

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function themeStyleFrom(name: string, settingsData: Json | null, headerGroup: Json | null): ThemeStyle | null {
  if (!settingsData) return null;
  // `current` is the settings object, or the name of a preset.
  const current = settingsData.current;
  const presets = (settingsData.presets ?? {}) as Record<string, Json>;
  const settings = (typeof current === "string" ? presets[current] : (current as Json)) ?? {};
  const schemes = (settings.color_schemes ?? {}) as Record<string, Json>;
  const schemeIds = Object.keys(schemes);
  const scheme = (id: string | undefined) => schemeColors(id && schemes[id] ? schemes[id] : undefined);
  // The page's own colours: the first scheme (Dawn "scheme-1", Horizon "scheme-1"); older themes use flat keys.
  const page = schemeIds.length
    ? scheme(schemeIds[0])
    : {
        background: color(first(settings, ["colors_background_1", "color_background"])),
        text: color(first(settings, ["colors_text", "color_text"])),
        heading: color(first(settings, ["colors_text", "color_text"])),
        buttonBackground: color(first(settings, ["colors_accent_1", "color_button"])),
        buttonText: color(first(settings, ["colors_solid_button_labels", "color_button_text"])),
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
    bodySize: bodyScale ? Math.round(15 * (bodyScale / 100) * 10) / 10 : undefined,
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
      style.header = { background: sectionScheme.background, text: sectionScheme.text };
    } else if (/announcement/.test(type) && !style.announcement) {
      const blocks = Object.values((section.blocks ?? {}) as Record<string, Json>).filter((block) => !block?.disabled);
      const text = blocks.map((block) => str((block.settings as Json | undefined)?.text)).find(Boolean);
      if (text) style.announcement = { text: plain(text), background: sectionScheme.background, color: sectionScheme.text };
    }
  }
  return style;
}

export async function readThemeStyle(admin: AdminApiContext): Promise<ThemeStyle | null> {
  try {
    const response = await admin.graphql(QUERY);
    const { data } = (await response.json()) as {
      data?: { themes?: { nodes?: { name: string; files?: { nodes?: { filename: string; body?: { content?: string } }[] } }[] } };
    };
    const theme = data?.themes?.nodes?.[0];
    if (!theme) return null;
    const file = (name: string) => parse(theme.files?.nodes?.find((node) => node.filename === name)?.body?.content);
    return themeStyleFrom(theme.name, file("config/settings_data.json"), file("sections/header-group.json"));
  } catch (error) {
    console.error("Preview theme style failed", error);
    return null;
  }
}
