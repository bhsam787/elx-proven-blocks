import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { sectionPreview, showcaseContext, thumbStage } from "../services/preview.server";
import { freshDefaults } from "../services/widgets.server";
import { applyTemplate, designsFor } from "../widgets/templates";
import { defaultSettings } from "../widgets/registry";

/**
 * Previews of one section type's ready-made designs (section editor), loaded when
 * the editor opens: about 40 KB each, so they are not sent with the page.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  const type = new URL(request.url).searchParams.get("type") ?? "";
  const templates = designsFor(type, defaultSettings(type));
  if (!templates.length) return Response.json({ items: [] }, { status: 400 });
  const context = showcaseContext();
  const base = freshDefaults(type);
  const items = await Promise.all(
    templates.map(async (template) => ({
      id: template.id,
      html: await sectionPreview(type, context, {
        stage: thumbStage(),
        highlight: false,
        settings: applyTemplate(base, template),
      }),
    })),
  );
  return Response.json({ items }, { headers: { "Cache-Control": "private, max-age=300" } });
};
