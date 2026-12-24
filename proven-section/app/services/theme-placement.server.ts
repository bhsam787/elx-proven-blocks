/**
 * Where each section (widget code) is placed on the LIVE theme: reads the main
 * theme's JSON templates and section groups (read_themes) and finds our
 * "proven-section" app blocks by their Section ID setting. Used by the A/B tests
 * page so its preview links open a page where the section really is.
 */
type AdminGraphql = { graphql: (query: string) => Promise<Response> };

const QUERY = `#graphql
  query AbPlacedSections {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        files(filenames: ["templates/*.json", "sections/*.json"], first: 250) {
          nodes { filename body { ... on OnlineStoreThemeFileBodyText { content } } }
        }
      }
    }
  }
`;

/** A theme file that holds the section, e.g. "templates/product.json" or "sections/header-group.json". */
export type PlacedFile = string;

const parse = (content: string | undefined): unknown => {
  if (!content) return null;
  try {
    return JSON.parse(content.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ""));
  } catch {
    return null;
  }
};

/** Section IDs of every enabled ELX section block anywhere in a theme JSON file (blocks can be nested). */
function codesIn(node: unknown, found: Set<string>, disabled = false) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((child) => codesIn(child, found, disabled));
    return;
  }
  const item = node as Record<string, unknown>;
  const off = disabled || item.disabled === true;
  const settings = item.settings as Record<string, unknown> | undefined;
  if (!off && typeof item.type === "string" && item.type.includes("/blocks/proven-section/")) {
    const code = typeof settings?.widget_id === "string" ? settings.widget_id.trim().toUpperCase() : "";
    if (code) found.add(code);
  }
  for (const [key, value] of Object.entries(item)) if (key !== "settings") codesIn(value, found, off);
}

/** code → theme files it is placed in (live theme only). Null when the theme couldn't be read. */
export async function placedSections(admin: AdminGraphql): Promise<Map<string, PlacedFile[]> | null> {
  try {
    const response = await admin.graphql(QUERY);
    const json = (await response.json()) as {
      data?: { themes?: { nodes?: { files?: { nodes?: { filename: string; body?: { content?: string } }[] } }[] } };
    };
    const files = json.data?.themes?.nodes?.[0]?.files?.nodes;
    // Every theme has templates/index.json: without it the read failed (don't claim "not placed").
    if (!files?.some((file) => file.filename === "templates/index.json")) return null;
    const placed = new Map<string, PlacedFile[]>();
    for (const file of files) {
      const found = new Set<string>();
      codesIn(parse(file.body?.content), found);
      for (const code of found) placed.set(code, [...(placed.get(code) ?? []), file.filename]);
    }
    return placed;
  } catch (error) {
    console.error("Reading theme placements failed", error);
    return null;
  }
}

/**
 * A store path that renders this theme file: alternate templates through `?view=`
 * (product.alt.json → /products/x?view=alt). Section groups (header/footer) are on every page.
 */
export function pathForFile(file: PlacedFile, product: string | null): string | null {
  if (file.startsWith("sections/")) return "/";
  const match = /^templates\/([a-z_]+)(?:\.([^/]+))?\.json$/.exec(file);
  if (!match) return null;
  const [, kind, suffix] = match;
  const base: Record<string, string | null> = {
    index: "/",
    product: product ? `/products/${product}` : null,
    collection: "/collections/all",
    list_collections: "/collections",
    cart: "/cart",
    search: "/search?q=a",
    blog: "/blogs/news",
    page: "/pages/contact",
  };
  const path = base[kind];
  if (!path) return null;
  if (!suffix) return path;
  return `${path}${path.includes("?") ? "&" : "?"}view=${encodeURIComponent(suffix)}`;
}

const PRODUCT_TEMPLATES = `#graphql
  query BundleBlockPlacement {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        name
        files(filenames: ["templates/product*.json"], first: 100) {
          nodes { filename body { ... on OnlineStoreThemeFileBodyText { content } } }
        }
      }
    }
  }
`;

/** An enabled "ELX Bundle" block: its own setting tells it from other apps' blocks that are also called "bundle". */
export function hasBundleBlock(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(hasBundleBlock);
  const item = node as Record<string, unknown>;
  if (item.disabled === true) return false;
  if (typeof item.type === "string" && item.type.includes("/blocks/bundle/") && "bundle_id" in ((item.settings as object | undefined) ?? {})) return true;
  return Object.entries(item).some(([key, value]) => key !== "settings" && hasBundleBlock(value));
}

export interface BundlePlacement {
  /** On a product page template of the live theme? null = the theme couldn't be read. */
  placed: boolean | null;
  themeName: string | null;
  /** The template it is on (the default one first). */
  file: PlacedFile | null;
}

export async function bundleBlockPlacement(admin: AdminGraphql): Promise<BundlePlacement> {
  try {
    const response = await admin.graphql(PRODUCT_TEMPLATES);
    const json = (await response.json()) as {
      data?: { themes?: { nodes?: { name?: string; files?: { nodes?: { filename: string; body?: { content?: string } }[] } }[] } };
    };
    const theme = json.data?.themes?.nodes?.[0];
    const themeName = theme?.name ?? null;
    const files = theme?.files?.nodes ?? [];
    if (!files.length) return { placed: null, themeName, file: null };
    const on = files.filter((file) => hasBundleBlock(parse(file.body?.content))).map((file) => file.filename);
    const file = on.find((name) => name === "templates/product.json") ?? on[0] ?? null;
    return { placed: Boolean(file), themeName, file };
  } catch (error) {
    console.error("Reading the bundle block placement failed", error);
    return { placed: null, themeName: null, file: null };
  }
}
