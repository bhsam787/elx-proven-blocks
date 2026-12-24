import { shopLanguages } from "./locales.server";
import { readThemeStyle, type ThemeStyle } from "./theme-style.server";
import { scopeCss } from "../css/scope";
import { DESIGN_KEY, designCss } from "../widgets/design";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { previewDocument, sampleContext } from "../preview/renderer.server.js";
import stages from "../sections/stages.json";
import { WIDGET_DEFS } from "../widgets/registry";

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
        descriptionHtml
        featuredMedia { preview { image { url altText } } }
        images(first: 4) { nodes { url altText } }
        priceRangeV2 { minVariantPrice { amount } }
        compareAtPriceRange { maxVariantCompareAtPrice { amount } }
      }
    }
    collections(first: 6, sortKey: UPDATED_AT, query: "collection_type:smart OR collection_type:custom") {
      nodes { handle title productsCount { count } image { url altText } }
    }
  }
`;

interface StoreData {
  shop: { name: string; currencyCode: string };
  products: {
    nodes: {
      title: string;
      vendor: string;
      descriptionHtml: string | null;
      featuredMedia: { preview: { image: { url: string } | null } | null } | null;
      images: { nodes: { url: string; altText: string | null }[] };
      priceRangeV2: { minVariantPrice: { amount: string } };
      compareAtPriceRange: { maxVariantCompareAtPrice: { amount: string } | null } | null;
    }[];
  };
  collections: {
    nodes: {
      handle: string;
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
    const [theme, languages] = await Promise.all([readThemeStyle(admin, shop), shopLanguages(admin)]);
    const context = { ...hit.context, theme: theme ?? undefined, languages } as Context;
    cache.set(shop, { at: hit.at, context });
    return context;
  }

  let context = sampleContext();
  // The live theme's look (fonts, colours, width), read beside the products; a product
  // failure doesn't lose the theme.
  const themeRead = Promise.all([readThemeStyle(admin, shop), shopLanguages(admin)]);
  try {
    const response = await admin.graphql(STORE_QUERY);
    const { data } = (await response.json()) as { data?: StoreData };
    if (data) context = contextFrom(data);
    errors.delete(shop);
  } catch (error) {
    console.error(`Preview store data failed for ${shop}`, error);
    const detail = (error as { body?: { errors?: unknown }; message?: string });
    errors.set(shop, JSON.stringify(detail.body?.errors ?? detail.message ?? String(error)).slice(0, 600));
  }
  const [theme, languages] = await themeRead;
  context.languages = languages;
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
  // The page's own description: the product's, never the sample one (merino, €50).
  (base as { description?: string }).description = main ? (main.descriptionHtml ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240) : "";
  if (main) {
    const price = cents(main.priceRangeV2.minVariantPrice.amount) ?? 0;
    const compare = cents(main.compareAtPriceRange?.maxVariantCompareAtPrice?.amount);
    const images = main.images.nodes.map((node) => image(node.url, node.altText ?? main.title));
    // Only the product's real compare-at price: an invented saving on the
    // merchant's own product would mislead (QA M4, 2026-12-23).
    const compareAt = compare && compare > price ? compare : null;
    Object.assign(base.product, {
      title: main.title,
      description: main.descriptionHtml || base.product.description,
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
      handle: collection.handle,
      url: `/collections/${collection.handle}`,
      products_count: collection.productsCount?.count ?? target.products_count,
      featured_image: picture,
      image: picture,
    });
  });
  return base;
}

/** A product as the bundle editor knows it (app/bundles/lib.ts CatalogProduct). */
export interface PageProduct {
  id: string;
  title: string;
  image?: string | null;
  price: number;
  compareAt?: number | null;
  variants: { id: string; title: string; price: number; compareAt?: number | null; available: boolean }[];
}

/** The context with this collection as the page's collection (collection page previews). */
type PreviewCollection = { handle: string; title: string; url: string; products_count: number; featured_image: ReturnType<typeof image> | null; image: ReturnType<typeof image> | null };
const pickedCache = new Map<string, { at: number; collection: PreviewCollection | null }>();

/**
 * Collections the merchant picked in a "collection" setting (stored as handles) that the
 * preview's short collection list doesn't have: read from the store, so the picked
 * collection shows up in the preview like it does on the storefront.
 */
export async function withPickedCollections(
  admin: AdminApiContext,
  shop: string,
  context: Context,
  type: string,
  settings: Record<string, unknown>,
): Promise<Context> {
  const values = (WIDGET_DEFS[type]?.settings ?? []).filter((def) => def.type === "collection" && def.id).map((def) => settings[def.id!]);
  const have = new Set((context.collections as { handle?: string }[]).map((collection) => collection.handle));
  const wanted = [...new Set(values.flat().map((value) => String(value ?? "").trim()).filter((value) => /^[a-z0-9][a-z0-9-]*$/i.test(value)))]
    .filter((handle) => !have.has(handle))
    .slice(0, 24);
  if (!wanted.length) return context;
  const now = Date.now();
  const missing = wanted.filter((handle) => {
    const hit = pickedCache.get(`${shop}:${handle}`);
    return !hit || now - hit.at > TTL;
  });
  if (missing.length) {
    try {
      const response = await admin.graphql(
        `#graphql
        query PickedCollections($query: String!, $first: Int!) {
          collections(first: $first, query: $query) {
            nodes { handle title productsCount { count } image { url altText } }
          }
        }`,
        { variables: { query: missing.map((handle) => `handle:${handle}`).join(" OR "), first: missing.length } },
      );
      const { data } = (await response.json()) as { data?: { collections: { nodes: StoreData["collections"]["nodes"] } } };
      const found = new Map((data?.collections.nodes ?? []).map((node) => [node.handle, node]));
      for (const handle of missing) {
        const node = found.get(handle);
        const picture = node?.image ? image(node.image.url, node.title) : null;
        pickedCache.set(`${shop}:${handle}`, {
          at: now,
          collection: node
            ? { handle, title: node.title, url: `/collections/${handle}`, products_count: node.productsCount?.count ?? 0, featured_image: picture, image: picture }
            : null,
        });
      }
    } catch (error) {
      console.error(`Preview: picked collections not read for ${shop}`, error);
    }
  }
  const extra = wanted.map((handle) => pickedCache.get(`${shop}:${handle}`)?.collection).filter(Boolean) as PreviewCollection[];
  return extra.length ? ({ ...context, collections: [...(context.collections as unknown[]), ...extra] } as Context) : context;
}

export function withPageCollection(context: Context, title: string): Context {
  return { ...context, pageCollection: { handle: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), title } } as Context;
}

/**
 * The store page with another product on it (ELX Bundles: the product the merchant previews).
 * Variant ids are the real ones, so the theme form and the bundle widget agree.
 */
export function withPageProduct(context: Context, product: PageProduct, others: PageProduct[] = []): Context {
  const next = structuredClone(context) as Omit<Context, "option"> & { option?: unknown };
  const target = next.product as Record<string, unknown>;
  const images = product.image ? Array.from({ length: 4 }, () => image(product.image!, product.title)) : (target.images as unknown[]);
  const variants = (product.variants.length ? product.variants : [{ id: `${product.id}01`, title: "Default Title", price: product.price, compareAt: product.compareAt, available: true }]).map((variant) => ({
    id: /^\d+$/.test(variant.id) ? Number(variant.id) : variant.id,
    title: variant.title,
    price: variant.price,
    compare_at_price: variant.compareAt ?? null,
    available: variant.available,
    option1: variant.title,
    option2: null,
    option3: null,
  }));
  const selected = Math.max(0, variants.findIndex((variant) => variant.available));
  Object.assign(target, {
    id: product.id,
    title: product.title,
    vendor: "",
    price: variants[selected].price,
    compare_at_price: product.compareAt && product.compareAt > product.price ? product.compareAt : null,
    featured_image: images[0],
    images,
    media: images,
    variants,
    selected_or_first_available_variant: variants[selected],
  });
  // The store's main product description would be wrong here (and the sample one talks about €50).
  (next as { description?: string }).description = "";
  // One "Default Title" variant: no option picker, like a theme.
  next.option = variants.length === 1 && variants[0].title === "Default Title" ? null : ["Option", variants.map((variant) => variant.title), selected];
  // The demo cart adds only products it knows.
  (next as { extraProducts?: unknown[] }).extraProducts = others.map((other) => ({
    id: /^\d+$/.test(other.id) ? Number(other.id) : other.id,
    handle: other.id,
    title: other.title,
    vendor: "",
    type: "",
    featured_image: other.image ?? "",
    images: other.image ? [other.image] : [],
    options: ["Title"],
    available: true,
    variants: (other.variants.length ? other.variants : [{ id: `${other.id}01`, title: "Default Title", price: other.price, compareAt: other.compareAt, available: true }]).map((variant) => ({
      id: /^\d+$/.test(variant.id) ? Number(variant.id) : variant.id,
      title: variant.title,
      option1: variant.title,
      price: variant.price,
      compare_at_price: variant.compareAt ?? null,
      available: variant.available,
    })),
  }));
  return next as unknown as Context;
}

/** The one demo store (photos in public/samples): marketing previews. */
export function showcaseContext(): Context {
  return sampleContext();
}

export type Stage = "product" | "cart" | "section" | "header" | "popup" | "bare" | "mini";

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
    state,
    locale,
  }: {
    highlight?: boolean;
    stage?: Stage;
    settings?: Record<string, unknown>;
    css?: string;
    interactive?: boolean;
    thumb?: boolean;
    /** Preview on this page type (product, collection, cart, index…): sets the stage and page context. */
    page?: string;
    /** A moment the shopper only sees after acting (app/widgets/previewStates.ts). */
    state?: string;
    /** Language the page is in ("" = the main one). Given: the header's language switcher works (utils/languages.ts). */
    locale?: string;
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
      state,
      locale,
    });
    return html;
  } catch (error) {
    console.error(`Preview failed for ${id}`, error);
    return null;
  }
}
