import { addToThemeUrl, findSection } from "../sections/catalog";
import { placementOf } from "../widgets/placement";
import { pathForFile, placedSections } from "./theme-placement.server";

type AdminGraphql = { graphql: (query: string) => Promise<Response> };

export interface AbPreview {
  /** A live-store page where the section is placed, or null. */
  previewUrl: string | null;
  /** On the live theme? null = the theme couldn't be read. */
  onTheme: boolean | null;
  /** Theme editor deep link that adds the block. */
  addUrl: string | null;
  /** Theme editor, opened on that page. */
  themeUrl: string | null;
}

export const NO_PREVIEW: AbPreview = { previewUrl: null, onTheme: null, addUrl: null, themeUrl: null };

/** Handle of a product to open for sections on product pages. */
async function newestProduct(admin: AdminGraphql, shopDomain: string): Promise<string | null> {
  try {
    const response = await admin.graphql(
      `#graphql
      query AbPreviewProduct { products(first: 1, sortKey: UPDATED_AT, reverse: true, query: "status:active") { nodes { handle } } }`,
    );
    const json = await response.json();
    return json.data?.products?.nodes?.[0]?.handle ?? null;
  } catch (error) {
    console.error(`A/B preview product failed for ${shopDomain}`, error);
    return null;
  }
}

/**
 * "See it live" data for sections in a running test: the live-theme page where each one is
 * placed (its usual template first), or that it isn't on the live theme at all.
 */
export async function abPreviews(
  admin: AdminGraphql,
  shopDomain: string,
  rows: { id: string; code: string; type: string; settings: unknown }[],
): Promise<Map<string, AbPreview>> {
  const out = new Map<string, AbPreview>();
  if (!rows.length) return out;
  const [placed, anyProduct] = await Promise.all([placedSections(admin), newestProduct(admin, shopDomain)]);
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  for (const row of rows) {
    const section = findSection(row.type);
    const files = placed?.get(row.code) ?? [];
    const usual = section ? `templates/${section.template}` : "";
    const ordered = [...files.filter((file) => file === `${usual}.json` || file.startsWith(`${usual}.`)), ...files];
    const product = placementOf(row.settings as Record<string, unknown>).products?.[0]?.handle ?? anyProduct;
    const path = ordered.map((file) => pathForFile(file, product)).find(Boolean) ?? null;
    out.set(row.id, {
      previewUrl: path ? `https://${shopDomain}${path}` : null,
      onTheme: placed ? files.length > 0 : null,
      addUrl: section ? addToThemeUrl(shopDomain, apiKey, section) : null,
      themeUrl: `https://${shopDomain}/admin/themes/current/editor${path ? `?previewPath=${encodeURIComponent(path)}` : ""}`,
    });
  }
  return out;
}
