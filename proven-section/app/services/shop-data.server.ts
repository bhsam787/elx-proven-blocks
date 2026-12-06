import prisma from "../db.server";

/** Our row for the shop, with the merchant's widgets (newest first). */
export async function shopWithWidgets(shop: string) {
  // Three queries side by side (one round trip of latency instead of three).
  const [row, widgets, saved] = await Promise.all([
    prisma.shop.findUniqueOrThrow({ where: { shop } }),
    prisma.widget.findMany({ where: { shop: { shop } }, orderBy: { updatedAt: "desc" } }),
    prisma.savedSection.findMany({ where: { shop: { shop } } }),
  ]);
  return { ...row, widgets, saved };
}
