import type { LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { sectionPreview, storeContext, withPickedCollections, thumbStage } from "../services/preview.server";
import type { Settings } from "../widgets/registry";

/**
 * One My sections row thumbnail, loaded when the row shows up (search, filters, sort and
 * pages work in the browser, so only the first page's thumbnails come with the page).
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const widget = await prisma.widget.findFirst({ where: { id, shop: { shop: session.shop } } });
  if (!widget) return Response.json({ html: null }, { status: 404 });
  const context = await withPickedCollections(admin, session.shop, await storeContext(admin, session.shop), widget.type, widget.settings as Settings);
  const html = await sectionPreview(widget.type, context, {
    stage: thumbStage(),
    highlight: false,
    settings: widget.settings as Settings,
  });
  return Response.json({ html }, { headers: { "Cache-Control": "private, max-age=60" } });
};
