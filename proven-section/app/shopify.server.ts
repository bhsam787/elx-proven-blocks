import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
  type AdminApiContext,
} from "@shopify/shopify-app-react-router/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import prisma from "./db.server";
import { syncShop } from "./models/shop.server";
import { publishWidgets } from "./services/widgets.server";
import { republishLiveDrawer } from "./services/cart.server";
import { resyncBundlesAfterAuth } from "./services/bundles.server";
import { refreshPlan } from "./services/plan.server";
import { ensurePixel } from "./services/pixel.server";
import { scopedSessionStorage } from "./services/app-instance.server";

/**
 * Makes our shop row and puts everything the merchant has live back on the store: a reinstall
 * starts with an empty app metafield (Shopify deletes it on uninstall). One part failing
 * doesn't stop the others.
 */
async function putBackOnStore(admin: AdminApiContext, shopDomain: string) {
  await syncShop(shopDomain, admin);
  const failed = (what: string) => (error: unknown) => console.error(`${what} failed for ${shopDomain}`, error);
  const shop = await prisma.shop
    .findUnique({ where: { shop: shopDomain }, select: { id: true, _count: { select: { widgets: true } } } })
    .catch(failed("Reading the shop"));
  if (!shop) return;
  // What does the merchant pay for now? (before anything goes back on the store)
  await refreshPlan(admin, shopDomain, shop.id, { force: true, whole: true }).catch(failed("Reading the plan"));
  if (shop._count.widgets) await publishWidgets(admin, shop.id).catch(failed("Republishing sections"));
  // The live ELX cart drawer too (proven.cart + its translations).
  await republishLiveDrawer(admin, shop.id).catch(failed("Republishing the cart drawer"));
  // Live ELX bundles: proven.bundles + the "ELX Bundles" discount (only if the shop has live bundles).
  await resyncBundlesAfterAuth(admin, shopDomain, shop.id).catch(failed("Re-syncing bundles"));
  // Analytics: point the web pixel at this app URL (never throws).
  await ensurePixel(admin, shopDomain, shop.id);
}

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.October26,
  scopes: process.env.SCOPES?.split(","),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  // A second dev app on the same DB keeps its own sessions (see app-instance.server.ts).
  sessionStorage: scopedSessionStorage(new PrismaSessionStorage(prisma)),
  distribution: AppDistribution.AppStore,
  future: {
    expiringOfflineAccessTokens: true,
  },
  hooks: {
    /**
     * Runs on install and reinstall, and also about every hour while the app is used: the access
     * token expires and is exchanged again. Then the store is already up to date, so the page
     * doesn't wait for it.
     */
    afterAuth: async ({ session, admin }) => {
      const known = await prisma.shop.findUnique({ where: { shop: session.shop }, select: { uninstalledAt: true } });
      const work = putBackOnStore(admin, session.shop);
      if (!known || known.uninstalledAt) await work;
      else void work.catch((error) => console.error(`Refreshing the store failed for ${session.shop}`, error));
    },
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;

/** A malformed `host` parameter (scanners send garbage) is a 400, not a 500. */
const authenticateAdmin: typeof shopify.authenticate.admin = async (
  request,
) => {
  try {
    return await shopify.authenticate.admin(request);
  } catch (error) {
    if (
      error instanceof TypeError &&
      (error as { code?: string }).code === "ERR_INVALID_URL"
    ) {
      throw new Response("Bad request", { status: 400 });
    }
    throw error;
  }
};

export const authenticate = {
  ...shopify.authenticate,
  admin: authenticateAdmin,
};
export const login = shopify.login;
/** Admin API for a shop without a merchant request (offline token). */
export const unauthenticated = shopify.unauthenticated;
