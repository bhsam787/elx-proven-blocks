import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  ingestEvents,
  LIMITS,
  MAX_BODY_BYTES,
  rateLimited,
} from "../services/analytics-ingest.server";
import { planSoon } from "../services/plan.server";

/**
 * Public endpoint for the ELX web pixel (extensions/proven-pixel): no admin
 * auth, CORS *, text/plain JSON (no preflight). Body:
 * { shop, events: [{ code, type, action, day, variant, value?, units? }], order?: { id, total,
 *   currency, shopCurrency?, codesSeen, codesHeld, bundles? } } (bundle_* actions: ELX Bundles)
 * See docs/ANALYTICS.md. Never echoes data back.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};

const reply = (status: number) => new Response(null, { status, headers: CORS });

export const loader = async ({ request }: LoaderFunctionArgs) =>
  reply(request.method === "OPTIONS" ? 204 : 405);

function clientIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** The body as text, or null when it is over the limit (stops reading there: the length header can be missing). */
async function readLimited(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts).toString("utf8");
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
}

export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method === "OPTIONS") return reply(204);
  if (request.method !== "POST") return reply(405);

  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) return reply(413);
  if (rateLimited(`ip:${clientIp(request)}`, LIMITS.IP_LIMIT)) return reply(429);

  let body: unknown;
  try {
    const text = await readLimited(request);
    if (text === null) return reply(413);
    body = JSON.parse(text);
  } catch {
    return reply(400);
  }

  try {
    const result = await ingestEvents(body);
    if (result.ok) planSoon(String((body as { shop?: unknown }).shop ?? "").toLowerCase());
    return reply(result.status);
  } catch (error) {
    console.error("Analytics events failed", error instanceof Error ? error.message : error);
    return reply(500);
  }
};
