import { randomBytes } from "node:crypto";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { refusal } from "./plan-state.server";
import type { CartDesign } from "../../packages/cart-core/src/types";
import { checkPublish, compileCart, compileTranslations } from "../../packages/cart-core/src/compile";
import { normalizeDesign, startDesign } from "../cart/design";

/**
 * ELX Cart Drawer storage and publishing.
 *
 * Rows live in "CartDrawer" / "CartDrawerVersion" and are read and written
 * with SQL (like Widget.customCss): a running dev server keeps the Prisma
 * client it started with, which doesn't know these tables yet.
 *
 * Publishing writes app-data metafields on the app installation:
 *   proven.cart            the compiled live design (storefront payload)
 *   proven.cart_t_<locale> that language's texts { key: text }
 * Each value must stay under Shopify's 128 KB limit.
 */

const NAMESPACE = "proven";
const KEY = "cart";
const T_PREFIX = "cart_t_";
/** Shopify's limit for one JSON metafield value. */
const CART_MAX_BYTES = 128 * 1024;
/** Above this, the editor warns (still publishes). */
const CART_WARN_BYTES = 100 * 1024;
const VERSIONS_KEPT = 20;

export interface DrawerRow {
  id: string;
  name: string;
  draft: CartDesign;
  published: CartDesign | null;
  publishedAt: string | null;
  isLive: boolean;
  template: string | null;
  createdAt: string;
  updatedAt: string;
}

type RawRow = Omit<DrawerRow, "draft" | "published" | "publishedAt" | "createdAt" | "updatedAt"> & {
  draft: unknown;
  published: unknown;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const newId = () => `cd${randomBytes(11).toString("hex")}`;

function toRow(raw: RawRow): DrawerRow {
  return {
    id: raw.id,
    name: raw.name,
    draft: normalizeDesign(raw.draft),
    published: raw.published ? (raw.published as CartDesign) : null,
    publishedAt: raw.publishedAt ? new Date(raw.publishedAt).toISOString() : null,
    isLive: Boolean(raw.isLive),
    template: raw.template,
    createdAt: new Date(raw.createdAt).toISOString(),
    updatedAt: new Date(raw.updatedAt).toISOString(),
  };
}

export async function shopIdOf(shop: string) {
  const row = await prisma.shop.findUniqueOrThrow({ where: { shop }, select: { id: true } });
  return row.id;
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function listDrawers(shopId: string): Promise<DrawerRow[]> {
  const rows = await prisma.$queryRaw<RawRow[]>`
    SELECT "id", "name", "draft", "published", "publishedAt", "isLive", "template", "createdAt", "updatedAt"
    FROM "CartDrawer" WHERE "shopId" = ${shopId} ORDER BY "isLive" DESC, "updatedAt" DESC`;
  return rows.map(toRow);
}

export async function getDrawer(shopId: string, id: string): Promise<DrawerRow | null> {
  const rows = await prisma.$queryRaw<RawRow[]>`
    SELECT "id", "name", "draft", "published", "publishedAt", "isLive", "template", "createdAt", "updatedAt"
    FROM "CartDrawer" WHERE "shopId" = ${shopId} AND "id" = ${id} LIMIT 1`;
  return rows[0] ? toRow(rows[0]) : null;
}

/** Name of the drawer that's live on the store, when it isn't `id`. */
export async function otherLiveName(shopId: string, id: string): Promise<string | null> {
  const rows = await prisma.$queryRaw<{ name: string }[]>`
    SELECT "name" FROM "CartDrawer" WHERE "shopId" = ${shopId} AND "isLive" = true AND "id" <> ${id} LIMIT 1`;
  return rows[0]?.name ?? null;
}

export const cleanName = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

async function uniqueName(shopId: string, wanted: string) {
  const rows = await prisma.$queryRaw<{ name: string }[]>`SELECT "name" FROM "CartDrawer" WHERE "shopId" = ${shopId}`;
  const taken = new Set(rows.map((row) => row.name));
  if (!taken.has(wanted)) return wanted;
  for (let n = 2; n < 500; n++) if (!taken.has(`${wanted} ${n}`)) return `${wanted} ${n}`;
  return `${wanted} ${Date.now()}`;
}

/** A new drawer from a template id, "blank" (no blocks), or "canvas" (the basics with a canvas block). */
export async function createDrawer(shopId: string, start: string, name?: string) {
  const { design, name: startName, template } = startDesign(start);
  const id = newId();
  const finalName = await uniqueName(shopId, cleanName(name) || startName);
  await prisma.$executeRaw`
    INSERT INTO "CartDrawer" ("id", "shopId", "name", "draft", "template", "updatedAt")
    VALUES (${id}, ${shopId}, ${finalName}, ${JSON.stringify(design)}::jsonb, ${template}, NOW())`;
  return id;
}

export async function duplicateDrawer(shopId: string, id: string) {
  const source = await getDrawer(shopId, id);
  if (!source) return null;
  const copy = newId();
  const name = await uniqueName(shopId, `${source.name} copy`.slice(0, 80));
  await prisma.$executeRaw`
    INSERT INTO "CartDrawer" ("id", "shopId", "name", "draft", "template", "updatedAt")
    VALUES (${copy}, ${shopId}, ${name}, ${JSON.stringify(source.draft)}::jsonb, ${source.template}, NOW())`;
  return copy;
}

export async function renameDrawer(shopId: string, id: string, name: string) {
  const clean = cleanName(name);
  if (!clean) return null;
  const count = await prisma.$executeRaw`
    UPDATE "CartDrawer" SET "name" = ${clean}, "updatedAt" = NOW() WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  return count ? clean : null;
}

export async function saveDraft(shopId: string, id: string, design: unknown) {
  const clean = normalizeDesign(design);
  const json = JSON.stringify(clean);
  if (Buffer.byteLength(json) > CART_MAX_BYTES * 4) throw new Error("This drawer is too large to save.");
  const count = await prisma.$executeRaw`
    UPDATE "CartDrawer" SET "draft" = ${json}::jsonb, "updatedAt" = NOW() WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  return count > 0;
}

/** Deletes a drawer; a live one is taken off the store first. */
export async function deleteDrawer(admin: AdminApiContext, shopId: string, id: string) {
  const drawer = await getDrawer(shopId, id);
  if (!drawer) return false;
  if (drawer.isLive) await clearStorefront(admin, shopId);
  await prisma.$executeRaw`DELETE FROM "CartDrawer" WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  return true;
}

// ---------------------------------------------------------------------------
// Publishing (app-data metafields)
// ---------------------------------------------------------------------------

const INSTALLATION = `#graphql
  query CartInstallation {
    currentAppInstallation {
      id
      metafields(namespace: "proven", first: 100) { nodes { key } }
    }
  }
`;
const SET = `#graphql
  mutation SetCart($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { field message } }
  }
`;
const DELETE = `#graphql
  mutation DeleteCart($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) { userErrors { field message } }
  }
`;

async function installation(admin: AdminApiContext) {
  const response = await admin.graphql(INSTALLATION);
  const { data } = await response.json();
  const id = data?.currentAppInstallation?.id as string | undefined;
  if (!id) throw new Error("No app installation id");
  const keys = ((data?.currentAppInstallation?.metafields?.nodes ?? []) as { key: string }[]).map((node) => node.key);
  return { id, keys };
}

async function setMetafields(admin: AdminApiContext, ownerId: string, entries: [string, string][]) {
  // metafieldsSet takes at most 25 metafields per call.
  for (let i = 0; i < entries.length; i += 25) {
    const response = await admin.graphql(SET, {
      variables: {
        metafields: entries.slice(i, i + 25).map(([key, value]) => ({ ownerId, namespace: NAMESPACE, key, type: "json", value })),
      },
    });
    const result = await response.json();
    const errors = result.data?.metafieldsSet?.userErrors ?? [];
    if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
  }
}

async function deleteMetafields(admin: AdminApiContext, ownerId: string, keys: string[]) {
  if (!keys.length) return;
  const response = await admin.graphql(DELETE, {
    variables: { metafields: keys.map((key) => ({ ownerId, namespace: NAMESPACE, key })) },
  });
  const result = await response.json();
  const errors = result.data?.metafieldsDelete?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
}

/** Metafield keys allow letters, digits, "-" and "_" ("pt-BR" stays "pt-BR"). */
const translationKey = (locale: string) => `${T_PREFIX}${locale.replace(/[^A-Za-z0-9_-]/g, "_")}`;

export interface CompiledCart {
  payload: string;
  translations: [string, string][];
  bytes: number;
  largest: number;
}

/** The storefront values for a design, with their sizes. */
function compileForStore(design: CartDesign): CompiledCart {
  const payload = JSON.stringify(compileCart(design));
  const translations = Object.entries(compileTranslations(design)).map(
    ([locale, texts]) => [translationKey(locale), JSON.stringify(texts)] as [string, string],
  );
  const sizes = [payload, ...translations.map(([, value]) => value)].map((value) => Buffer.byteLength(value));
  return { payload, translations, bytes: sizes.reduce((a, b) => a + b, 0), largest: Math.max(...sizes) };
}

async function writeStorefront(admin: AdminApiContext, compiled: CompiledCart) {
  const install = await installation(admin);
  await setMetafields(admin, install.id, [[KEY, compiled.payload], ...compiled.translations]);
  // Languages removed since the last publish: drop their texts.
  const keep = new Set(compiled.translations.map(([key]) => key));
  await deleteMetafields(
    admin,
    install.id,
    install.keys.filter((key) => key.startsWith(T_PREFIX) && !keep.has(key)),
  );
}

async function clearStorefront(admin: AdminApiContext, shopId: string) {
  const install = await installation(admin);
  await deleteMetafields(
    admin,
    install.id,
    install.keys.filter((key) => key === KEY || key.startsWith(T_PREFIX)),
  );
  await prisma.$executeRaw`UPDATE "CartDrawer" SET "isLive" = false WHERE "shopId" = ${shopId}`;
}

export type PublishResult =
  | { ok: true; bytes: number; warnSize: boolean }
  | { ok: false; error: string };

/** Saves `design` (when given) and makes this drawer the live one. */
export async function publishDrawer(
  admin: AdminApiContext,
  shopId: string,
  id: string,
  design?: unknown,
): Promise<PublishResult> {
  if (design !== undefined)
    try {
      await saveDraft(shopId, id, design);
    } catch (error) {
      console.error("Cart drawer save before publishing failed", error);
      return { ok: false, error: "Something went wrong and your changes weren't saved. Please try again." };
    }
  const drawer = await getDrawer(shopId, id);
  if (!drawer) return { ok: false, error: "This cart drawer no longer exists." };
  const refused = await refusal(admin, shopId, "Your design is saved. A live cart drawer is", (limits) => limits.cartDrawer);
  if (refused) return { ok: false, error: refused };
  const check = checkPublish(drawer.draft);
  if (!check.ok) return { ok: false, error: check.errors.join(" ") };
  let compiled: CompiledCart;
  try {
    compiled = compileForStore(drawer.draft);
  } catch (error) {
    console.error("compileCart failed", error);
    return { ok: false, error: "This drawer couldn't be prepared for your store. Check its blocks and try again." };
  }
  await writeStorefront(admin, compiled);
  const json = JSON.stringify(drawer.draft);
  await prisma.$transaction([
    prisma.$executeRaw`UPDATE "CartDrawer" SET "isLive" = false WHERE "shopId" = ${shopId} AND "id" <> ${id}`,
    prisma.$executeRaw`
      UPDATE "CartDrawer" SET "isLive" = true, "published" = ${json}::jsonb, "publishedAt" = NOW()
      WHERE "shopId" = ${shopId} AND "id" = ${id}`,
    prisma.$executeRaw`
      INSERT INTO "CartDrawerVersion" ("id", "drawerId", "design") VALUES (${newId()}, ${id}, ${json}::jsonb)`,
  ]);
  // Keep the newest versions only.
  await prisma.$executeRaw`
    DELETE FROM "CartDrawerVersion" WHERE "drawerId" = ${id} AND "id" NOT IN (
      SELECT "id" FROM "CartDrawerVersion" WHERE "drawerId" = ${id} ORDER BY "createdAt" DESC LIMIT ${VERSIONS_KEPT})`;
  return { ok: true, bytes: compiled.bytes, warnSize: compiled.largest > CART_WARN_BYTES };
}

/** Takes the live drawer off the store: the theme's own cart works again. */
export async function unpublishDrawer(admin: AdminApiContext, shopId: string, id: string) {
  const drawer = await getDrawer(shopId, id);
  if (!drawer?.isLive) return false;
  await clearStorefront(admin, shopId);
  return true;
}

/**
 * After auth: a reinstall starts with empty app metafields, so the live
 * drawer's published design goes back on the store.
 */
export async function republishLiveDrawer(admin: AdminApiContext, shopId: string) {
  const rows = await prisma.$queryRaw<{ published: unknown }[]>`
    SELECT "published" FROM "CartDrawer" WHERE "shopId" = ${shopId} AND "isLive" = true AND "published" IS NOT NULL LIMIT 1`;
  const published = rows[0]?.published;
  if (!published) return;
  const compiled = compileForStore(normalizeDesign(published));
  if (compiled.largest > CART_MAX_BYTES) return;
  await writeStorefront(admin, compiled);
}

// ---------------------------------------------------------------------------
// Theme status: is the app embed on in the live theme?
// ---------------------------------------------------------------------------

const THEME_SETTINGS = `#graphql
  query CartEmbedStatus {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        id
        name
        files(filenames: ["config/settings_data.json"], first: 1) {
          nodes { body { ... on OnlineStoreThemeFileBodyText { content } } }
        }
      }
    }
  }
`;

export interface EmbedStatus {
  /** null: couldn't be read (no access or an error). */
  enabled: boolean | null;
  themeName: string | null;
}

export async function embedStatus(admin: AdminApiContext): Promise<EmbedStatus> {
  try {
    const response = await admin.graphql(THEME_SETTINGS);
    const { data } = await response.json();
    const theme = data?.themes?.nodes?.[0];
    const content: string | undefined = theme?.files?.nodes?.[0]?.body?.content;
    if (!theme || !content) return { enabled: null, themeName: theme?.name ?? null };
    // settings_data.json may start with a /* … */ comment.
    const json = JSON.parse(content.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ""));
    const blocks = (json?.current?.blocks ?? {}) as Record<string, { type?: string; disabled?: boolean }>;
    const embed = Object.values(blocks).find((block) => /\/blocks\/cart-drawer\//.test(block?.type ?? ""));
    return { enabled: Boolean(embed && !embed.disabled), themeName: theme.name ?? null };
  } catch (error) {
    console.error("Cart embed status failed", error);
    return { enabled: null, themeName: null };
  }
}

export const embedDeepLink = (shop: string, apiKey: string) =>
  `https://${shop}/admin/themes/current/editor?context=apps&activateAppId=${apiKey}/cart-drawer`;

// ---------------------------------------------------------------------------
// "My store" preview products
// ---------------------------------------------------------------------------

const STORE_PRODUCTS = `#graphql
  query CartPreviewProducts {
    shop { currencyCode currencyFormats { moneyFormat } }
    products(first: 8, sortKey: UPDATED_AT, reverse: true, query: "status:active") {
      nodes {
        id
        handle
        title
        vendor
        featuredMedia { preview { image { url(transform: { maxWidth: 400 }) } } }
        variants(first: 3) { nodes { id title price compareAtPrice availableForSale } }
      }
    }
  }
`;

export interface StoreProduct {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  image: string | null;
  variants: { id: string; title: string; price: number; compareAt: number | null; available: boolean }[];
}

const cents = (amount: unknown) => (amount == null ? null : Math.round(Number(amount) * 100));

export interface StoreData {
  currency: string;
  moneyFormat: string;
  products: StoreProduct[];
}

const productCache = new Map<string, { at: number; value: StoreData }>();

/** Up to 8 of the merchant's products for the "My store" preview (cached 5 min). */
export async function storeProducts(admin: AdminApiContext, shop: string) {
  const hit = productCache.get(shop);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.value;
  let value: StoreData = { currency: "", moneyFormat: "", products: [] };
  try {
    const response = await admin.graphql(STORE_PRODUCTS);
    const { data } = await response.json();
    value = {
      currency: data?.shop?.currencyCode ?? "",
      moneyFormat: data?.shop?.currencyFormats?.moneyFormat ?? "",
      products: ((data?.products?.nodes ?? []) as {
        id: string;
        handle: string;
        title: string;
        vendor: string;
        featuredMedia?: { preview?: { image?: { url?: string } } };
        variants: { nodes: { id: string; title: string; price: string; compareAtPrice: string | null; availableForSale: boolean }[] };
      }[]).map((node) => ({
        id: node.id,
        handle: node.handle,
        title: node.title,
        vendor: node.vendor,
        image: node.featuredMedia?.preview?.image?.url ?? null,
        variants: node.variants.nodes.map((variant) => ({
          id: variant.id,
          title: variant.title,
          price: cents(variant.price) ?? 0,
          compareAt: cents(variant.compareAtPrice),
          available: variant.availableForSale,
        })),
      })),
    };
  } catch (error) {
    // Not cached: the next page tries again.
    console.error(`Cart preview products failed for ${shop}`, error);
    return value;
  }
  productCache.set(shop, { at: Date.now(), value });
  return value;
}
