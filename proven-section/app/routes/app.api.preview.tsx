import type { ActionFunctionArgs, ClientActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { sectionPreview, showcaseContext, storeContext, withPageCollection, withPageProduct, withPickedResources, type Stage } from "../services/preview.server";
import { productsByIds } from "../bundles/products.server";
import { cleanSettings, WIDGET_DEFS, type Settings } from "../widgets/registry";
import { scopeCss } from "../css/scope";

/** The editor's live preview: renders the block with unsaved settings. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const body = (await request.json()) as {
    type?: string;
    settings?: Settings;
    stage?: Stage;
    /** "store": the merchant's products; otherwise the demo store. */
    source?: string;
    css?: string;
    /** Preview on another page type; blank = the section's own page. */
    page?: string;
    /** Re-read the store and its theme ("Refresh from my store"). */
    refresh?: boolean;
    /** A moment the shopper only sees after acting ("Show:" in the preview bar). */
    state?: string;
    /** Product content: preview this product's page (numeric id). */
    product?: string;
    /** Custom data: preview a collection page with this title. */
    collection?: string;
    /** The preview's language; "" = the main one. The settings come already translated. */
    locale?: string;
  };
  const type = String(body.type ?? "");
  if (!WIDGET_DEFS[type]) return Response.json({ html: null }, { status: 400 });
  let context =
    body.source === "store" ? await storeContext(admin, session.shop, { refresh: body.refresh === true }) : showcaseContext();
  const picked = body.product ? (await productsByIds(admin, [String(body.product)]))[0] : undefined;
  if (picked) context = withPageProduct(context, picked);
  if (typeof body.collection === "string" && body.collection) context = withPageCollection(context, body.collection.slice(0, 120));
  const settings = cleanSettings(type, body.settings ?? {});
  if (body.source === "store") context = await withPickedResources(admin, session.shop, context, type, settings);
  const html = await sectionPreview(type, context, {
    settings,
    stage: body.stage,
    page: typeof body.page === "string" && body.page ? body.page : undefined,
    css: scopeCss(String(body.css ?? ""), "PREVIEW"),
    interactive: true,
    state: typeof body.state === "string" ? body.state.slice(0, 40) : undefined,
    locale: typeof body.locale === "string" ? body.locale : "",
  });
  return Response.json({ html });
};

/** A lost connection keeps the last preview: an error thrown here would replace the whole editor. */
export const clientAction = async ({ serverAction }: ClientActionFunctionArgs) => {
  try {
    return await serverAction<typeof action>();
  } catch (error) {
    if (error instanceof Response) throw error;
    return { html: null };
  }
};
