import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { productsByIds } from "../bundles/products.server";

const PRODUCTS = `#graphql
  query CollectionProducts($ids: [ID!]!) {
    nodes(ids: $ids) { ... on Collection { products(first: 100, sortKey: COLLECTION_DEFAULT) { nodes { id } } } }
  }
`;

/**
 * The products of some collections (first 100 of each, 100 in all), for the bundle
 * editor's "Add from a collection" (box steps, mix & match). A one-time copy: products
 * added to the collection later are not picked up.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const body = (await request.json()) as { collectionIds?: string[] };
  const ids = (body.collectionIds ?? []).map((id) => String(id).replace(/\D+/g, "")).filter(Boolean).slice(0, 10);
  if (!ids.length) return { products: [] };
  try {
    const response = await admin.graphql(PRODUCTS, { variables: { ids: ids.map((id) => `gid://shopify/Collection/${id}`) } });
    const { data } = await response.json();
    const productIds = ((data?.nodes ?? []) as ({ products?: { nodes: { id: string }[] } } | null)[]).flatMap((node) => node?.products?.nodes.map((product) => product.id) ?? []);
    return { products: await productsByIds(admin, productIds) };
  } catch (error) {
    console.error("Collection products failed", error);
    return { products: [], error: "Couldn't read the collection's products." };
  }
};
