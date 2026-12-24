import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { refreshProduct } from "../services/product-content.server";

/** products/create, products/update: re-checks that product's Product content rules. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop } = await authenticate.webhook(request);
  const id = String((payload as { id?: number | string }).id ?? "");
  if (!admin || !id) return new Response();
  const row = await prisma.shop.findUnique({ where: { shop }, select: { id: true } });
  // Not awaited: Shopify wants its answer within 5 seconds, else it sends the webhook again.
  if (row) void refreshProduct(admin, row.id, id).catch((error) => console.error(`Product content refresh failed for ${shop}`, error));
  return new Response();
};
