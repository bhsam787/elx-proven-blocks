import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { refreshProduct } from "../services/product-content.server";
import { hasStaleRef } from "../services/refs.server";
import { publishWidgets } from "../services/widgets.server";

/**
 * products/create, products/update: re-checks that product's Custom data rules, and
 * publishes the shop again when a section links to the product under its old handle.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop } = await authenticate.webhook(request);
  const product = payload as { id?: number | string; handle?: string; admin_graphql_api_id?: string };
  const id = String(product.id ?? "");
  if (!admin || !id) return new Response();
  const row = await prisma.shop.findUnique({ where: { shop }, select: { id: true } });
  // Not awaited: Shopify wants its answer within 5 seconds, else it sends the webhook again.
  if (row) {
    void (async () => {
      const gid = product.admin_graphql_api_id ?? `gid://shopify/Product/${id}`;
      // A publish also rewrites every product's Custom data, so it covers refreshProduct.
      if (product.handle && (await hasStaleRef(row.id, gid, product.handle))) await publishWidgets(admin, row.id);
      else await refreshProduct(admin, row.id, id);
    })().catch((error) => console.error(`Product update handling failed for ${shop}`, error));
  }
  return new Response();
};
