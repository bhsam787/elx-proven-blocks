import { PATCH_LABEL, withVariant } from "../bundles/lib";
import { testDays, type BundleTestInfo } from "../bundles/testResults";
import { randomBytes } from "node:crypto";
import { bakeBundle } from "../bundles/style";
import { Prisma } from "@prisma/client";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { bundleStatTable } from "./device-stats.server";
import { saveBundleResult } from "./test-results.server";
import type { DeviceFilter } from "../utils/device";
import prisma from "../db.server";
import { refusal } from "./plan-state.server";
import { inTurn } from "./publish-queue.server";
import type { Bundle, BundleKind, EvalDiscount, EvalLine, FnConfig, FnOffer } from "../../packages/bundle-core/src/types";
import { buildSectionOffers, OFFER_TYPES, offerSourcesOf, type OfferSource } from "./section-offers.server";
import {
  bundleReach,
  checkBundle,
  cleanBundle,
  sharedProducts,
  type BundleReach,
  compileAll,
  referencedProductIds,
  compileFunction,
  compileFunctionConfig,
  targetProductIds,
  type CompileEntry,
} from "../../packages/bundle-core/src/compile";
import { LIMITS } from "../plans";
import { evaluate } from "../../packages/bundle-core/src/evaluate";

/**
 * ELX Bundles storage, publishing and the discount sync.
 *
 * Rows live in "Bundle" / "BundleDailyStat", read and written with SQL (like
 * cart.server.ts): a running dev server keeps the Prisma client it started
 * with, which doesn't know these tables.
 *
 * Publishing (syncBundles) writes, from every active / scheduled bundle:
 *  - app-data metafield proven.bundles (CompiledBundles) for the storefront block;
 *  - ONE automatic app discount "ELX Bundles" per shop, run by the
 *    `elx-bundle-discount` Function, with its config in the discount's
 *    metafield $app:bundles / config (FnConfig). Shopify passes metafields
 *    over 10 kB to no Function: publishing refuses a bundle that doesn't fit, and
 *    should the config still grow past it (a collection got more products), the
 *    lowest-priority bundles leave the discount AND the storefront, so no
 *    price is shown that checkout doesn't give.
 *  The same discount also prices the section offers (free gift progress,
 *  second-item offer: FnConfig.o, section-offers.server.ts), synced from
 *  syncBundles and, after sections are published, from syncSectionOffers.
 *  The discount is deactivated when neither a bundle nor an offer is live.
 */

const NAMESPACE = "proven";
const KEY = "bundles";
const FN_NAMESPACE = "$app:bundles";
const FN_KEY = "config";
const FUNCTION_HANDLE = "elx-bundle-discount";
export const DISCOUNT_TITLE = "ELX Bundles";
/** Automatic discount titles are unique per store: used when another app already has one called "ELX Bundles". */
export const DISCOUNT_TITLE_ALT = "ELX Bundles (ELX Proven Section)";
/** Shopify's limit for one JSON metafield value. */
const STORE_MAX_BYTES = 128 * 1024;
const STORE_WARN_BYTES = 100 * 1024;
/** Larger metafield values aren't passed to Functions. */
const FN_MAX_BYTES = 10_000;
const KINDS: BundleKind[] = ["tiers", "set", "bxgy", "box"];
const SECTION_OFFER_COMBINES = { order: true, product: false, shipping: true };

type Status = "draft" | "active" | "paused" | "scheduled";
type Result = { ok: true } | { ok: false; error: string };
type Counters = { views: number; selects: number; adds: number; orders: number; revenue: number; units: number };

export interface BundleRow {
  id: string;
  code: string;
  name: string;
  kind: BundleKind;
  status: Status;
  updatedAt: string;
  publishedAt: string | null;
  /** The draft differs from what's live. */
  changed: boolean;
  stats7d: { views: number; adds: number; orders: number; revenue: number };
}

interface RawRow {
  id: string;
  code: string;
  name: string;
  kind: string;
  status: string;
  draft: unknown;
  published: unknown;
  publishedAt: Date | null;
  /** Start date of the published bundle. */
  startsAt: string | null;
  updatedAt: Date;
}

/** "scheduled" turns "active" once the start date has passed (no job needed). */
function effectiveStatus(row: { status: string; startsAt: string | null }): Status {
  const status = asStatus(row.status);
  if (status !== "scheduled") return status;
  return row.startsAt && Date.parse(row.startsAt) > Date.now() ? "scheduled" : "active";
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
const asStatus = (s: string): Status => (s === "active" || s === "paused" || s === "scheduled" ? s : "draft");
const asKind = (k: string): BundleKind => (KINDS.includes(k as BundleKind) ? (k as BundleKind) : "tiers");
const newId = () => `bn${randomBytes(11).toString("hex")}`;
const cleanName = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

async function shopIdOf(shopDomain: string): Promise<string | null> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Shop" WHERE "shop" = ${shopDomain} LIMIT 1`;
  return rows[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

async function uniqueCode(shopId: string): Promise<string> {
  const rows = await prisma.$queryRaw<{ code: string }[]>`SELECT "code" FROM "Bundle" WHERE "shopId" = ${shopId}`;
  const taken = new Set(rows.map((r) => r.code));
  for (let attempt = 0; attempt < 200; attempt++) {
    const bytes = randomBytes(attempt < 100 ? 4 : 6);
    let tail = "";
    for (const b of bytes) tail += ALPHABET[b % ALPHABET.length];
    const code = `BND-${tail}`;
    if (!taken.has(code)) return code;
  }
  throw new Error("Couldn't make a bundle code");
}

async function uniqueName(shopId: string, wanted: string, exceptId?: string) {
  const rows = await prisma.$queryRaw<{ name: string; id: string }[]>`SELECT "name", "id" FROM "Bundle" WHERE "shopId" = ${shopId}`;
  const taken = new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.name));
  if (!taken.has(wanted)) return wanted;
  for (let n = 2; n < 500; n++) if (!taken.has(`${wanted} ${n}`)) return `${wanted} ${n}`;
  return `${wanted} ${Date.now()}`;
}

async function readRow(shopId: string, id: string): Promise<RawRow | null> {
  const rows = await prisma.$queryRaw<RawRow[]>`
    SELECT "id", "code", "name", "kind", "status", "draft", "published", "publishedAt", "published"->'rules'->>'startsAt' AS "startsAt", "updatedAt"
    FROM "Bundle" WHERE "shopId" = ${shopId} AND "id" = ${id} LIMIT 1`;
  return rows[0] ?? null;
}

const emptyCounters = (): Counters => ({ views: 0, selects: 0, adds: 0, orders: 0, revenue: 0, units: 0 });

export async function listBundles(shopId: string): Promise<BundleRow[]> {
  const [rows, stats] = await Promise.all([
    // Draft and published are compared by the database (jsonb ignores key order): they can be large.
    prisma.$queryRaw<(Omit<RawRow, "draft" | "published"> & { changed: boolean })[]>`
      SELECT "id", "code", "name", "kind", "status", "publishedAt", "published"->'rules'->>'startsAt' AS "startsAt", "updatedAt",
        "draft" IS DISTINCT FROM "published" AS "changed"
      FROM "Bundle" WHERE "shopId" = ${shopId} ORDER BY "updatedAt" DESC`,
    prisma.$queryRaw<{ bundleId: string; views: bigint; adds: bigint; orders: bigint; revenue: bigint }[]>`
      SELECT s."bundleId", SUM(s."views") AS "views", SUM(s."adds") AS "adds", SUM(s."orders") AS "orders", SUM(s."revenue") AS "revenue"
      FROM "BundleDailyStat" s JOIN "Bundle" b ON b."id" = s."bundleId"
      WHERE b."shopId" = ${shopId} AND s."day" >= (CURRENT_DATE - INTERVAL '6 days')
      GROUP BY s."bundleId"`,
  ]);
  const byId = new Map(stats.map((s) => [s.bundleId, s]));
  return rows.map((row) => {
    const s = byId.get(row.id);
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      kind: asKind(row.kind),
      status: effectiveStatus(row),
      updatedAt: new Date(row.updatedAt).toISOString(),
      publishedAt: iso(row.publishedAt),
      changed: row.changed,
      stats7d: {
        views: Number(s?.views ?? 0),
        adds: Number(s?.adds ?? 0),
        orders: Number(s?.orders ?? 0),
        revenue: Number(s?.revenue ?? 0),
      },
    };
  });
}

export async function getBundle(
  shopId: string,
  id: string,
): Promise<{
  id: string;
  code: string;
  name: string;
  kind: BundleKind;
  status: Status;
  draft: Bundle;
  published: Bundle | null;
  updatedAt: string;
} | null> {
  const row = await readRow(shopId, id);
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: asKind(row.kind),
    status: effectiveStatus(row),
    draft: cleanBundle(row.draft),
    published: row.published ? cleanBundle(row.published) : null,
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export async function createBundle(shopId: string, input: { bundle: Bundle; name?: string }): Promise<{ id: string; code: string }> {
  const bundle = cleanBundle(input.bundle);
  const name = await uniqueName(shopId, cleanName(input.name) || bundle.name);
  bundle.name = name;
  const id = newId();
  // A code clash (two creates at once) retries with a new code.
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = await uniqueCode(shopId);
    try {
      await prisma.$executeRaw`
        INSERT INTO "Bundle" ("id", "shopId", "code", "name", "kind", "status", "draft", "template", "updatedAt")
        VALUES (${id}, ${shopId}, ${code}, ${name}, ${bundle.kind}, 'draft', ${JSON.stringify(bundle)}::jsonb, ${bundle.template ?? null}, NOW())`;
      return { id, code };
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  throw new Error("Couldn't create the bundle");
}

export async function saveBundleDraft(shopId: string, id: string, bundle: unknown): Promise<Result> {
  const row = await readRow(shopId, id);
  if (!row) return { ok: false, error: "This bundle no longer exists." };
  let clean: Bundle;
  try {
    clean = cleanBundle(bundle);
  } catch (error) {
    console.error("cleanBundle failed", error);
    return { ok: false, error: "This bundle couldn't be read. Reload the page and try again." };
  }
  if (clean.kind !== row.kind) return { ok: false, error: "A bundle's type can't change. Make a new bundle instead." };
  clean.name = cleanName(clean.name) || row.name;
  const name = clean.name === row.name ? row.name : await uniqueName(shopId, clean.name, id);
  clean.name = name;
  const json = JSON.stringify(clean);
  if (Buffer.byteLength(json) > STORE_MAX_BYTES) return { ok: false, error: "This bundle is too large to save. Shorten texts or custom CSS." };
  await prisma.$executeRaw`
    UPDATE "Bundle" SET "draft" = ${json}::jsonb, "name" = ${name}, "updatedAt" = NOW()
    WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  return { ok: true };
}

export async function duplicateBundle(shopId: string, id: string): Promise<{ id: string; code: string }> {
  const source = await getBundle(shopId, id);
  if (!source) throw new Error("This bundle no longer exists.");
  // A copy never inherits a running test or its results.
  const bundle: Bundle = { ...source.draft };
  delete bundle.test;
  return createBundle(shopId, { bundle, name: `${source.name} copy`.slice(0, 80) });
}

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------

export async function publishBundle(admin: AdminApiContext, shopDomain: string, id: string): Promise<Result> {
  const shopId = await shopIdOf(shopDomain);
  if (!shopId) return { ok: false, error: "Shop not found." };
  const row = await readRow(shopId, id);
  if (!row) return { ok: false, error: "This bundle no longer exists." };
  const bundle = cleanBundle(row.draft);
  const problems = checkBundle(bundle);
  if (problems.length) return { ok: false, error: problems.join(" ") };
  const refused =
    (await noRoom(admin, shopId, id)) ??
    (bundle.test?.status === "running" ? await refusal(admin, shopId, "Bundle A/B tests are", (limits) => limits.bundleTests) : null);
  if (refused) return { ok: false, error: refused };
  const tooBig = await noSpace(admin, shopId, row.code, bundle);
  if (tooBig) return { ok: false, error: tooBig };
  const startsAt = bundle.rules.startsAt ? Date.parse(bundle.rules.startsAt) : 0;
  const status: Status = startsAt > Date.now() ? "scheduled" : "active";
  const json = JSON.stringify(bundle);
  await recordBundleTests(shopId, id, bundle);
  await prisma.$executeRaw`
    UPDATE "Bundle" SET "published" = ${json}::jsonb, "draft" = ${json}::jsonb, "publishedAt" = NOW(), "status" = ${status}, "updatedAt" = NOW()
    WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  const sync = await syncBundles(admin, shopDomain);
  if (!sync.ok) return { ok: false, error: `Saved as live, but your store couldn't be updated: ${sync.error}` };
  return { ok: true };
}

/** Why the plan doesn't allow one more live bundle, or null. `id`: the one going live (it doesn't count against itself). */
async function noRoom(admin: AdminApiContext, shopId: string, id: string) {
  const rows = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(*) AS "n" FROM "Bundle" WHERE "shopId" = ${shopId} AND "status" IN ('active', 'scheduled') AND "id" <> ${id}`;
  const others = Number(rows[0]?.n ?? 0);
  const most = LIMITS.pro.liveBundles;
  if (others >= most) return `${most} bundles can be live at once. Pause one first.`;
  return refusal(
    admin,
    shopId,
    others ? "Your plan has 1 live bundle: pause the other one first, or upgrade. More live bundles are" : "Your bundle is saved. Live bundles are",
    (limits) => limits.liveBundles > others,
  );
}

/**
 * Why the checkout discount can't hold this bundle next to the other live ones, or null.
 * Past Shopify's 10 kB it would be shown with a price that checkout doesn't give.
 */
async function noSpace(admin: AdminApiContext, shopId: string, code: string, bundle: Bundle): Promise<string | null> {
  const [others, collections] = await Promise.all([
    liveBundleEntries(admin, shopId, false),
    resolveCollections(admin, bundle.target.mode === "collections" ? bundle.target.collectionIds : []),
  ]);
  const own: CompileEntry = { code, bundle, resolved: resolvedOf(bundle, collections) };
  if (configBytes([own]) > FN_MAX_BYTES) return "This bundle has too many products for the checkout discount. Use fewer products.";
  if (configBytes([own, ...others.filter((entry) => entry.code !== code)]) > FN_MAX_BYTES)
    return "Your live bundles together have too many products for the checkout discount. Pause one, or use fewer products.";
  return null;
}

/**
 * Writes down the result of the published, running test of one bundle (or of every bundle,
 * on uninstall). Call it before the test ends; never throws. `next`: what is about to be
 * published, nothing is recorded when the same test simply goes on.
 */
export async function recordBundleTests(shopId: string, id?: string, next?: Bundle): Promise<void> {
  try {
    const rows = await prisma.$queryRaw<{ id: string; kind: string; startedAt: string | null }[]>`
      SELECT "id", "kind", "published"->'test'->>'startedAt' AS "startedAt" FROM "Bundle"
      WHERE "shopId" = ${shopId} AND "published"->'test'->>'status' = 'running' AND (${id ?? null}::text IS NULL OR "id" = ${id ?? null})`;
    if (!rows.length) return;
    if (next?.test?.status === "running" && next.test.startedAt === rows[0].startedAt) return;
    const tests = await bundleTests(shopId, id);
    for (const row of rows) {
      const test = tests.find((one) => one.id === row.id);
      if (test) await saveBundleResult(shopId, row.kind, test).catch((error) => console.error(`Test result not recorded for bundle ${row.id}`, error));
    }
  } catch (error) {
    console.error(`Bundle test results not recorded for shop ${shopId}`, error);
  }
}

/**
 * Ends the published bundle's A/B test and gives every shopper one version: "main", or a
 * variant whose changes become the main offer. Unpublished edits stay in the draft.
 */
export async function finishBundleTest(admin: AdminApiContext, shopDomain: string, id: string, keep: string): Promise<Result> {
  const shopId = await shopIdOf(shopDomain);
  if (!shopId) return { ok: false, error: "Shop not found." };
  const row = await readRow(shopId, id);
  if (!row?.published) return { ok: false, error: "This bundle no longer exists." };
  const published = cleanBundle(row.published);
  const test = published.test;
  if (!test || test.status === "off") return { ok: false, error: "This bundle has no test." };
  if (test.winner) return { ok: false, error: "This test already has its result. Reload the page." };
  if (keep !== "main" && !test.variants.some((variant) => variant.id === keep)) return { ok: false, error: "That version no longer exists." };
  const settle = (bundle: Bundle): Bundle => cleanBundle({ ...withVariant({ ...bundle, test }, keep), test: { ...test, status: "ended", winner: keep } });
  const next = settle(published);
  const problems = checkBundle(next);
  if (problems.length) return { ok: false, error: problems.join(" ") };
  const tooBig = await noSpace(admin, shopId, row.code, next);
  if (tooBig) return { ok: false, error: tooBig };
  await recordBundleTests(shopId, id, next);
  await prisma.$executeRaw`
    UPDATE "Bundle" SET "published" = ${JSON.stringify(next)}::jsonb, "draft" = ${JSON.stringify(settle(cleanBundle(row.draft)))}::jsonb,
      "publishedAt" = NOW(), "updatedAt" = NOW()
    WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  const sync = await syncBundles(admin, shopDomain);
  return sync.ok ? { ok: true } : { ok: false, error: `Saved, but your store couldn't be updated: ${sync.error}` };
}

export async function setBundleStatus(
  admin: AdminApiContext,
  shopDomain: string,
  id: string,
  status: "active" | "paused",
): Promise<Result> {
  const shopId = await shopIdOf(shopDomain);
  if (!shopId) return { ok: false, error: "Shop not found." };
  const row = await readRow(shopId, id);
  if (!row) return { ok: false, error: "This bundle no longer exists." };
  if (status === "active" && !row.published) return publishBundle(admin, shopDomain, id);
  const refused = status === "active" ? await noRoom(admin, shopId, id) : null;
  if (refused) return { ok: false, error: refused };
  let next: Status = status;
  if (status === "active") {
    const published = cleanBundle(row.published);
    const tooBig = await noSpace(admin, shopId, row.code, published);
    if (tooBig) return { ok: false, error: tooBig };
    const startsAt = published.rules.startsAt ? Date.parse(published.rules.startsAt) : 0;
    if (startsAt > Date.now()) next = "scheduled";
  }
  await prisma.$executeRaw`UPDATE "Bundle" SET "status" = ${next}, "updatedAt" = NOW() WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  const sync = await syncBundles(admin, shopDomain);
  return sync.ok ? { ok: true } : { ok: false, error: sync.error };
}

export async function deleteBundle(admin: AdminApiContext, shopDomain: string, id: string): Promise<Result> {
  const shopId = await shopIdOf(shopDomain);
  if (!shopId) return { ok: false, error: "Shop not found." };
  const row = await readRow(shopId, id);
  if (!row) return { ok: false, error: "This bundle no longer exists." };
  await recordBundleTests(shopId, id);
  await prisma.$executeRaw`DELETE FROM "Bundle" WHERE "shopId" = ${shopId} AND "id" = ${id}`;
  if (row.status === "active" || row.status === "scheduled") {
    const sync = await syncBundles(admin, shopDomain);
    if (!sync.ok) return { ok: false, error: `Deleted, but your store couldn't be updated: ${sync.error}` };
  }
  return { ok: true };
}

/** Makes this live bundle the one its product pages show (they show the last published one). */
export async function showBundleFirst(admin: AdminApiContext, shopDomain: string, id: string): Promise<Result> {
  const shopId = await shopIdOf(shopDomain);
  if (!shopId) return { ok: false, error: "Shop not found." };
  const changed = await prisma.$executeRaw`
    UPDATE "Bundle" SET "publishedAt" = NOW()
    WHERE "shopId" = ${shopId} AND "id" = ${id} AND "status" IN ('active', 'scheduled') AND "published" IS NOT NULL`;
  if (!changed) return { ok: false, error: "Publish this bundle first." };
  const sync = await syncBundles(admin, shopDomain);
  return sync.ok ? { ok: true } : { ok: false, error: sync.error };
}

export interface LiveReach extends BundleReach {
  id: string;
  code: string;
  name: string;
}

/** Every live bundle's reach (collections resolved), in the order product pages use: first = shown. */
export async function liveReach(admin: AdminApiContext, shopId: string): Promise<LiveReach[]> {
  const rows = await prisma.$queryRaw<{ id: string; code: string; name: string; published: unknown }[]>`
    SELECT "id", "code", "name", "published" FROM "Bundle"
    WHERE "shopId" = ${shopId} AND "status" IN ('active', 'scheduled') AND "published" IS NOT NULL
    ORDER BY "publishedAt" DESC NULLS LAST`;
  const now = Date.now();
  const live = rows
    .map((row) => ({ ...row, bundle: cleanBundle(row.published) }))
    .filter(({ bundle }) => !bundle.rules.endsAt || Date.parse(bundle.rules.endsAt) > now);
  if (live.length < 1) return [];
  const collections = await resolveCollections(admin, live.flatMap(({ bundle }) => (bundle.target.mode === "collections" ? bundle.target.collectionIds : [])));
  return live.map(({ id, code, name, bundle }) => ({
    id,
    code,
    name,
    ...bundleReach(bundle, resolvedOf(bundle, collections)),
  }));
}

/** Products of these collections (for a draft that isn't live yet). */
export async function collectionProducts(admin: AdminApiContext, collectionIds: string[]): Promise<Record<string, string[]>> {
  return Object.fromEntries(await resolveCollections(admin, collectionIds));
}

/** bundle id -> the live bundles that share products with it. `shown`: the other one is on those pages instead. */
export function overlapsOf(live: LiveReach[]): Record<string, { id: string; name: string; shown: boolean }[]> {
  const out: Record<string, { id: string; name: string; shown: boolean }[]> = {};
  live.forEach((a, i) =>
    live.forEach((b, j) => {
      if (i !== j && sharedProducts(a, b).length) (out[a.id] ??= []).push({ id: b.id, name: b.name, shown: j < i });
    }),
  );
  return out;
}

// ---------------------------------------------------------------------------
// Sync: storefront metafield + the one automatic discount
// ---------------------------------------------------------------------------

const INSTALLATION = `#graphql
  query BundleInstallation {
    currentAppInstallation { id accessScopes { handle } }
  }
`;
const SET_METAFIELDS = `#graphql
  mutation BundleMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { field message } }
  }
`;
const DELETE_METAFIELDS = `#graphql
  mutation BundleMetafieldsDelete($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) { userErrors { field message } }
  }
`;
const COLLECTION_PRODUCTS = `#graphql
  query BundleCollections($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Collection { id products(first: 250) { nodes { id } } }
    }
  }
`;
const FIND_DISCOUNT = `#graphql
  query ElxBundleDiscount($after: String) {
    discountNodes(first: 50, after: $after, query: "method:automatic") {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        discount {
          __typename
          ... on DiscountAutomaticApp {
            title
            status
            appDiscountType { appKey functionId }
          }
        }
      }
    }
  }
`;
const CREATE_DISCOUNT = `#graphql
  mutation ElxBundleDiscountCreate($discount: DiscountAutomaticAppInput!) {
    discountAutomaticAppCreate(automaticAppDiscount: $discount) {
      automaticAppDiscount { discountId }
      userErrors { field message }
    }
  }
`;
const UPDATE_DISCOUNT = `#graphql
  mutation ElxBundleDiscountUpdate($id: ID!, $discount: DiscountAutomaticAppInput!) {
    discountAutomaticAppUpdate(id: $id, automaticAppDiscount: $discount) {
      automaticAppDiscount { discountId }
      userErrors { field message }
    }
  }
`;
const ACTIVATE = `#graphql
  mutation ElxBundleDiscountActivate($id: ID!) {
    discountAutomaticActivate(id: $id) { userErrors { field message } }
  }
`;
const DEACTIVATE = `#graphql
  mutation ElxBundleDiscountDeactivate($id: ID!) {
    discountAutomaticDeactivate(id: $id) { userErrors { field message } }
  }
`;

type GqlErrors = { field?: string[] | null; message: string }[];

async function gql<T = Record<string, unknown>>(admin: AdminApiContext, query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await admin.graphql(query, variables ? { variables } : undefined);
  const body = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join("; "));
  return body.data as T;
}

function userErrors(errors: GqlErrors | undefined) {
  if (errors?.length) throw new Error(errors.map((e) => e.message).join("; "));
}

const gid = (type: string, id: string) => `gid://shopify/${type}/${id}`;
const tail = (value: string) => value.slice(value.lastIndexOf("/") + 1);

const PRODUCT_HANDLES = `#graphql
  query ElxBundleHandles($ids: [ID!]!) {
    nodes(ids: $ids) { ... on Product { id handle } }
  }`;

/** product id -> handle, 250 at a time. */
async function productHandles(admin: AdminApiContext, productIds: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const ids = [...new Set(productIds)].slice(0, 1000);
  for (let index = 0; index < ids.length; index += 250) {
    const data = await gql<{ nodes: ({ id?: string; handle?: string } | null)[] }>(admin, PRODUCT_HANDLES, {
      ids: ids.slice(index, index + 250).map((id) => gid("Product", id)),
    });
    for (const node of data.nodes ?? []) if (node?.id && node.handle) out[tail(node.id)] = node.handle;
  }
  return out;
}

/** collection id -> product ids (one query; first 250 products each). */
async function resolveCollections(admin: AdminApiContext, collectionIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const ids = [...new Set(collectionIds)].slice(0, 100);
  if (!ids.length) return out;
  const data = await gql<{ nodes: ({ id: string; products: { nodes: { id: string }[] } } | null)[] }>(admin, COLLECTION_PRODUCTS, {
    ids: ids.map((id) => gid("Collection", id)),
  });
  for (const node of data.nodes ?? []) {
    if (node?.id) out.set(tail(node.id), (node.products?.nodes ?? []).map((p) => tail(p.id)));
  }
  return out;
}

/** The products of a bundle that targets collections (undefined for other targets). */
const resolvedOf = (bundle: Bundle, collections: Map<string, string[]>) =>
  bundle.target.mode === "collections" ? targetProductIds(bundle, bundle.target.collectionIds.flatMap((id) => collections.get(id) ?? [])) : undefined;

interface DiscountNode {
  id: string;
  title: string;
  status: string;
}

interface DiscountPage {
  discountNodes: {
    nodes: { id: string; discount: { __typename: string; title?: string; status?: string; appDiscountType?: { appKey: string } } }[];
    pageInfo?: { hasNextPage: boolean; endCursor: string | null };
  };
}

async function findDiscount(admin: AdminApiContext): Promise<DiscountNode | null> {
  let after: string | null = null;
  // Stores with many automatic discounts: ours may not be on the first page (and must not be created twice).
  for (let page = 0; page < 10; page++) {
    const data: DiscountPage = await gql<DiscountPage>(admin, FIND_DISCOUNT, { after });
    const found = ourDiscount(data);
    if (found || !data.discountNodes?.pageInfo?.hasNextPage) return found;
    after = data.discountNodes.pageInfo.endCursor;
  }
  return null;
}

function ourDiscount(data: DiscountPage): DiscountNode | null {
  const apiKey = process.env.SHOPIFY_API_KEY ?? "";
  // Ours: an app discount with our title made by this app (a second dev app on the store has its own).
  // (automaticDiscountNodes leaves app discounts out, so search discountNodes.)
  const mine = (data.discountNodes?.nodes ?? [])
    .map((node) => ({ id: node.id.replace("DiscountNode", "DiscountAutomaticNode"), automaticDiscount: node.discount }))
    .filter(
      (node) =>
        node.automaticDiscount?.__typename === "DiscountAutomaticApp" &&
        /^ELX Bundles\b/.test(node.automaticDiscount.title ?? "") &&
        (!apiKey || node.automaticDiscount.appDiscountType?.appKey === apiKey),
    );
  // Prefer an active one if a merchant ever duplicated it.
  const pick = mine.find((n) => n.automaticDiscount.status === "ACTIVE") ?? mine[0];
  return pick ? { id: pick.id, title: pick.automaticDiscount.title ?? DISCOUNT_TITLE, status: pick.automaticDiscount.status ?? "" } : null;
}

async function setMetafields(admin: AdminApiContext, metafields: Record<string, unknown>[]) {
  const data = await gql<{ metafieldsSet: { userErrors: GqlErrors } }>(admin, SET_METAFIELDS, { metafields });
  userErrors(data.metafieldsSet?.userErrors);
}

export interface SyncResult {
  ok: boolean;
  error?: string;
  /** Size or limit notes (still synced). */
  warnings: string[];
  live: number;
}

/**
 * Compiles every active / scheduled bundle into the storefront metafield and
 * the discount config, and makes the "ELX Bundles" discount match.
 */
export async function syncBundles(admin: AdminApiContext, shopDomain: string): Promise<SyncResult & ({ ok: true } | { ok: false; error: string })> {
  const shopId = await shopIdOf(shopDomain);
  if (!shopId) return { ok: false, error: "Shop not found.", warnings: [], live: 0 };
  // One at a time per shop: two at once could create two discounts or leave the older copy on the store.
  return inTurn(shopId, "bundles", () => syncNow(admin, shopDomain, shopId));
}

async function syncNow(admin: AdminApiContext, shopDomain: string, shopId: string): Promise<SyncResult & ({ ok: true } | { ok: false; error: string })> {
  const warnings: string[] = [];
  try {
    // Bundles + section offers (free gift, second item) share one discount config.
    const [live, built] = await Promise.all([liveBundleEntries(admin, shopId, true), offerSourcesOf(shopId).then((sources) => buildSectionOffers(admin, sources))]);
    warnings.push(...built.warnings);
    const { entries, offers, config } = fitConfig(live, built.offers, warnings);
    await syncStorefront(admin, entries, warnings);
    await syncCheckoutDiscount(admin, shopId, entries, offers, config, built.offers);
    if (warnings.length) console.warn(`Bundles of ${shopDomain}: ${warnings.join(" ")}`);
    return { ok: true, warnings, live: entries.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`syncBundles failed for ${shopDomain}`, message);
    return { ok: false, error: friendly(message), warnings, live: 0 };
  }
}

/** Writes proven.bundles (or removes it when nothing is live). */
async function syncStorefront(admin: AdminApiContext, entries: CompileEntry[], warnings: string[]) {
  const install = await gql<{ currentAppInstallation: { id: string } }>(admin, INSTALLATION);
  const ownerId = install.currentAppInstallation.id;
  if (entries.length) {
    const store = JSON.stringify(compileAll(entries));
    const bytes = Buffer.byteLength(store);
    if (bytes > STORE_MAX_BYTES)
      throw new Error(`Your live bundles add up to ${Math.ceil(bytes / 1024)} KB, over Shopify's 128 KB limit. Pause some bundles or shorten custom CSS.`);
    if (bytes > STORE_WARN_BYTES) warnings.push(`Live bundles use ${Math.ceil(bytes / 1024)} KB of Shopify's 128 KB.`);
    await setMetafields(admin, [{ ownerId, namespace: NAMESPACE, key: KEY, type: "json", value: store }]);
  } else {
    const data = await gql<{ metafieldsDelete: { userErrors: GqlErrors } }>(admin, DELETE_METAFIELDS, {
      metafields: [{ ownerId, namespace: NAMESPACE, key: KEY }],
    });
    userErrors(data.metafieldsDelete?.userErrors);
  }
}

/** Active / scheduled published bundles, newest first, with collections resolved (and product handles for the storefront). */
async function liveBundleEntries(admin: AdminApiContext, shopId: string, withHandles: boolean): Promise<CompileEntry[]> {
  const rows = await prisma.$queryRaw<{ code: string; published: unknown }[]>`
    SELECT "code", "published" FROM "Bundle"
    WHERE "shopId" = ${shopId} AND "status" IN ('active', 'scheduled') AND "published" IS NOT NULL
    ORDER BY "publishedAt" DESC NULLS LAST`;
  const now = Date.now();
  const bundles = rows
    // Per-part styles become CSS in front of the custom CSS (the storefront only knows CSS).
    .map((row) => ({ code: row.code, bundle: bakeBundle(cleanBundle(row.published)) }))
    // Ended bundles stay "active" in the list but leave the store.
    .filter(({ bundle }) => !bundle.rules.endsAt || Date.parse(bundle.rules.endsAt) > now);
  if (!bundles.length) return [];
  const collections = await resolveCollections(
    admin,
    bundles.flatMap(({ bundle }) => (bundle.target.mode === "collections" ? bundle.target.collectionIds : [])),
  );
  const handles = withHandles ? await productHandles(admin, bundles.flatMap(({ bundle }) => referencedProductIds(bundle))) : {};
  return bundles.map(({ code, bundle }) => ({ code, bundle, resolved: resolvedOf(bundle, collections), handles }));
}

/** The offers last written to a shop's discount (skips re-syncing on every section save). */
const syncedOffers = new Map<string, string>();

const configJson = (entries: CompileEntry[], offers: FnOffer[]) =>
  JSON.stringify({ ...compileFunctionConfig(entries), ...(offers.length ? { o: offers } : {}) } satisfies FnConfig);
const configBytes = (entries: CompileEntry[], offers: FnOffer[] = []) => Buffer.byteLength(configJson(entries, offers));

/** The bundles (newest first) and section offers that fit into Shopify's 10 kB: the oldest bundles, then the last offers, are left out. */
function fitConfig(live: CompileEntry[], built: FnOffer[], warnings: string[]) {
  const entries = [...live];
  const offers = [...built];
  while (entries.length && configBytes(entries, offers) > FN_MAX_BYTES) {
    const dropped = entries.pop()!;
    warnings.push(`${dropped.bundle.name} (${dropped.code}) is off the store: the live bundles' settings are over Shopify's 10 kB limit for discounts.`);
  }
  while (offers.length && configBytes(entries, offers) > FN_MAX_BYTES) {
    const dropped = offers.pop()!;
    warnings.push(`Section ${dropped.c} is left out of the checkout discount: the settings are over Shopify's 10 kB limit for discounts.`);
  }
  return { entries, offers, config: configJson(entries, offers) };
}

/** Writes the discount config and makes the "ELX Bundles" discount match. `built`: the offers before any was left out. */
async function syncCheckoutDiscount(admin: AdminApiContext, shopId: string, entries: CompileEntry[], offers: FnOffer[], config: string, built: FnOffer[]) {
  syncedOffers.delete(shopId);
  await syncDiscount(admin, entries, offers, config);
  syncedOffers.set(shopId, JSON.stringify(built));
}

/**
 * After the shop's sections are published (publishWidgets): free gift and
 * second-item offers go into the same discount as the bundles. Only syncs
 * when the offers changed since the last sync (per server run). Never throws:
 * a missing write_discounts permission is logged and returned. Runs inside
 * the shop's publish turn (publishWidgets), so it doesn't take one itself.
 */
export async function syncSectionOffers(admin: AdminApiContext, shopId: string, sources: OfferSource[]): Promise<SyncResult> {
  const warnings: string[] = [];
  let offers: FnOffer[] | null = null;
  try {
    const built = await buildSectionOffers(admin, sources);
    offers = built.offers;
    warnings.push(...built.warnings);
    if (syncedOffers.get(shopId) === JSON.stringify(offers)) return { ok: true, warnings, live: offers.length };
    const live = await liveBundleEntries(admin, shopId, true);
    const fit = fitConfig(live, offers, warnings);
    // Bigger or smaller offers can push a bundle out of the discount or let it back in: its price on the page follows.
    if (live.length) await syncStorefront(admin, fit.entries, warnings);
    await syncCheckoutDiscount(admin, shopId, fit.entries, fit.offers, fit.config, offers);
    if (warnings.length) console.warn(`Section offers for ${shopId}: ${warnings.join(" ")}`);
    return { ok: true, warnings, live: offers.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // A shop without offers (and e.g. without the discounts permission) isn't retried on every save.
    if (offers && !offers.length) syncedOffers.set(shopId, "[]");
    else console.error(`Section offer discount sync failed for ${shopId}`, message);
    return { ok: false, error: friendly(message), warnings, live: 0 };
  }
}

/** "Title must be unique": another app on this store has a discount with our title. */
export const titleTaken = (errors: GqlErrors | undefined) => Boolean(errors?.some((error) => /title/i.test(error.message) && /unique|taken|already/i.test(error.message)));

function friendly(message: string) {
  if (/access denied|write_discounts|scope/i.test(message))
    return "The app needs permission to create discounts. Open the app again and approve the new permission.";
  if (/function/i.test(message) && /not found|exist/i.test(message))
    return "The bundle discount isn't installed on your store yet. Deploy the app (or restart the dev server) and try again.";
  return message;
}

async function syncDiscount(admin: AdminApiContext, entries: CompileEntry[], offers: FnOffer[], config: string) {
  const existing = await findDiscount(admin);
  if (!entries.length && !offers.length) {
    if (existing && existing.status === "ACTIVE") {
      const data = await gql<{ discountAutomaticDeactivate: { userErrors: GqlErrors } }>(admin, DEACTIVATE, { id: existing.id });
      userErrors(data.discountAutomaticDeactivate?.userErrors);
    }
    return;
  }
  const rules = entries.map((e) => e.bundle.rules.combinesWith);
  // Section offers combine like a new bundle does: with order and shipping discounts.
  if (offers.length) rules.push(SECTION_OFFER_COMBINES);
  const freeShipping = entries.some(({ bundle }) =>
    [bundle, ...(bundle.test?.variants ?? []).map((v) => v.patch)].flatMap((one) => [...(one.tiers ?? []), ...(one.box?.tiers ?? [])]).some((t) => t.freeShipping),
  );
  const input = {
    title: existing?.title ?? DISCOUNT_TITLE,
    discountClasses: freeShipping ? ["PRODUCT", "SHIPPING"] : ["PRODUCT"],
    combinesWith: {
      orderDiscounts: rules.some((r) => r.order),
      productDiscounts: rules.some((r) => r.product),
      shippingDiscounts: rules.some((r) => r.shipping),
    },
  };
  let id = existing?.id;
  if (!id) {
    const create = (title: string) =>
      gql<{ discountAutomaticAppCreate: { automaticAppDiscount: { discountId: string } | null; userErrors: GqlErrors } }>(admin, CREATE_DISCOUNT, {
        discount: { ...input, title, functionHandle: FUNCTION_HANDLE, startsAt: new Date().toISOString(), metafields: [{ namespace: FN_NAMESPACE, key: FN_KEY, type: "json", value: config }] },
      });
    // Titles are unique per store: other ELX apps (dev copies) may hold the first ones.
    // Shoppers see each offer's own message at checkout, not this title.
    const titles = [DISCOUNT_TITLE, DISCOUNT_TITLE_ALT, ...[2, 3, 4, 5, 6].map((n) => `${DISCOUNT_TITLE} ${n}`)];
    let data = await create(titles[0]);
    for (let i = 1; i < titles.length && titleTaken(data.discountAutomaticAppCreate?.userErrors); i++) data = await create(titles[i]);
    userErrors(data.discountAutomaticAppCreate?.userErrors);
    id = data.discountAutomaticAppCreate?.automaticAppDiscount?.discountId;
    if (!id) throw new Error("Shopify didn't return the new discount.");
    return;
  }
  const data = await gql<{ discountAutomaticAppUpdate: { userErrors: GqlErrors } }>(admin, UPDATE_DISCOUNT, { id, discount: input });
  userErrors(data.discountAutomaticAppUpdate?.userErrors);
  await setMetafields(admin, [{ ownerId: id, namespace: FN_NAMESPACE, key: FN_KEY, type: "json", value: config }]);
  if (existing && existing.status !== "ACTIVE") {
    const act = await gql<{ discountAutomaticActivate: { userErrors: GqlErrors } }>(admin, ACTIVATE, { id });
    userErrors(act.discountAutomaticActivate?.userErrors);
  }
}

/** Is the scope granted, and does the "ELX Bundles" discount exist and run? */
export async function bundleSetupStatus(
  admin: AdminApiContext,
  shopDomain: string,
): Promise<{ scope: boolean; discount: "active" | "inactive" | "missing" | "error"; message?: string }> {
  void shopDomain;
  let scope = false;
  try {
    const install = await gql<{ currentAppInstallation: { accessScopes: { handle: string }[] } }>(admin, INSTALLATION);
    scope = (install.currentAppInstallation?.accessScopes ?? []).some((s) => s.handle === "write_discounts");
  } catch (error) {
    return { scope: false, discount: "error", message: error instanceof Error ? error.message : String(error) };
  }
  if (!scope) return { scope, discount: "missing", message: "Approve the new “discounts” permission so bundle prices apply at checkout." };
  try {
    const existing = await findDiscount(admin);
    if (!existing) return { scope, discount: "missing" };
    return { scope, discount: existing.status === "ACTIVE" ? "active" : "inactive" };
  } catch (error) {
    return { scope, discount: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

/** After auth (a reinstall wipes app metafields and the app's discounts): put live bundles and section offers back. */
export async function resyncBundlesAfterAuth(admin: AdminApiContext, shopDomain: string, shopId: string) {
  const rows = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(*) AS "n" FROM "Bundle" WHERE "shopId" = ${shopId} AND "status" IN ('active', 'scheduled')`;
  const offerWidgets = await prisma.widget.count({ where: { shopId, type: { in: [...OFFER_TYPES] } } });
  if (!Number(rows[0]?.n ?? 0) && !offerWidgets) return;
  const result = await syncBundles(admin, shopDomain);
  if (!result.ok) console.error(`Re-syncing bundles failed for ${shopDomain}: ${result.error}`);
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

type DailyRow = { day: string; variant: string } & Counters;

export async function bundleStats(
  shopId: string,
  opts: { bundleIds?: string[]; days: number; device?: DeviceFilter },
): Promise<Record<string, { daily: DailyRow[]; totals: Counters }>> {
  const days = Math.max(1, Math.min(365, Math.round(opts.days || 30)));
  const rows = await prisma.$queryRaw<
    { bundleId: string; day: Date; variant: string; views: number; selects: number; adds: number; orders: number; revenue: number; units: number }[]
  >`
    SELECT s."bundleId", s."day", s."variant", s."views", s."selects", s."adds", s."orders", s."revenue", s."units"
    FROM ${bundleStatTable(opts.device ?? "all")} s JOIN "Bundle" b ON b."id" = s."bundleId"
    WHERE b."shopId" = ${shopId} AND s."day" >= (CURRENT_DATE - ${days - 1}::int)
      ${opts.bundleIds?.length ? Prisma.sql`AND s."bundleId" = ANY(${opts.bundleIds})` : Prisma.empty}
    ORDER BY s."day" ASC, s."variant" ASC`;
  const out: Record<string, { daily: DailyRow[]; totals: Counters }> = {};
  for (const id of opts.bundleIds ?? []) out[id] = { daily: [], totals: emptyCounters() };
  for (const row of rows) {
    const entry = (out[row.bundleId] ??= { daily: [], totals: emptyCounters() });
    const counters: Counters = {
      views: Number(row.views),
      selects: Number(row.selects),
      adds: Number(row.adds),
      orders: Number(row.orders),
      revenue: Number(row.revenue),
      units: Number(row.units),
    };
    entry.daily.push({ day: new Date(row.day).toISOString().slice(0, 10), variant: row.variant, ...counters });
    for (const key of Object.keys(counters) as (keyof Counters)[]) entry.totals[key] += counters[key];
  }
  return out;
}

/** Every bundle whose published version has (had) an A/B test, running ones first, counted from the test's start. */
export async function bundleTests(shopId: string, onlyId?: string): Promise<BundleTestInfo[]> {
  const rows = await prisma.$queryRaw<Pick<RawRow, "id" | "code" | "name" | "status" | "published" | "startsAt">[]>`
    SELECT "id", "code", "name", "status", "published", "published"->'rules'->>'startsAt' AS "startsAt" FROM "Bundle"
    WHERE "shopId" = ${shopId} AND "published"->'test'->>'status' IN ('running', 'ended')
      ${onlyId ? Prisma.sql`AND "id" = ${onlyId}` : Prisma.empty}`;
  const tests = rows.flatMap((row) => {
    const test = cleanBundle(row.published).test;
    return test?.startedAt && (test.variants.length || test.holdout) ? [{ row, test, startedAt: test.startedAt }] : [];
  });
  if (!tests.length) return [];
  const oldest = Math.min(...tests.map(({ startedAt }) => Date.parse(startedAt)));
  const stats = await bundleStats(shopId, {
    bundleIds: tests.map(({ row }) => row.id),
    days: Math.ceil((Date.now() - oldest) / 864e5) + 2,
  });
  return tests
    .map(({ row, test, startedAt }): BundleTestInfo => {
      const all = stats[row.id]?.daily ?? [];
      const ended = test.status === "ended";
      const days = testDays(startedAt, all, ended);
      const covered = new Set(days);
      const live = effectiveStatus(row) === "active";
      const used = test.holdout + test.variants.reduce((sum, variant) => sum + variant.share, 0);
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        status: ended ? "ended" : live ? "running" : "paused",
        winner: test.winner,
        startedAt,
        days,
        arms: [
          { id: "main", name: "Main offer", letter: "A", share: Math.max(0, 100 - used), changes: [] },
          ...test.variants.map((variant, index) => ({
            id: variant.id,
            name: variant.name,
            letter: "BCDEFG"[index] ?? "?",
            share: variant.share,
            changes: Object.keys(variant.patch).map((key) => PATCH_LABEL[key as keyof typeof PATCH_LABEL] ?? key),
          })),
          ...(test.holdout ? [{ id: "holdout", name: "No bundle", letter: "–", share: test.holdout, changes: [] }] : []),
        ],
        daily: all.filter((day) => covered.has(day.day)),
      };
    })
    .sort((a, b) => Number(a.status === "ended") - Number(b.status === "ended") || b.startedAt.localeCompare(a.startedAt));
}

// ---------------------------------------------------------------------------
// Admin cart simulator
// ---------------------------------------------------------------------------

/**
 * What a cart gets from this one bundle (dates ignored, so drafts and
 * scheduled bundles can be tried). Amounts in the shop currency.
 * `resolved`: the products of its collections, when it targets collections.
 */
export function simulateCart(bundle: Bundle, code: string, lines: EvalLine[], resolved?: string[]): EvalDiscount[] {
  const fn = compileFunction(code, cleanBundle(bundle), resolved);
  delete fn.from;
  delete fn.to;
  // The checkout Function sees numeric ids (the tail of the gid), like the compiled config.
  const plain = lines.map((line) => ({ ...line, productId: tail(String(line.productId)), variantId: tail(String(line.variantId)) }));
  return evaluate({ v: 1, b: [fn] }, plain, new Date(), 1);
}
