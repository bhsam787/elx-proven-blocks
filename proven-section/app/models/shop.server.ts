import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { ensurePixelSoon } from "../services/pixel.server";
import { forgetShop } from "../services/analytics-ingest.server";
import { ownSessionsWhere } from "../services/app-instance.server";

const SHOP_SYNC_QUERY = `#graphql
  query ShopSync {
    shop {
      plan {
        partnerDevelopment
      }
    }
  }
`;

/** Creates or refreshes the shop's row after OAuth (install and re-install). */
export async function syncShop(shop: string, admin: AdminApiContext) {
  const response = await admin.graphql(SHOP_SYNC_QUERY);
  const { data } = await response.json();
  const isDevStore = Boolean(data?.shop?.plan?.partnerDevelopment);

  await prisma.shop.upsert({
    where: { shop },
    create: { shop, isDevStore },
    update: { isDevStore, uninstalledAt: null },
  });
}

/** The shop's row, created on the fly if it's missing. */
export async function ensureShop(shop: string, admin: AdminApiContext) {
  const existing = await prisma.shop.findUnique({ where: { shop } });
  if (existing && !existing.uninstalledAt) {
    // Analytics pixel: (re)activate in the background when needed.
    ensurePixelSoon(admin, shop, existing.id);
    return existing;
  }
  await syncShop(shop, admin);
  const row = await prisma.shop.findUniqueOrThrow({ where: { shop } });
  ensurePixelSoon(admin, shop, row.id);
  return row;
}

/** Called from `app/uninstalled`: sessions go now, data on `shop/redact`. */
export async function markShopUninstalled(shop: string) {
  await prisma.$transaction([
    prisma.session.deleteMany({ where: ownSessionsWhere(shop) }),
    prisma.shop.updateMany({
      where: { shop },
      data: { uninstalledAt: new Date(), plan: "FREE" },
    }),
  ]);
  forgetShop(shop);
}

/** Called from `shop/redact`: removes everything we store for the shop. */
export async function deleteShopData(shop: string) {
  await prisma.$transaction([
    prisma.session.deleteMany({ where: ownSessionsWhere(shop) }),
    prisma.shop.deleteMany({ where: { shop } }),
  ]);
  forgetShop(shop);
}
