import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { phoneStage, sectionPreview, showcaseContext } from "../services/preview.server";
import { WIDGET_DEFS } from "../widgets/registry";

/**
 * A library card's Mobile preview, loaded when the card comes into view: the
 * whole demo page with the section highlighted, interactive.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  const type = new URL(request.url).searchParams.get("type") ?? "";
  if (!WIDGET_DEFS[type]) return Response.json({ html: null }, { status: 400 });
  const html = await sectionPreview(type, showcaseContext(), { stage: phoneStage(type), highlight: true, interactive: true, thumb: true });
  return Response.json({ html }, { headers: { "Cache-Control": "private, max-age=300" } });
};
