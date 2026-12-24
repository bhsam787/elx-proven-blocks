import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { storeContext, withPageProduct, type PageProduct } from "../services/preview.server";
import { previewDocument } from "../preview/renderer.server.js";
import { bundleWords } from "../bundles/words.server";
import type { CompiledBundle } from "../../packages/bundle-core/src/types";

/** A catalog product in the widget's block JSON shape (snippets/elx-bd-p.liquid). */
function blockProduct(product: PageProduct) {
  const variants = product.variants.length
    ? product.variants
    : [{ id: `${product.id}01`, title: "Default Title", price: product.price, compareAt: product.compareAt, available: true }];
  return {
    id: product.id,
    handle: "",
    title: product.title,
    image: product.image ?? null,
    selected: (variants.find((variant) => variant.available) ?? variants[0]).id,
    variants: variants.map((variant) => ({
      id: variant.id,
      title: variant.title,
      price: variant.price,
      compare: variant.compareAt ?? 0,
      available: variant.available,
      image: product.image ?? null,
    })),
  };
}

/**
 * ELX Bundles editor, "On a page": the merchant's store page (theme look, header, footer)
 * with the real storefront widget (assets/elx-bundle.js) under the buy button. Add to cart
 * goes to the preview's in-memory demo cart.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const body = (await request.json()) as { bundle?: CompiledBundle; product?: PageProduct; products?: PageProduct[]; moneyFormat?: string; currency?: string; locale?: string };
  if (!body.bundle?.code || !body.product?.id) return Response.json({ html: null }, { status: 400 });
  // The editor previews drafts and future schedules too.
  const bundle: CompiledBundle = { ...body.bundle, rules: { ...body.bundle.rules, startsAt: undefined, endsAt: undefined } };
  const payload = {
    b: bundle,
    l: null,
    p: blockProduct(body.product),
    ps: Object.fromEntries((body.products ?? []).slice(0, 60).map((product) => [product.id, blockProduct(product)])),
    mf: body.moneyFormat || "${{amount}}",
    cur: body.currency || "USD",
    // Theme-editor mode: the main offer, no analytics, honest preselect.
    dm: true,
    tx: bundleWords(body.locale),
    root: "/",
  };
  const mount = `<div class="elx-bd" data-elx-bundle="${bundle.code.replace(/[^\w-]/g, "")}"><script type="application/json">${JSON.stringify(payload).replace(/</g, "\\u003c")}</script></div>`;
  try {
    const context = withPageProduct(await storeContext(admin, session.shop), body.product, (body.products ?? []).slice(0, 60));
    const html = await previewDocument("", { context, stage: "product", highlight: false, interactive: true, locale: body.locale ?? "", raw: { html: mount, asset: "elx-bundle.js" } });
    return Response.json({ html });
  } catch (error) {
    console.error(`Bundle page preview failed for ${session.shop}`, error);
    return Response.json({ html: null });
  }
};
