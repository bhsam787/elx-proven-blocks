import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { isMainApp, runsPixel } from "./app-instance.server";

/**
 * The app's web pixel (extensions/proven-pixel). Shopify only runs it once the
 * app creates a pixel record for the shop with its settings; we create or
 * update it on install and whenever the app URL changed (the dev tunnel gets a
 * new URL on every `shopify app dev`). Needs write_pixels + read_customer_events.
 *
 * Shop pixel columns are read and written with SQL so this also works on a
 * dev server still running an older generated Prisma client.
 */
export type PixelStatus = "active" | "missing" | "error";

export interface PixelState {
  status: PixelStatus;
  endpoint: string | null;
  error: string | null;
  checkedAt: Date | null;
}

const PIXEL_QUERY = `#graphql
  query ElxWebPixel {
    webPixel {
      id
      settings
    }
  }
`;

const PIXEL_CREATE = `#graphql
  mutation ElxWebPixelCreate($webPixel: WebPixelInput!) {
    webPixelCreate(webPixel: $webPixel) {
      userErrors { code field message }
      webPixel { id settings }
    }
  }
`;

const PIXEL_UPDATE = `#graphql
  mutation ElxWebPixelUpdate($id: ID!, $webPixel: WebPixelInput!) {
    webPixelUpdate(id: $id, webPixel: $webPixel) {
      userErrors { code field message }
      webPixel { id settings }
    }
  }
`;

const PIXEL_DELETE = `#graphql
  mutation ElxWebPixelDelete($id: ID!) {
    webPixelDelete(id: $id) {
      deletedWebPixelId
      userErrors { code field message }
    }
  }
`;

/** Re-check an active pixel at most this often (cheap path in the app loader). */
const RECHECK_MS = 6 * 60 * 60 * 1000;
const inFlight = new Map<string, Promise<PixelStatus>>();
/** shopId -> when this process last saw the pixel active (skips the DB read). */
const okAt = new Map<string, number>();

function appEndpoint() {
  return (process.env.SHOPIFY_APP_URL || "").replace(/\/+$/, "");
}

export async function getPixelState(shopId: string): Promise<PixelState> {
  try {
    const rows = await prisma.$queryRaw<
      { pixelStatus: string; pixelEndpoint: string | null; pixelError: string | null; pixelCheckedAt: Date | null }[]
    >`SELECT "pixelStatus", "pixelEndpoint", "pixelError", "pixelCheckedAt" FROM "Shop" WHERE "id" = ${shopId}`;
    const row = rows[0];
    if (!row) return { status: "missing", endpoint: null, error: null, checkedAt: null };
    const status = (["active", "missing", "error"].includes(row.pixelStatus)
      ? row.pixelStatus
      : "missing") as PixelStatus;
    // Active for an older app URL means events go nowhere: report it as missing.
    const stale = status === "active" && row.pixelEndpoint !== appEndpoint();
    // Another server of this app took the pixel over after we set it: the next app open sets it again.
    if (stale) okAt.delete(shopId);
    return {
      status: stale ? "missing" : status,
      endpoint: row.pixelEndpoint,
      error: row.pixelError,
      checkedAt: row.pixelCheckedAt,
    };
  } catch {
    return { status: "error", endpoint: null, error: "Database not migrated", checkedAt: null };
  }
}

async function saveState(shopId: string, status: PixelStatus, endpoint: string | null, error: string | null) {
  await prisma.$executeRaw`
    UPDATE "Shop" SET "pixelStatus" = ${status}, "pixelEndpoint" = ${endpoint},
      "pixelError" = ${error ? error.slice(0, 500) : null}, "pixelCheckedAt" = NOW()
    WHERE "id" = ${shopId}`;
}

function parseSettings(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") return raw as Record<string, unknown>;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return {};
}

function errorText(error: unknown): string {
  if (error && typeof error === "object") {
    const gql = (error as { body?: { errors?: { graphQLErrors?: { message?: string }[] } } }).body
      ?.errors?.graphQLErrors;
    if (Array.isArray(gql) && gql.length) return gql.map((e) => e.message).join("; ").slice(0, 500);
    const body = (error as { body?: { errors?: unknown } }).body;
    if (body?.errors) return JSON.stringify(body.errors).slice(0, 500);
    const message = (error as { message?: string }).message;
    if (message) return message;
  }
  return String(error);
}

/**
 * Creates or updates the shop's web pixel so it posts to this app's URL.
 * Never throws: the result is stored on the shop and returned.
 */
export async function ensurePixel(
  admin: AdminApiContext,
  shopDomain: string,
  shopId: string,
): Promise<PixelStatus> {
  // Only one app runs the pixel (a second dev app's pixel would count every event twice); see runsPixel.
  if (!runsPixel()) return "missing";
  const endpoint = appEndpoint();
  if (!endpoint) return "missing";
  const settings = JSON.stringify({ endpoint, shop: shopDomain });

  try {
    let existing: { id: string; settings: unknown } | null = null;
    try {
      const response = await admin.graphql(PIXEL_QUERY);
      const json = await response.json();
      existing = json?.data?.webPixel ?? null;
    } catch (error) {
      // "No web pixel was found for this app" comes back as a GraphQL error.
      const text = errorText(error);
      if (/access denied|scope|permission/i.test(text)) throw error;
      existing = null;
    }

    if (existing) {
      const current = parseSettings(existing.settings);
      if (current.endpoint === endpoint && current.shop === shopDomain) {
        await saveState(shopId, "active", endpoint, null);
        return "active";
      }
      const response = await admin.graphql(PIXEL_UPDATE, {
        variables: { id: existing.id, webPixel: { settings } },
      });
      const json = await response.json();
      const errors = json?.data?.webPixelUpdate?.userErrors ?? [];
      if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
    } else {
      const response = await admin.graphql(PIXEL_CREATE, {
        variables: { webPixel: { settings } },
      });
      const json = await response.json();
      const errors = json?.data?.webPixelCreate?.userErrors ?? [];
      if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
    }
    await saveState(shopId, "active", endpoint, null);
    return "active";
  } catch (error) {
    const text = errorText(error);
    console.error(`Web pixel setup failed for ${shopDomain}: ${text}`);
    await saveState(shopId, "error", null, text).catch(() => {});
    return "error";
  }
}

/**
 * The cheap path for the app layout loader: only talks to Shopify when the
 * pixel isn't active for the current app URL, or was last checked hours ago.
 * Runs at most once at a time per shop and never blocks the page.
 */
export function ensurePixelSoon(admin: AdminApiContext, shopDomain: string, shopId: string) {
  if (!runsPixel()) {
    removePixelSoon(admin, shopDomain, shopId);
    return;
  }
  if (inFlight.has(shopId)) return;
  const seen = okAt.get(shopId);
  if (seen && Date.now() - seen < RECHECK_MS) return;
  const job = (async () => {
    const state = await getPixelState(shopId);
    const fresh =
      state.status === "active" &&
      state.checkedAt &&
      Date.now() - state.checkedAt.getTime() < RECHECK_MS;
    // A failed attempt (e.g. scopes not approved yet) is retried every 10 min.
    const recentError =
      state.status === "error" &&
      state.checkedAt &&
      Date.now() - state.checkedAt.getTime() < 10 * 60 * 1000;
    const status = fresh || recentError ? state.status : await ensurePixel(admin, shopDomain, shopId);
    if (status === "active") okAt.set(shopId, Date.now());
    return status;
  })()
    .catch(() => "error" as PixelStatus)
    .finally(() => inFlight.delete(shopId));
  inFlight.set(shopId, job);
}

/** shopIds this process already cleaned up (a dev app with the pixel switched off). */
const removed = new Set<string>();

/**
 * A dev app whose pixel was switched off (ELX_PIXEL removed) deletes the pixel it created
 * earlier, once per server start; otherwise it keeps counting next to the main app's pixel
 * (every visit twice). Never runs for the main app.
 */
function removePixelSoon(admin: AdminApiContext, shopDomain: string, shopId: string) {
  if (isMainApp || removed.has(shopId)) return;
  removed.add(shopId);
  void (async () => {
    let existing: { id: string } | null = null;
    try {
      const response = await admin.graphql(PIXEL_QUERY);
      const json = await response.json();
      existing = json?.data?.webPixel ?? null;
    } catch {
      existing = null; // "No web pixel was found for this app"
    }
    if (!existing) return;
    const response = await admin.graphql(PIXEL_DELETE, { variables: { id: existing.id } });
    const json = await response.json();
    const errors = json?.data?.webPixelDelete?.userErrors ?? [];
    if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
    console.log(`Web pixel removed for ${shopDomain} (this dev app has ELX_PIXEL off)`);
    // The Shop row is shared with the main app: only clear it if it still points at this app.
    await prisma.$executeRaw`UPDATE "Shop" SET "pixelStatus" = 'missing', "pixelError" = NULL WHERE "id" = ${shopId} AND "pixelEndpoint" = ${appEndpoint()}`;
  })().catch((error) => {
    removed.delete(shopId);
    console.error(`Removing the web pixel failed for ${shopDomain}: ${errorText(error)}`);
  });
}
