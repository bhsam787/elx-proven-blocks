import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getWidget } from "../services/widgets.server";
import { productsByIds } from "../bundles/products.server";
import {
  checkProduct,
  createContent,
  deleteContent,
  duplicateContent,
  listContent,
  reorderContent,
  republishProductContent,
  resolveTarget,
  ruleValues,
  updateContent,
} from "../services/product-content.server";
import { cleanTarget, rowAllowed } from "../widgets/productContent";

/** Product content tab + row editor: one JSON endpoint, `intent` picks the job. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const body = (await request.json()) as {
    intent: "list" | "create" | "update" | "delete" | "duplicate" | "reorder" | "check" | "count" | "values";
    widgetId?: string;
    id?: string;
    ids?: string[];
    target?: unknown;
    /** create: one row per picked product. */
    each?: boolean;
    name?: string | null;
    content?: unknown;
    translations?: unknown;
    productId?: string;
  };
  const widget = body.widgetId ? await getWidget(shop.id, body.widgetId) : null;
  if (body.intent !== "values" && body.intent !== "count" && !widget) return Response.json({ ok: false, error: "This section no longer exists." }, { status: 404 });

  /** Writes the products' metafields; a failure is reported, the row is still saved. */
  const publish = async () => {
    try {
      const report = await republishProductContent(admin, shop.id);
      return { published: true, report };
    } catch (error) {
      console.error(`Product content publish failed for ${session.shop}`, error);
      const message = String((error as Error)?.message ?? error);
      return {
        published: false,
        publishError: /access|scope|permission|denied/i.test(message)
          ? "Saved, but the app can't write to products and collections yet. Approve the app's new permission (products), then save again."
          : "Saved, but your store couldn't be updated yet. Save again in a moment.",
      };
    }
  };

  switch (body.intent) {
    case "list":
      return Response.json({ ok: true, rows: await listContent(shop.id, widget!.id, widget!.type) });
    case "create": {
      const target = cleanTarget(body.target);
      if (!target) return Response.json({ ok: false, error: "Pick products, collections or a rule first." }, { status: 400 });
      if (!rowAllowed(widget!.type, target)) return Response.json({ ok: false, error: "This section shows the same content there." }, { status: 400 });
      const ids: string[] = [];
      if (body.each && target.kind === "products") {
        for (const productId of target.productIds.slice(0, 50))
          ids.push(await createContent(shop.id, widget!, { target: { kind: "products", productIds: [productId], labels: { [productId]: target.labels?.[productId] ?? "" } } }));
      } else if (body.each && target.kind === "collections") {
        for (const id of target.collectionIds.slice(0, 50))
          ids.push(await createContent(shop.id, widget!, { target: { kind: "collections", collectionIds: [id], labels: { [id]: target.labels?.[id] ?? "" } } }));
      } else ids.push(await createContent(shop.id, widget!, { target, name: body.name }));
      // New rows have no changes yet: nothing reaches the store until they're edited.
      return Response.json({ ok: true, ids, rows: await listContent(shop.id, widget!.id, widget!.type) });
    }
    case "update": {
      const done = await updateContent(shop.id, widget!.type, String(body.id ?? ""), {
        name: body.name,
        target: body.target,
        content: body.content,
        translations: body.translations,
      });
      if (!done) return Response.json({ ok: false, error: "This row no longer exists." }, { status: 404 });
      return Response.json({ ok: true, ...(await publish()) });
    }
    case "delete":
      await deleteContent(shop.id, String(body.id ?? ""));
      return Response.json({ ok: true, rows: await listContent(shop.id, widget!.id, widget!.type), ...(await publish()) });
    case "duplicate":
      await duplicateContent(shop.id, String(body.id ?? ""), widget!.type);
      return Response.json({ ok: true, rows: await listContent(shop.id, widget!.id, widget!.type), ...(await publish()) });
    case "reorder":
      await reorderContent(shop.id, widget!.id, (body.ids ?? []).map(String));
      return Response.json({ ok: true, rows: await listContent(shop.id, widget!.id, widget!.type), ...(await publish()) });
    case "check": {
      const result = await checkProduct(admin, shop.id, widget!.id, String(body.productId ?? ""));
      return Response.json({ ok: Boolean(result), result });
    }
    case "count": {
      const target = cleanTarget(body.target);
      if (!target) return Response.json({ ok: true, count: 0, capped: false, sample: [] });
      if (target.kind === "collections")
        return Response.json({ ok: true, count: target.collectionIds.length, capped: false, sample: target.collectionIds.map((id) => ({ id, title: target.labels?.[id] || `Collection ${id}`, image: null })) });
      try {
        const { ids, capped } = await resolveTarget(admin, target);
        const sample = await productsByIds(admin, ids.slice(0, 30));
        return Response.json({ ok: true, count: ids.length, capped, sample: sample.map(({ id, title, image }) => ({ id, title, image })) });
      } catch (error) {
        console.error("Product content count failed", error);
        return Response.json({ ok: false, count: 0, capped: false, sample: [] });
      }
    }
    case "values":
      return Response.json({ ok: true, values: await ruleValues(admin) });
  }
  return Response.json({ ok: false }, { status: 400 });
};
