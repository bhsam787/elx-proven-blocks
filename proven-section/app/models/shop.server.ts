import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { ensurePixelSoon } from "../services/pixel.server";
import { forgetShop } from "../services/analytics-ingest.server";
import { isMainApp, ownSessionsWhere } from "../services/app-instance.server";
import { recordSectionTests } from "../services/test-results.server";
import { recordBundleTests } from "../services/bundles.server";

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
  // A second dev app shares this shop's data with the live app: only its own sessions go.
  if (!isMainApp) return void (await prisma.session.deleteMany({ where: ownSessionsWhere(shop) }));
  // Running tests end with the uninstall (only the first webhook: a repeat would move their end date).
  // Never throws; `shop/redact` deletes the results with the shop.
  const row = await prisma.shop.findUnique({ where: { shop }, select: { id: true, uninstalledAt: true } }).catch(() => null);
  if (row && !row.uninstalledAt) await Promise.all([recordSectionTests(row.id), recordBundleTests(row.id)]);
  await prisma.$transaction([
    prisma.session.deleteMany({ where: ownSessionsWhere(shop) }),
    prisma.shop.updateMany({
      where: { shop },
      data: { uninstalledAt: new Date() },
    }),
    // An uninstall can take the products' metafields with it: write them all again after a reinstall.
    prisma.$executeRaw`UPDATE "ProductContentPublish" p SET "hash" = '' FROM "Shop" s WHERE s."id" = p."shopId" AND s."shop" = ${shop}`,
  ]);
  forgetShop(shop);
}

/** Called from `shop/redact`: removes everything we store for the shop. */
export async function deleteShopData(shop: string) {
  if (!isMainApp) return void (await prisma.session.deleteMany({ where: ownSessionsWhere(shop) }));
  await prisma.$transaction([
    prisma.session.deleteMany({ where: ownSessionsWhere(shop) }),
    prisma.shop.deleteMany({ where: { shop } }),
  ]);
  forgetShop(shop);
}
