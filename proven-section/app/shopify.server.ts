import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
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
    afterAuth: async ({ session, admin }) => {
      await syncShop(session.shop, admin);
      // A reinstall starts with an empty app metafield (Shopify deletes it on
      // uninstall): put the merchant's saved sections back on the store.
      try {
        const shop = await prisma.shop.findUnique({
          where: { shop: session.shop },
          select: { id: true, _count: { select: { widgets: true } } },
        });
        // A reinstall: what does the merchant pay for now? (before anything goes back on the store)
        if (shop) await refreshPlan(admin, session.shop, shop.id, { force: true });
        if (shop?._count.widgets) await publishWidgets(admin, shop.id);
        // The live ELX cart drawer too (proven.cart + its translations).
        if (shop) await republishLiveDrawer(admin, shop.id).catch((error) => console.error(`Republishing the cart drawer failed for ${session.shop}`, error));
        // Live ELX bundles: proven.bundles + the "ELX Bundles" discount (only if the shop has live bundles).
        if (shop) await resyncBundlesAfterAuth(admin, session.shop, shop.id).catch((error) => console.error(`Re-syncing bundles failed for ${session.shop}`, error));
        // Analytics: point the web pixel at this app URL (never throws).
        if (shop) await ensurePixel(admin, session.shop, shop.id);
      } catch (error) {
        console.error(`Republishing sections failed for ${session.shop}`, error);
      }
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
