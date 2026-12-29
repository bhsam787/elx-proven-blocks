import prisma from "../db.server";

/** What the shop has of each tool, for the cards on the home page. One quick database read, no Shopify calls. */
export async function homeTools(shopId: string) {
  const [row] = await prisma.$queryRaw<
    { drawer: string | null; drawers: number; bundles: number; activeBundles: number; sectionTests: number; bundleTests: number }[]
  >`
    SELECT
      (SELECT "name" FROM "CartDrawer" WHERE "shopId" = ${shopId} AND "isLive" = true LIMIT 1) AS "drawer",
      (SELECT COUNT(*)::int FROM "CartDrawer" WHERE "shopId" = ${shopId}) AS "drawers",
      (SELECT COUNT(*)::int FROM "Bundle" WHERE "shopId" = ${shopId}) AS "bundles",
      (SELECT COUNT(*)::int FROM "Bundle" WHERE "shopId" = ${shopId} AND "status" = 'active') AS "activeBundles",
      (SELECT COUNT(*)::int FROM "Widget" WHERE "shopId" = ${shopId} AND "testMode" = true) AS "sectionTests",
      (SELECT COUNT(*)::int FROM "Bundle" WHERE "shopId" = ${shopId} AND "status" = 'active'
        AND "published"->'test'->>'status' = 'running') AS "bundleTests"`;
  return row;
}

export type HomeToolsData = Awaited<ReturnType<typeof homeTools>>;
