import prisma from "../db.server";

/**
 * The shop for pages that only list or count sections, without every section's
 * settings, translations and CSS (hundreds of KB from the database).
 */
export async function shopOverview(shop: string) {
  const [row, widgets, saved] = await Promise.all([
    prisma.shop.findUniqueOrThrow({ where: { shop }, select: { id: true } }),
    prisma.widget.findMany({
      where: { shop: { shop } },
      select: { type: true, code: true, name: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.savedSection.findMany({ where: { shop: { shop } }, select: { sectionId: true } }),
  ]);
  /** How many sections the shop has of each type. */
  const inUse: Record<string, number> = {};
  for (const widget of widgets) inUse[widget.type] = (inUse[widget.type] ?? 0) + 1;
  return { id: row.id, widgets, inUse, saved: saved.map((item) => item.sectionId) };
}
