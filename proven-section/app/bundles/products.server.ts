/**
 * Products for the bundle admin: the store's own products (preview pool) and
 * the products a bundle refers to (names, photos, prices for the editor).
 */
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { storeProducts } from "../services/cart.server";
import { pathForFile } from "../services/theme-placement.server";
import { numericId, sampleCatalog, type CatalogProduct } from "./lib";

const cents = (value: unknown) => (value == null ? null : Math.round(Number(value) * 100));

const BY_IDS = `#graphql
  query BundleProducts($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Product {
        id
        handle
        title
        featuredMedia { preview { image { url(transform: { maxWidth: 400 }) } } }
        variants(first: 20) { nodes { id title price compareAtPrice availableForSale } }
      }
    }
  }
`;

type Node = {
  id?: string;
  handle: string;
  title: string;
  featuredMedia?: { preview?: { image?: { url?: string } } };
  variants: { nodes: { id: string; title: string; price: string; compareAtPrice: string | null; availableForSale: boolean }[] };
};

function fromNode(node: Node): CatalogProduct {
  const variants = node.variants.nodes.map((variant) => ({
    id: numericId(variant.id),
    title: variant.title,
    price: cents(variant.price) ?? 0,
    compareAt: cents(variant.compareAtPrice),
    available: variant.availableForSale,
  }));
  return {
    id: numericId(node.id),
    handle: node.handle,
    title: node.title,
    image: node.featuredMedia?.preview?.image?.url ?? null,
    price: variants[0]?.price ?? 0,
    compareAt: variants[0]?.compareAt ?? null,
    variants,
  };
}

/** Products by numeric id (max 100), skipping deleted ones. */
export async function productsByIds(admin: AdminApiContext, ids: string[]): Promise<CatalogProduct[]> {
  const unique = [...new Set(ids.map(numericId).filter(Boolean))].slice(0, 100);
  if (!unique.length) return [];
  try {
    const response = await admin.graphql(BY_IDS, { variables: { ids: unique.map((id) => `gid://shopify/Product/${id}`) } });
    const { data } = await response.json();
    return ((data?.nodes ?? []) as (Node | null)[]).filter((node): node is Node => Boolean(node?.id)).map(fromNode);
  } catch (error) {
    console.error("Bundle products failed", error);
    return [];
  }
}

/** The store's products as the preview pool (sample products when the store has none). */
export async function previewPool(admin: AdminApiContext, shop: string) {
  const store = await storeProducts(admin, shop);
  const products: CatalogProduct[] = store.products.map((product) => {
    const variants = product.variants.map((variant) => ({
      id: numericId(variant.id),
      title: variant.title,
      price: variant.price,
      compareAt: variant.compareAt,
      available: variant.available,
    }));
    return {
      id: numericId(product.id),
      handle: product.handle,
      title: product.title,
      image: product.image,
      price: variants[0]?.price ?? 0,
      compareAt: variants[0]?.compareAt ?? null,
      variants,
    };
  });
  return {
    currency: store.currency || "USD",
    moneyFormat: store.moneyFormat || "",
    products: products.length ? products : sampleCatalog(),
    isSample: products.length === 0,
  };
}

/** A product page where shoppers can see one of these products' bundle ("See it on your store"); null when there is none. */
export async function productPageUrl(admin: AdminApiContext, shop: string, productIds: string[], file: string | null): Promise<string | null> {
  const [product] = await productsByIds(admin, productIds.slice(0, 5));
  const path = product && pathForFile(file ?? "templates/product.json", product.handle);
  return path ? `https://${shop}${path}` : null;
}
