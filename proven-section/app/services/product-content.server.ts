/**
 * Custom data (editor tab): different section content on some product or collection
 * pages. Rows live in "ProductContent" (raw SQL, works with a stale Prisma
 * client). Publishing resolves each row to product ids, picks the winning row per
 * product and section, and writes the merged settings into the product's app-owned
 * (or collection's) metafield `$app:proven.sections` = { CODE: { s, l?, h?, hl? } } (h, hl: the
 * prepared HTML, app/preview/prepare.server.js). The theme block reads it
 * (blocks/proven-section.liquid) and falls back to the section's own settings.
 */
import { randomUUID } from "node:crypto";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { Widget } from "@prisma/client";
import { liveWidgetIds } from "./plan-state.server";
import { inTurn } from "./publish-queue.server";
import { chunks, fitJson, hashOf } from "./section-metafields.server";
import { withHtml } from "../preview/prepare.server.js";
import prisma from "../db.server";
import { usableTranslations, type Settings } from "../widgets/registry";
import {
  byPriority,
  cleanTarget,
  contentIds,
  targetMatches,
  lineOp,
  ruleLines,
  type ContentRow,
  type ContentRule,
  type ContentTarget,
  type ProductFacts,
  type SectionCopy,
  rowAllowed,
  rowCopy,
} from "../widgets/productContent";

const NAMESPACE = "$app:proven";
const KEY = "sections";
/** Most products one row may cover (rules are resolved with the Admin API). */
const MAX_PRODUCTS = 5000;

type Raw = { id: string; widgetId: string; position: number; name: string | null; target: unknown; content: unknown; translations: unknown; updatedAt: Date };
const toRow = (raw: Raw): ContentRow => ({
  id: raw.id,
  widgetId: raw.widgetId,
  position: raw.position,
  name: raw.name,
  target: cleanTarget(raw.target) ?? { kind: "products", productIds: [] },
  content: (raw.content ?? {}) as Settings,
  translations: (raw.translations ?? {}) as Record<string, Settings>,
  updatedAt: raw.updatedAt.toISOString(),
});

/* ---------------------------------------------------------------- rows */

export async function listContent(shopId: string, widgetId: string, type?: string): Promise<ContentRow[]> {
  const rows = await prisma.$queryRaw<Raw[]>`
    SELECT "id", "widgetId", "position", "name", "target", "content", "translations", "updatedAt"
    FROM "ProductContent" WHERE "shopId" = ${shopId} AND "widgetId" = ${widgetId} ORDER BY "position", "createdAt"`;
  return byPriority(rows.map(toRow)).filter((row) => !type || rowAllowed(type, row.target));
}

export async function getContent(shopId: string, id: string): Promise<ContentRow | null> {
  const rows = await prisma.$queryRaw<Raw[]>`
    SELECT "id", "widgetId", "position", "name", "target", "content", "translations", "updatedAt"
    FROM "ProductContent" WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  return rows[0] ? toRow(rows[0]) : null;
}

/** Keeps only the section's content keys. */
function cleanContent(type: string, input: unknown): Settings {
  const allowed = new Set(contentIds(type));
  const out: Settings = {};
  for (const [key, value] of Object.entries((input ?? {}) as Settings)) if (allowed.has(key)) out[key] = value;
  return out;
}
/** A row without changes shows the section's own content: it is never published. */
const hasChanges = (row: ContentRow) => Object.keys(row.content).length > 0;

export async function createContent(
  shopId: string,
  widget: { id: string; type: string },
  input: { target: unknown; content?: unknown; translations?: unknown; name?: string | null },
): Promise<string> {
  const target = cleanTarget(input.target);
  if (!target) throw new Error("Pick products, collections or a rule first.");
  const id = `pc${randomUUID().replace(/-/g, "").slice(0, 22)}`;
  const content = cleanContent(widget.type, input.content);
  const translations = usableTranslations(widget.type, content, input.translations);
  await prisma.$executeRaw`
    INSERT INTO "ProductContent" ("id", "shopId", "widgetId", "position", "name", "target", "content", "translations", "updatedAt")
    VALUES (${id}, ${shopId}, ${widget.id},
      (SELECT COALESCE(MAX("position"), -1) + 1 FROM "ProductContent" WHERE "widgetId" = ${widget.id}),
      ${input.name?.trim().slice(0, 80) || null}, ${JSON.stringify(target)}::jsonb, ${JSON.stringify(content)}::jsonb, ${JSON.stringify(translations)}::jsonb, NOW())`;
  return id;
}

export async function updateContent(
  shopId: string,
  widget: { id: string; type: string },
  id: string,
  input: { name?: string | null; target?: unknown; content?: unknown; translations?: unknown },
) {
  const row = await getContent(shopId, id);
  if (!row || row.widgetId !== widget.id) return false;
  const target = input.target !== undefined ? (cleanTarget(input.target) ?? row.target) : row.target;
  const content = input.content !== undefined ? cleanContent(widget.type, input.content) : row.content;
  // Only texts this row changes: a field that follows the section again uses the section's translation.
  const translations = usableTranslations(widget.type, content, input.translations !== undefined ? input.translations : row.translations);
  const name = input.name !== undefined ? input.name?.trim().slice(0, 80) || null : row.name;
  await prisma.$executeRaw`
    UPDATE "ProductContent" SET "name" = ${name}, "target" = ${JSON.stringify(target)}::jsonb,
      "content" = ${JSON.stringify(content)}::jsonb, "translations" = ${JSON.stringify(translations)}::jsonb, "updatedAt" = NOW()
    WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  return true;
}

export async function deleteContent(shopId: string, id: string) {
  await prisma.$executeRaw`DELETE FROM "ProductContent" WHERE "shopId" = ${shopId} AND "id" = ${id}`;
}

/** New order of the rule rows (top rule wins). */
export async function reorderContent(shopId: string, widgetId: string, ids: string[]) {
  await prisma.$executeRaw`
    UPDATE "ProductContent" c SET "position" = o."n"::int - 1
    FROM unnest(${ids}::text[]) WITH ORDINALITY AS o("id", "n")
    WHERE c."shopId" = ${shopId} AND c."widgetId" = ${widgetId} AND c."id" = o."id"`;
}

const TITLES = `#graphql
  query ContentTitles($ids: [ID!]!) { nodes(ids: $ids) { ... on Product { id title } ... on Collection { id title } } }`;
/** Names of picked products or collections (a new row's address only carries their ids). */
export async function pickedTitles(admin: AdminApiContext, kind: "products" | "collections", ids: string[]): Promise<Record<string, string>> {
  const labels: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 250) {
    try {
      const response = await admin.graphql(TITLES, { variables: { ids: ids.slice(i, i + 250).map((id) => `gid://shopify/${kind === "products" ? "Product" : "Collection"}/${id}`) } });
      const { data } = await response.json();
      for (const node of (data?.nodes ?? []) as ({ id?: string; title?: string } | null)[]) if (node?.id) labels[tail(node.id)] = node.title ?? "";
    } catch (error) {
      console.error("Custom data titles failed", error);
    }
  }
  return labels;
}

/* ------------------------------------------------------- rule → products */

const tail = (id: string) => String(id).split("/").pop() ?? "";
const quote = (value: string) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const SEARCH_FIELD: Record<Exclude<ContentRule["field"], "collection">, string> = { type: "product_type", vendor: "vendor", tag: "tag" };

const SEARCH = `#graphql
  query ContentProducts($query: String!, $after: String) {
    products(first: 250, after: $after, query: $query) { nodes { id productType vendor tags } pageInfo { hasNextPage endCursor } }
  }`;
const IN_COLLECTION = `#graphql
  query ContentCollection($id: ID!, $after: String) {
    collection(id: $id) { products(first: 250, after: $after) { nodes { id } pageInfo { hasNextPage endCursor } } }
  }`;

type Page<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };

/** Product ids one rule matches (search is loose, so type/vendor/tag are re-checked exactly). */
async function ruleProducts(admin: AdminApiContext, rule: ContentRule, cap = MAX_PRODUCTS): Promise<{ ids: string[]; capped: boolean }> {
  const ids: string[] = [];
  let after: string | null = null;
  for (let page = 0; page < Math.ceil(cap / 250) + 1; page++) {
    if (rule.field === "collection") {
      const response: Response = await admin.graphql(IN_COLLECTION, { variables: { id: `gid://shopify/Collection/${tail(rule.value)}`, after } });
      const { data }: { data?: { collection?: { products: Page<{ id: string }> } } } = await response.json();
      const products = data?.collection?.products;
      if (!products) break;
      ids.push(...products.nodes.map((node) => tail(node.id)));
      if (!products.pageInfo.hasNextPage) break;
      after = products.pageInfo.endCursor;
    } else {
      const response: Response = await admin.graphql(SEARCH, { variables: { query: `${SEARCH_FIELD[rule.field]}:${quote(rule.value)}`, after } });
      const { data }: { data?: { products?: Page<{ id: string; productType: string; vendor: string; tags: string[] }> } } = await response.json();
      const products = data?.products;
      if (!products) break;
      for (const node of products.nodes) {
        const facts: ProductFacts = { id: tail(node.id), type: node.productType ?? "", vendor: node.vendor ?? "", tags: node.tags ?? [], collections: [] };
        if (targetMatches({ kind: "rule", rules: [rule] }, facts)) ids.push(facts.id);
      }
      if (!products.pageInfo.hasNextPage) break;
      after = products.pageInfo.endCursor;
    }
    if (ids.length >= cap) return { ids: ids.slice(0, cap), capped: true };
  }
  return { ids, capped: false };
}

/** Every product id of the store (up to the cap), for "is not" lines. */
async function allProductIds(admin: AdminApiContext, cap = MAX_PRODUCTS): Promise<{ ids: string[]; capped: boolean }> {
  const ids: string[] = [];
  let after: string | null = null;
  for (let page = 0; page < Math.ceil(cap / 250) + 1; page++) {
    const response: Response = await admin.graphql(SEARCH, { variables: { query: "", after } });
    const { data }: { data?: { products?: Page<{ id: string }> } } = await response.json();
    const products = data?.products;
    if (!products) break;
    ids.push(...products.nodes.map((node) => tail(node.id)));
    if (ids.length >= cap) return { ids: ids.slice(0, cap), capped: true };
    if (!products.pageInfo.hasNextPage) break;
    after = products.pageInfo.endCursor;
  }
  return { ids, capped: false };
}

/** The ids a row covers: product ids, or collection ids for collection rows. */
type LineCount = { field: ContentRule["field"]; count: number };
export async function resolveTarget(
  admin: AdminApiContext,
  target: ContentTarget,
): Promise<{ ids: string[]; capped: boolean; lines?: LineCount[]; groups?: { count: number; lines: LineCount[] }[] }> {
  if (target.kind === "products") return { ids: target.productIds, capped: false };
  if (target.kind === "collections") return { ids: target.collectionIds, capped: false };
  let capped = false;
  /** One line per field: any of its values counts. */
  // "is not" lines subtract from every product of the store: read once, only when needed.
  let everything: Promise<Set<string>> | null = null;
  const allIds = () =>
    (everything ??= allProductIds(admin).then((found) => {
      if (found.capped) capped = true;
      return new Set(found.ids);
    }));
  const lineSets = async (rules: ContentRule[]) =>
    Promise.all(
      ruleLines(rules.filter((rule) => rule.value)).map(async (line) => {
        // Each value on its own (without the line's operator), then combined by it.
        const found = await Promise.all(line.rules.map((rule) => ruleProducts(admin, { field: rule.field, value: rule.value })));
        if (found.some((set) => set.capped)) capped = true;
        const sets = found.map((set) => new Set(set.ids));
        const op = lineOp(line.rules);
        let ids: Set<string>;
        if (op === "all") ids = sets.slice(1).reduce((have, set) => new Set([...have].filter((id) => set.has(id))), sets[0] ?? new Set<string>());
        else {
          const union = new Set(sets.flatMap((set) => [...set]));
          ids = op === "not" ? new Set([...(await allIds())].filter((id) => !union.has(id))) : union;
        }
        return { field: line.field, ids };
      }),
    );
  /** Sets joined by and (in every one) or by or (in any). */
  const join = (sets: Set<string>[], match: "any" | "all" | undefined) =>
    sets.slice(1).reduce((ids, set) => (match === "any" ? new Set([...ids, ...set]) : new Set([...ids].filter((id) => set.has(id)))), sets[0] ?? new Set<string>());
  const [own, groups] = await Promise.all([
    lineSets(target.rules),
    Promise.all((target.groups ?? []).map(async (group) => ({ match: group.match, lines: await lineSets(group.rules) }))),
  ]);
  const filledGroups = groups.filter((group) => group.lines.length);
  const groupSets = filledGroups.map((group) => join(group.lines.map((line) => line.ids), group.match));
  const items = [...own.map((line) => line.ids), ...groupSets];
  const list = [...join(items, target.match)];
  return {
    ids: list.slice(0, MAX_PRODUCTS),
    capped: capped || list.length > MAX_PRODUCTS,
    lines: own.map((line) => ({ field: line.field, count: line.ids.size })),
    // One entry per group with a value, in order.
    groups: filledGroups.map((group, i) => ({ count: groupSets[i].size, lines: group.lines.map((line) => ({ field: line.field, count: line.ids.size })) })),
  };
}

/** Values merchants can pick in a rule: product types, vendors, tags. */
const VALUES = `#graphql
  query ContentValues { productTypes(first: 250) { nodes } productVendors(first: 250) { nodes } productTags(first: 250) { nodes } }`;
export async function ruleValues(admin: AdminApiContext): Promise<{ type: string[]; vendor: string[]; tag: string[] }> {
  try {
    const response = await admin.graphql(VALUES);
    const { data } = await response.json();
    // Rules ignore upper and lower case, so "SHOES" and "Shoes" are one choice.
    const list = (value: { nodes?: string[] } | undefined) =>
      [...new Map((value?.nodes ?? []).filter(Boolean).map((item) => [item.trim().toLowerCase(), item])).values()].sort((a, b) => a.localeCompare(b));
    return { type: list(data?.productTypes), vendor: list(data?.productVendors), tag: list(data?.productTags) };
  } catch (error) {
    console.error("Product rule values failed", error);
    return { type: [], vendor: [], tag: [] };
  }
}

/* ------------------------------------------------------------ publishing */

type Compiled = Record<string, SectionCopy>;

const SET = `#graphql
  mutation ContentSet($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { field message } } }`;
const DELETE = `#graphql
  mutation ContentDelete($metafields: [MetafieldIdentifierInput!]!) { metafieldsDelete(metafields: $metafields) { userErrors { field message } } }`;

async function inParallel<T>(items: T[], limit: number, run: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await run(items[next++]);
    }),
  );
}
/** One owner's metafield value from the copies of its sections ({ CODE: copy }). */
function ownerJson(id: string, copies: Map<string, ReturnType<typeof rowCopy>>): string | null {
  const value = Object.fromEntries([...copies].sort(([a], [b]) => (a < b ? -1 : 1)).map(([code, copy]) => [code, { ...copy }]));
  return fitJson(`Custom data of ${ownerGid(id)}`, value, Object.values(value));
}

/**
 * Products and collections share the publish log: a collection's key is "c" + its id.
 */
const collectionKey = (id: string) => `c${id}`;
const ownerGid = (key: string) => (key.startsWith("c") ? `gid://shopify/Collection/${key.slice(1)}` : `gid://shopify/Product/${key}`);
const GONE = /not found|does not exist|invalid owner|owner.*(invalid|exist)/i;

async function writeOwners(admin: AdminApiContext, shopId: string, values: Map<string, string>, remove: string[]) {
  const errors: string[] = [];
  await inParallel(chunks([...values.entries()], 25), 3, async (given) => {
    const set = async (items: [string, string][]) => {
      const response = await admin.graphql(SET, {
        variables: { metafields: items.map(([id, value]) => ({ ownerId: ownerGid(id), namespace: NAMESPACE, key: KEY, type: "json", value })) },
      });
      const result = await response.json();
      return (result.data?.metafieldsSet?.userErrors ?? []) as { field?: string[] | null; message: string }[];
    };
    let batch = given;
    let userErrors = await set(batch);
    // One deleted product or collection fails the whole batch: leave it out and write the rest.
    const gone = new Set(userErrors.filter((error) => GONE.test(error.message)).map((error) => Number(error.field?.[1])));
    if (gone.size && gone.size === userErrors.length && ![...gone].some(Number.isNaN)) {
      batch = batch.filter((_, index) => !gone.has(index));
      userErrors = batch.length ? await set(batch) : [];
    }
    if (userErrors.length) {
      errors.push(...userErrors.map((error) => error.message));
      return;
    }
    if (batch.length)
      await prisma.$executeRaw`
        INSERT INTO "ProductContentPublish" ("shopId", "productId", "hash", "updatedAt")
        SELECT ${shopId}, p."id", p."hash", NOW()
        FROM unnest(${batch.map(([id]) => id)}::text[], ${batch.map(([, value]) => hashOf(value))}::text[]) AS p("id", "hash")
        ON CONFLICT ("shopId", "productId") DO UPDATE SET "hash" = EXCLUDED."hash", "updatedAt" = NOW()`;
  });
  await inParallel(chunks(remove, 50), 2, async (batch) => {
    const response = await admin.graphql(DELETE, {
      variables: { metafields: batch.map((id) => ({ ownerId: ownerGid(id), namespace: NAMESPACE, key: KEY })) },
    });
    const result = await response.json();
    const userErrors = (result.data?.metafieldsDelete?.userErrors ?? []) as { message: string }[];
    // A deleted product has nothing left to clean up.
    if (userErrors.length && !userErrors.every((error) => GONE.test(error.message))) {
      errors.push(...userErrors.map((error) => error.message));
      return;
    }
    await prisma.$executeRaw`DELETE FROM "ProductContentPublish" WHERE "shopId" = ${shopId} AND "productId" = ANY(${batch})`;
  });
  if (errors.length) throw new Error([...new Set(errors)].join("; "));
}

async function allRows(shopId: string) {
  const rows = await prisma.$queryRaw<(Raw & { type: string })[]>`
    SELECT c."id", c."widgetId", c."position", c."name", c."target", c."content", c."translations", c."updatedAt", w."type"
    FROM "ProductContent" c JOIN "Widget" w ON w."id" = c."widgetId" WHERE c."shopId" = ${shopId}`;
  // Rows that make no sense for their section type never reach the store.
  return rows.filter((row) => rowAllowed(row.type, toRow(row).target)).map(toRow);
}

export interface PublishReport {
  products: number;
  written: number;
  removed: number;
  capped: boolean;
}

/**
 * Writes every product's metafield from all rows of the shop. Called after every
 * section publish (publishWidgets) and after Product content changes.
 */
export async function publishProductContent(
  admin: AdminApiContext,
  shopId: string,
  base: { compiled: Compiled; widgets: Pick<Widget, "id" | "code">[] },
): Promise<PublishReport> {
  const { refreshRowRefs } = await import("./refs.server");
  const [rows, published] = await Promise.all([
    allRows(shopId).then((found) => refreshRowRefs(admin, found)),
    prisma.$queryRaw<{ productId: string; hash: string }[]>`SELECT "productId", "hash" FROM "ProductContentPublish" WHERE "shopId" = ${shopId}`,
  ]);
  if (!rows.length && !published.length) return { products: 0, written: 0, removed: 0, capped: false };
  const codeOf = new Map(base.widgets.map((widget) => [widget.id, widget.code]));
  // product id (or "c" + collection id) → { CODE: winning row }
  const winners = new Map<string, Map<string, ContentRow>>();
  let capped = false;
  const byWidget = new Map<string, ContentRow[]>();
  // A row with no changes yet would only repeat the section's own content.
  for (const row of rows.filter(hasChanges))
    if (base.compiled[codeOf.get(row.widgetId) ?? ""]) byWidget.set(row.widgetId, [...(byWidget.get(row.widgetId) ?? []), row]);
  // The same rule in several sections is looked up once.
  const keyOf = (row: ContentRow) => JSON.stringify(row.target);
  const targets = new Map([...byWidget.values()].flat().map((row) => [keyOf(row), row.target]));
  const covers = new Map<string, Awaited<ReturnType<typeof resolveTarget>>>();
  await inParallel([...targets], 3, async ([key, target]) => void covers.set(key, await resolveTarget(admin, target)));
  for (const [widgetId, list] of byWidget) {
    const code = codeOf.get(widgetId)!;
    // Lowest priority first, so higher rows overwrite.
    for (const row of byPriority(list).reverse()) {
      const resolved = covers.get(keyOf(row))!;
      capped ||= resolved.capped;
      for (const found of resolved.ids) {
        const id = row.target.kind === "collections" ? collectionKey(found) : found;
        const map = winners.get(id) ?? new Map<string, ContentRow>();
        map.set(code, row);
        winners.set(id, map);
      }
    }
  }
  // A row's copy is the same for every product it covers: prepared once.
  const copies = new Map<ContentRow, ReturnType<typeof rowCopy>>();
  const copyOf = (code: string, row: ContentRow) => {
    const known = copies.get(row);
    if (known) return known;
    const copy = withHtml(base.compiled[code].type, rowCopy(base.compiled[code], row));
    copies.set(row, copy);
    return copy;
  };
  const values = new Map<string, string>();
  for (const [id, map] of winners) {
    const json = ownerJson(id, new Map([...map].map(([code, row]) => [code, copyOf(code, row)])));
    if (json) values.set(id, json);
  }
  const old = new Map(published.map((row) => [row.productId, row.hash]));
  const changed = new Map([...values].filter(([id, value]) => old.get(id) !== hashOf(value)));
  const remove = [...old.keys()].filter((id) => !values.has(id));
  await writeOwners(admin, shopId, changed, remove);
  return { products: values.size, written: changed.size, removed: remove.length, capped };
}

/** The sections that are on the store (on Free: the picked ones). */
async function liveWidgets(shopId: string) {
  const [widgets, picked] = await Promise.all([prisma.widget.findMany({ where: { shopId } }), liveWidgetIds(shopId)]);
  return picked ? widgets.filter((widget) => picked.has(widget.id)) : widgets;
}

/** Re-runs publishing from the database (Product content tab saves). */
export function republishProductContent(admin: AdminApiContext, shopId: string): Promise<PublishReport> {
  return inTurn(shopId, "content", async () => {
    const { compileWidgets } = await import("./widgets.server");
    const widgets = await liveWidgets(shopId);
    return publishProductContent(admin, shopId, { compiled: compileWidgets(widgets).widgets, widgets });
  });
}

/* -------------------------------------------------- one product at a time */

const FACTS = `#graphql
  query ContentFacts($id: ID!) {
    product(id: $id) { id title productType vendor tags collections(first: 250) { nodes { id title } } }
  }`;
async function productFacts(admin: AdminApiContext, id: string): Promise<(ProductFacts & { title: string; collectionTitles: Record<string, string> }) | null> {
  const response = await admin.graphql(FACTS, { variables: { id: `gid://shopify/Product/${tail(id)}` } });
  const { data } = await response.json();
  const product = data?.product;
  if (!product) return null;
  const collections = (product.collections?.nodes ?? []) as { id: string; title: string }[];
  return {
    id: tail(product.id),
    title: product.title,
    type: product.productType ?? "",
    vendor: product.vendor ?? "",
    tags: product.tags ?? [],
    collections: collections.map((collection) => tail(collection.id)),
    collectionTitles: Object.fromEntries(collections.map((collection) => [tail(collection.id), collection.title])),
  };
}

/** "Check a product": which row a product gets, and why. */
export async function checkProduct(admin: AdminApiContext, shopId: string, widgetId: string, productId: string) {
  const [facts, rows] = await Promise.all([productFacts(admin, productId), listContent(shopId, widgetId)]);
  if (!facts) return null;
  const matching = rows.filter((row) => targetMatches(row.target, facts));
  // Rows without changes are never published (see publishProductContent), so they can't win.
  const filled = matching.filter(hasChanges);
  return {
    productId: facts.id,
    title: facts.title,
    winner: filled[0]?.id ?? null,
    alsoMatches: filled.slice(1).map((row) => row.id),
    empty: matching.filter((row) => !filled.includes(row)).map((row) => row.id),
  };
}

/** Webhook (products/create, products/update): re-checks that one product against every rule. */
export async function refreshProduct(admin: AdminApiContext, shopId: string, productId: string) {
  const [rows, [old]] = await Promise.all([
    allRows(shopId),
    prisma.$queryRaw<{ hash: string }[]>`
      SELECT "hash" FROM "ProductContentPublish" WHERE "shopId" = ${shopId} AND "productId" = ${tail(productId)}`,
  ]);
  if (!rows.some((row) => row.target.kind === "rule") && !old) return;
  const [facts, widgets, { compileWidgets }] = await Promise.all([productFacts(admin, productId), liveWidgets(shopId), import("./widgets.server")]);
  if (!facts) return;
  const compiled = compileWidgets(widgets).widgets;
  const value = new Map<string, ReturnType<typeof rowCopy>>();
  for (const widget of widgets) {
    if (!compiled[widget.code]) continue;
    const winner = byPriority(rows.filter((row) => row.widgetId === widget.id && hasChanges(row))).find((row) => targetMatches(row.target, facts));
    if (winner) value.set(widget.code, withHtml(widget.type, rowCopy(compiled[widget.code], winner)));
  }
  if (!value.size) {
    if (old) await writeOwners(admin, shopId, new Map(), [facts.id]);
    return;
  }
  const json = ownerJson(facts.id, value);
  if (!json || old?.hash === hashOf(json)) return;
  await writeOwners(admin, shopId, new Map([[facts.id, json]]), []);
}
