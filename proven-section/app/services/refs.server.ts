/**
 * Keeps picked products and collections (app/widgets/refs.js) pointing at the
 * right handle. Sections and Custom data rows save the id; the handle in them is
 * only a copy, refreshed here from Shopify on every publish and when a product or
 * collection changes (webhooks.products.ts, webhooks.collections.ts).
 */
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { Prisma } from "@prisma/client";
import prisma from "../db.server";
import { refIds, updateRefs } from "../widgets/refs.js";

type Admin = Pick<AdminApiContext, "graphql">;

const HANDLES = `#graphql
  query PickedHandles($ids: [ID!]!) {
    nodes(ids: $ids) { id ... on Product { handle title } ... on Collection { handle title } }
  }`;

/** Current handle and title per id (ids Shopify doesn't know are left out). Null when Shopify couldn't be asked. */
async function currentHandles(admin: Admin, ids: string[]): Promise<Map<string, { handle: string; title?: string }> | null> {
  const current = new Map<string, { handle: string; title?: string }>();
  const unique = [...new Set(ids)];
  try {
    for (let i = 0; i < unique.length; i += 250) {
      const response = await admin.graphql(HANDLES, { variables: { ids: unique.slice(i, i + 250) } });
      const { data } = await response.json();
      for (const node of (data?.nodes ?? []) as ({ id?: string; handle?: string; title?: string } | null)[])
        if (node?.id && node.handle) current.set(node.id, { handle: node.handle, title: node.title });
    }
  } catch (error) {
    console.error("Reading picked products/collections failed (their saved handles are used)", error);
    return null;
  }
  return current;
}

/** Sections with every picked handle brought up to date; changed ones are saved. */
export async function refreshWidgetRefs<W extends { id: string; settings: unknown }>(admin: Admin, widgets: W[]): Promise<W[]> {
  const ids = widgets.flatMap((widget) => refIds(widget.settings));
  if (!ids.length) return widgets;
  const current = await currentHandles(admin, ids);
  if (!current) return widgets;
  return Promise.all(
    widgets.map(async (widget) => {
      const { value, changed } = updateRefs(widget.settings, current);
      if (!changed) return widget;
      await prisma.widget.update({ where: { id: widget.id }, data: { settings: value as Prisma.InputJsonValue } });
      return { ...widget, settings: value };
    }),
  );
}

/** Custom data rows with every picked handle brought up to date; changed ones are saved. */
export async function refreshRowRefs<R extends { id: string; content: Record<string, unknown> }>(admin: Admin, rows: R[]): Promise<R[]> {
  const ids = rows.flatMap((row) => refIds(row.content));
  if (!ids.length) return rows;
  const current = await currentHandles(admin, ids);
  if (!current) return rows;
  return Promise.all(
    rows.map(async (row) => {
      const { value, changed } = updateRefs(row.content, current);
      if (!changed) return row;
      await prisma.$executeRaw`UPDATE "ProductContent" SET "content" = ${JSON.stringify(value)}::jsonb WHERE "id" = ${row.id}`;
      return { ...row, content: value };
    }),
  );
}

/**
 * Does any section or Custom data row of the shop show this product/collection
 * under another handle? (Webhooks: then the shop is published again.)
 */
export async function hasStaleRef(shopId: string, id: string, handle: string): Promise<boolean> {
  const needle = `%${JSON.stringify(id)}%`;
  const [widgets, rows] = await Promise.all([
    prisma.$queryRaw<{ settings: unknown }[]>`SELECT "settings" FROM "Widget" WHERE "shopId" = ${shopId} AND "settings"::text LIKE ${needle}`,
    prisma.$queryRaw<{ content: unknown }[]>`SELECT "content" FROM "ProductContent" WHERE "shopId" = ${shopId} AND "content"::text LIKE ${needle}`,
  ]);
  // Titles aren't compared: only a handle change matters on the store.
  return [...widgets.map((row) => row.settings), ...rows.map((row) => row.content)].some((value) => staleHandle(value, id, handle));
}

function staleHandle(value: unknown, id: string, handle: string): boolean {
  if (Array.isArray(value)) return value.some((item) => staleHandle(item, id, handle));
  if (value && typeof value === "object") {
    const item = value as { id?: unknown; handle?: unknown; ref?: unknown };
    if (item.id === id && item.ref && item.handle !== handle) return true;
    return Object.values(value).some((inner) => staleHandle(inner, id, handle));
  }
  return false;
}
