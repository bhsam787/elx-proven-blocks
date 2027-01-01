import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { hasStaleRef } from "../services/refs.server";
import { publishWidgets } from "../services/widgets.server";

/** collections/update: publishes the shop again when a section shows the collection under its old handle. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop } = await authenticate.webhook(request);
  const collection = payload as { id?: number | string; handle?: string; admin_graphql_api_id?: string };
  if (!admin || !collection.id || !collection.handle) return new Response();
  const row = await prisma.shop.findUnique({ where: { shop }, select: { id: true } });
  if (row) {
    const gid = collection.admin_graphql_api_id ?? `gid://shopify/Collection/${collection.id}`;
    // Not awaited: Shopify wants its answer within 5 seconds.
    void (async () => {
      if (await hasStaleRef(row.id, gid, collection.handle!)) await publishWidgets(admin, row.id);
    })().catch((error) => console.error(`Collection update handling failed for ${shop}`, error));
  }
  return new Response();
};
