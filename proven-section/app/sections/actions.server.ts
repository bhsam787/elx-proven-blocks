import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { createWidget, publishWidgets } from "../services/widgets.server";
import { findSection } from "./catalog";

/** The heart on a card (library and popular): `save` is the state the merchant wants (1/0), so repeated or crossed requests can't flip it twice. */
export async function saveSection(shop: string, form: FormData) {
  const sectionId = String(form.get("sectionId") ?? "");
  if (form.get("intent") !== "toggle-save" || !findSection(sectionId)) return { ok: false };
  const { id: shopId } = await prisma.shop.findUniqueOrThrow({ where: { shop }, select: { id: true } });
  if (form.get("save") === "1")
    await prisma.savedSection.upsert({
      where: { shopId_sectionId: { shopId, sectionId } },
      create: { shopId, sectionId },
      update: {},
    });
  else await prisma.savedSection.deleteMany({ where: { shopId, sectionId } });
  return { ok: true };
}

/** "Add to my store": makes a section of this type and publishes. Returns the editor's path. */
export async function addSection(admin: AdminApiContext, shop: string, type: string) {
  const { id: shopId } = await prisma.shop.findUniqueOrThrow({ where: { shop }, select: { id: true } });
  const widget = await createWidget(shopId, type);
  try {
    await publishWidgets(admin, shopId);
  } catch (error) {
    // The editor saves again; the widget itself is safe in the database.
    console.error(`Publish after create failed for ${shop}`, error);
  }
  return `/app/widgets/${widget.id}?new=1`;
}
