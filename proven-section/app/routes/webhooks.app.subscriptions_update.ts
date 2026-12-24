import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { refreshPlan } from "../services/plan.server";

/**
 * app_subscriptions/update: something changed about the shop's charge. The payload is not used:
 * it follows the charge, not what the merchant pays for now (a waiting downgrade already shows
 * the smaller plan). It's only a signal to ask Shopify.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, shop } = await authenticate.webhook(request);
  if (!admin) return new Response();
  const row = await prisma.shop.findUnique({ where: { shop }, select: { id: true } });
  // Not awaited: Shopify wants its answer within 5 seconds. If it fails, opening the app asks again.
  if (row) void refreshPlan(admin, shop, row.id, { force: true }).catch((error) => console.error(`Plan refresh failed for ${shop}`, error));
  return new Response();
};
