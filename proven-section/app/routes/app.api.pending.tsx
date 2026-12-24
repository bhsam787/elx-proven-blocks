import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { setPendingWidget } from "../services/widgets.server";

/** POST code=XXX-YYYY: the section being added to the theme (see setPendingWidget). */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const widget = await prisma.widget.findFirst({ where: { code, shop: { shop: session.shop } }, select: { shopId: true } });
  if (!widget) return Response.json({ ok: false }, { status: 404 });
  try {
    await setPendingWidget(admin, code);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Pending widget not saved", error);
    return Response.json({ ok: false }, { status: 500 });
  }
};
