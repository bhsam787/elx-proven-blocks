import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { sectionPreview, showcaseContext, storeContext, storeParam, type Stage } from "../services/preview.server";
import { cleanSettings, WIDGET_DEFS, type Settings } from "../widgets/registry";
import { scopeCss } from "../css/scope.server";

/** The editor's live preview: renders the block with unsaved settings. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const body = (await request.json()) as {
    type?: string;
    settings?: Settings;
    stage?: Stage;
    /** "store": the merchant's products; otherwise a sample store id. */
    source?: string;
    css?: string;
  };
  const type = String(body.type ?? "");
  if (!WIDGET_DEFS[type]) return Response.json({ html: null }, { status: 400 });
  const context = body.source === "store" ? await storeContext(admin, session.shop) : showcaseContext(storeParam(body.source));
  const html = await sectionPreview(type, context, {
    settings: cleanSettings(type, body.settings ?? {}),
    stage: body.stage,
    css: scopeCss(String(body.css ?? ""), "PREVIEW"),
  });
  return Response.json({ html });
};
