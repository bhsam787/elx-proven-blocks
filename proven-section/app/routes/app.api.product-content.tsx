import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getWidget } from "../services/widgets.server";
import { productsByIds } from "../bundles/products.server";
import {
  checkProduct,
  createContent,
  deleteContent,
  listContent,
  reorderContent,
  republishProductContent,
  resolveTarget,
  ruleValues,
  updateContent,
} from "../services/product-content.server";
import { cleanTarget, missingTarget, namesOf, pickedIn, rowAllowed, targetReady, withoutPicked, type ContentRow, type ContentTarget } from "../widgets/productContent";

/** Product content tab + row editor: one JSON endpoint, `intent` picks the job. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const body = (await request.json()) as {
    intent: "list" | "create" | "update" | "delete" | "reorder" | "check" | "count" | "values";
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

  /** Picked products and collections can be in one row only: leaves out the ones another row has. */
  const droppedFrom = (target: Exclude<ContentTarget, { kind: "rule" }>, rows: ContentRow[], exceptRow?: string) =>
    withoutPicked(target, pickedIn(rows, target.kind, exceptRow)).dropped;
  const alreadyThere = (target: Exclude<ContentTarget, { kind: "rule" }>, dropped: string[]) =>
    `${namesOf(dropped, target.labels, target.kind === "products" ? "Product" : "Collection")} already ${dropped.length === 1 ? "has a row" : "have rows"} here. Edit that instead.`;

  switch (body.intent) {
    case "list":
      return Response.json({ ok: true, rows: await listContent(shop.id, widget!.id, widget!.type) });
    case "create": {
      // Sent by the row editor's first Save: opening the editor stores nothing.
      const target = cleanTarget(body.target);
      if (!targetReady(target)) return Response.json({ ok: false, error: target ? missingTarget(target) : "Pick products, collections or a rule first." }, { status: 400 });
      if (!rowAllowed(widget!.type, target)) return Response.json({ ok: false, error: "This section shows the same content there." }, { status: 400 });
      // One product rule per section: its groups cover every and / or mix.
      if (target.kind === "rule" && (await listContent(shop.id, widget!.id)).some((row) => row.target.kind === "rule"))
        return Response.json({ ok: false, error: "This section already has a product rule. Add a group to it instead." }, { status: 409 });
      if (target.kind !== "rule") {
        const dropped = droppedFrom(target, await listContent(shop.id, widget!.id));
        if (dropped.length) return Response.json({ ok: false, error: alreadyThere(target, dropped) }, { status: 409 });
      }
      const targets: ContentTarget[] =
        !body.each || target.kind === "rule"
          ? [target]
          : target.kind === "products"
            ? target.productIds.map((id) => ({ kind: "products", productIds: [id], labels: { [id]: target.labels?.[id] ?? "" } }))
            : target.collectionIds.map((id) => ({ kind: "collections", collectionIds: [id], labels: { [id]: target.labels?.[id] ?? "" } }));
      const ids: string[] = [];
      const add = (item: ContentTarget) => createContent(shop.id, widget!, { target: item, name: body.name, content: body.content, translations: body.translations });
      for (let i = 0; i < targets.length; i += 10) ids.push(...(await Promise.all(targets.slice(i, i + 10).map(add))));
      return Response.json({ ok: true, ids, ...(await publish()) });
    }
    case "update": {
      const next = cleanTarget(body.target);
      if (next && !targetReady(next)) return Response.json({ ok: false, error: missingTarget(next) }, { status: 400 });
      if (next && next.kind !== "rule") {
        // Only newly added ones: a row that already repeats a product can still be edited.
        const rows = await listContent(shop.id, widget!.id);
        const before = rows.find((row) => row.id === body.id)?.target;
        const own = new Set(before?.kind === "products" ? before.productIds : before?.kind === "collections" ? before.collectionIds : []);
        const dropped = droppedFrom(next, rows, String(body.id ?? "")).filter((id) => !own.has(id));
        if (dropped.length) return Response.json({ ok: false, error: alreadyThere(next, dropped) }, { status: 409 });
      }
      const done = await updateContent(shop.id, widget!, String(body.id ?? ""), {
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
        const { ids, capped, lines, groups } = await resolveTarget(admin, target);
        const sample = await productsByIds(admin, ids.slice(0, 30));
        return Response.json({ ok: true, count: ids.length, capped, lines: lines ?? [], groups: groups ?? [], sample: sample.map(({ id, title, image }) => ({ id, title, image })) });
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
