import prisma from "../db.server";

/** Our row for the shop, with the merchant's widgets (newest first). */
export async function shopWithWidgets(shop: string) {
  return prisma.shop.findUniqueOrThrow({
    where: { shop },
    include: {
      widgets: { orderBy: { updatedAt: "desc" } },
      saved: true,
    },
  });
}
