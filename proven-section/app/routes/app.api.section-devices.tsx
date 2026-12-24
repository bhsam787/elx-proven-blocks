import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { publishWidgets } from "../services/widgets.server";
import { sectionDevicesOf, setSectionDevices } from "../services/section-devices.server";
import { cleanDevices, onText } from "../utils/sectionDevices";

/** Switches a section on or off per device, on the store right away. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const before = (await sectionDevicesOf(shop.id))[id];
  if (!before) return { ok: false as const, error: "This section no longer exists." };
  // A device in a running test stays on: the test decides who sees it there.
  const on = cleanDevices(String(form.get("devices") ?? "") + before.testing);
  await setSectionDevices(shop.id, id, on);
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    // The switches must show what the store does.
    await setSectionDevices(shop.id, id, before.on);
    return { ok: false as const, error: "Your store couldn't be updated, so nothing changed. Please try again." };
  }
  return { ok: true as const, message: onText(on) };
};
