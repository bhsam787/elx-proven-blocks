import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { phoneStage, sectionPreview, showcaseContext, thumbStage } from "../services/preview.server";
import { findSection } from "../sections/catalog";

/**
 * A section card's preview, loaded when the card comes into view: the whole demo
 * page with the section highlighted, or the section alone (`alone=1`, home cards).
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  const params = new URL(request.url).searchParams;
  const section = findSection(params.get("type") ?? "");
  if (!section) return Response.json({ html: null }, { status: 400 });
  const alone = params.get("alone") === "1";
  const stage = alone ? thumbStage() : phoneStage(section.id);
  const html = await sectionPreview(section.id, showcaseContext(), { stage, highlight: !alone, interactive: true, thumb: true });
  return Response.json({ html }, { headers: { "Cache-Control": "private, max-age=300" } });
};
