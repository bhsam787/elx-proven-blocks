import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { debugNote, readThemeStyle, type ThemeStyle } from "./theme-style.server";
import { scopeCss } from "../css/scope";
import { DESIGN_KEY, designCss } from "../widgets/design";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { previewDocument, sampleContext } from "../preview/renderer.server.js";
import stages from "../sections/stages.json";

/**
 * Previews render the real theme blocks with the merchant's own store: their
 * name, currency, a product with a photo, matching products and their
 * collections. Anything missing falls back to sample data.
 */
const STORE_QUERY = `#graphql
  query PreviewStore {
    shop { name currencyCode }
    products(first: 12, sortKey: UPDATED_AT, reverse: true, query: "status:active") {
      nodes {
        title
        vendor
        featuredMedia { preview { image { url altText } } }
        images(first: 4) { nodes { url altText } }
        priceRangeV2 { minVariantPrice { amount } }
        compareAtPriceRange { maxVariantCompareAtPrice { amount } }
      }
    }
    collections(first: 6, sortKey: UPDATED_AT, query: "collection_type:smart OR collection_type:custom") {
      nodes { title productsCount { count } image { url altText } }
    }
  }
`;

interface StoreData {
  shop: { name: string; currencyCode: string };
  products: {
    nodes: {
      title: string;
      vendor: string;
      featuredMedia: { preview: { image: { url: string } | null } | null } | null;
      images: { nodes: { url: string; altText: string | null }[] };
      priceRangeV2: { minVariantPrice: { amount: string } };
      compareAtPriceRange: { maxVariantCompareAtPrice: { amount: string } | null } | null;
    }[];
  };
  collections: {
    nodes: {
      title: string;
      productsCount: { count: number } | null;
      image: { url: string; altText: string | null } | null;
    }[];
  };
}

type Context = ReturnType<typeof sampleContext>;

const cache = new Map<string, { at: number; context: Context }>();
const errors = new Map<string, string>();

/** Why the store's own data couldn't load (development diagnostics). */
export function previewError(shop: string) {
  return errors.get(shop) ?? null;
}
const TTL = 10 * 60 * 1000;

const cents = (amount?: string | null) =>
  amount ? Math.round(Number(amount) * 100) : null;

function image(url: string, alt = "") {
  return { src: url, alt, width: 800, height: 800 };
}

/**
 * The preview context for this shop (products cached for a few minutes).
 * `freshTheme`: re-read the live theme's look (the editor does on each open);
 * `refresh`: re-read everything ("Refresh from my store").
 */
export async function storeContext(
  admin: AdminApiContext,
  shop: string,
  { freshTheme = false, refresh = false }: { freshTheme?: boolean; refresh?: boolean } = {},
): Promise<Context> {
  const hit = cache.get(shop);
  if (!refresh && hit && Date.now() - hit.at < TTL) {
    if (!freshTheme) return hit.context;
    const theme = await readThemeStyle(admin, shop);
    const context = { ...hit.context, theme: theme ?? undefined } as Context;
    cache.set(shop, { at: hit.at, context });
    return context;
  }

  let context = sampleContext();
  // The live theme's look (fonts, colours, width), read beside the products; a product
  // failure doesn't lose the theme.
  const themeRead = readThemeStyle(admin, shop);
  try {
    const response = await admin.graphql(STORE_QUERY);
    const { data } = (await response.json()) as { data?: StoreData };
    if (data) context = contextFrom(data);
    errors.delete(shop);
  } catch (error) {
    console.error(`Preview store data failed for ${shop}`, error);
    const detail = (error as { body?: { errors?: unknown }; message?: string });
    errors.set(shop, JSON.stringify(detail.body?.errors ?? detail.message ?? String(error)).slice(0, 600));
    debugNote({ shop, products: "failed", reason: errors.get(shop) });
  }
  const theme = await themeRead;
  if (theme) (context as Context & { theme?: ThemeStyle }).theme = theme;
  cache.set(shop, { at: Date.now(), context });
  return context;
}

function contextFrom(data: StoreData): Context {
  const withImages = data.products.nodes.filter(
    (product) => product.images.nodes.length > 0,
  );
  const main = withImages[0];
  const base = sampleContext({
    shopName: data.shop.name,
    currency: data.shop.currencyCode,
  });
  if (main) {
    const price = cents(main.priceRangeV2.minVariantPrice.amount) ?? 0;
    const compare = cents(main.compareAtPriceRange?.maxVariantCompareAtPrice?.amount);
    const images = main.images.nodes.map((node) => image(node.url, node.altText ?? main.title));
    // Without a real compare-at price, the sample keeps a 25% saving so
    // price-based sections still show something.
    const compareAt = compare && compare > price ? compare : Math.round(price / 0.75 / 100) * 100;
    Object.assign(base.product, {
      title: main.title,
      vendor: main.vendor,
      price,
      compare_at_price: compareAt,
      compare_at_price_max: compareAt,
      featured_image: images[0],
      // Four thumbnails from the product's own photos (repeated if fewer).
      images: Array.from({ length: 4 }, (_, index) => images[index % images.length]),
      media: images,
    });
    Object.assign(base.product.selected_or_first_available_variant, {
      price,
      compare_at_price: compareAt,
    });
    base.cart.items[0] = {
      ...base.cart.items[0],
      title: main.title,
      final_line_price: price,
      image: images[0],
    };
  }
  const others = withImages.slice(1, 5);
  others.forEach((product, index) => {
    const target = base.recommendations.products[index];
    if (!target) return;
    Object.assign(target, {
      title: product.title,
      price: cents(product.priceRangeV2.minVariantPrice.amount) ?? target.price,
      compare_at_price: cents(product.compareAtPriceRange?.maxVariantCompareAtPrice?.amount),
      featured_image: image(product.images.nodes[0].url, product.title),
    });
  });
  if (others[0]) {
    base.cart.items[1] = {
      ...base.cart.items[1],
      title: others[0].title,
      final_line_price: cents(others[0].priceRangeV2.minVariantPrice.amount) ?? 0,
      image: image(others[0].images.nodes[0].url),
    };
  }
  base.cart.total_price = base.cart.items.reduce((sum, item) => sum + item.final_line_price, 0);
  const collections = data.collections.nodes.filter((collection) => collection.image);
  collections.forEach((collection, index) => {
    const target = base.collections[index];
    if (!target) return;
    const picture = image(collection.image!.url, collection.title);
    Object.assign(target, {
      title: collection.title,
      products_count: collection.productsCount?.count ?? target.products_count,
      featured_image: picture,
      image: picture,
    });
  });
  return base;
}

/** The one demo store (photos in public/samples): marketing previews. */
export function showcaseContext(): Context {
  return sampleContext();
}

export type Stage = "product" | "cart" | "section" | "header" | "bare" | "mini";

/** Cards show the section alone, with no product page around it (user, 2026-12-03). */
export function thumbStage(): Stage {
  return "bare";
}

/** Library cards in Mobile view: the whole demo page around the section (a page section if it has none). */
export function phoneStage(id: string): Stage {
  const stage = stageFor(id);
  return stage === "bare" || stage === "mini" ? "section" : stage;
}

export function stageFor(id: string): Stage {
  return ((stages as Record<string, string>)[id] ?? "bare") as Stage;
}

/** The iframe document for one section. */
export async function sectionPreview(
  id: string,
  context: Context,
  {
    highlight = true,
    stage,
    settings,
    css,
    interactive = false,
    thumb = false,
    page,
  }: {
    highlight?: boolean;
    stage?: Stage;
    settings?: Record<string, unknown>;
    css?: string;
    interactive?: boolean;
    thumb?: boolean;
    /** Preview on this page type (product, collection, cart, index…): sets the stage and page context. */
    page?: string;
  } = {},
) {
  try {
    const html = await previewDocument(id, {
      context,
      stage: stage ?? stageFor(id),
      page,
      highlight,
      settings,
      // The widget's design (Design tab) first; custom CSS after it wins.
      css: [scopeCss(designCss(settings?.[DESIGN_KEY]), "PREVIEW"), css ?? ""].filter(Boolean).join("\n"),
      interactive,
      thumb,
    });
    // TEMPORARY (development only): keep the last editor preview to debug the theme look.
    if (!thumb && process.env.NODE_ENV !== "production") {
      debugNote({ preview: id, stage: stage ?? stageFor(id), page, hasTheme: Boolean((context as { theme?: unknown }).theme), themeCss: /demo-announce\{/.test(html) });
      writeFileSync(join(tmpdir(), "elx-last-preview.html"), html);
    }
    return html;
  } catch (error) {
    console.error(`Preview failed for ${id}`, error);
    return null;
  }
}
