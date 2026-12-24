/**
 * The storefront copy of a shop's sections: one app-data JSON metafield per
 * section, `app.metafields.proven.w_<CODE>` (blocks/proven-section.liquid reads
 * it by the section ID), plus `proven.index` = { CODE: hash } so a publish only
 * writes what changed. The index lives next to the sections on purpose: every
 * app installation has its own (a reinstall wipes both together).
 */
import { createHash } from "node:crypto";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

const NAMESPACE = "proven";
const INDEX = "index";
const keyOf = (code: string) => `w_${code}`;
/** Shopify takes 25 metafields per write and 128 KB per JSON value. */
const PER_WRITE = 25;
const MAX_BYTES = 120_000;

export const hashOf = (value: string) => createHash("sha1").update(value).digest("hex");
export const chunks = <T,>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

type Prepared = { h?: string; hl?: Record<string, string> };
/**
 * `value` as JSON that fits in a metafield. Too big: without the prepared HTML of
 * the translations, then without any (the browser draws those sections itself).
 * Null when even that is too big. `copies` are the objects in `value` that hold HTML.
 */
export function fitJson(label: string, value: unknown, copies: object[]): string | null {
  for (const drop of [null, "hl", "h"] as const) {
    if (drop) copies.forEach((copy: Prepared) => delete copy[drop]);
    const json = JSON.stringify(value);
    if (Buffer.byteLength(json) <= MAX_BYTES) {
      if (drop) console.warn(`${label} is big: published without prepared HTML${drop === "hl" ? " for its translations" : ""}`);
      return json;
    }
  }
  console.error(`${label} is too big to publish`);
  return null;
}

const INSTALLATION = `#graphql
  query Installation {
    currentAppInstallation {
      id
      index: metafield(namespace: "proven", key: "index") { value }
      old: metafield(namespace: "proven", key: "widgets") { id }
    }
    shop { ianaTimezone }
  }`;
const SET = `#graphql
  mutation SetSections($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { field message } }
  }`;
const DELETE = `#graphql
  mutation DeleteSections($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) { userErrors { field message } }
  }`;

export interface Installation {
  id: string;
  /** The store's time zone (e.g. "Europe/Berlin"): sections use store time, not the shopper's clock. */
  tz?: string;
  /** What is on the store now: { CODE: hash }. */
  index: Record<string, string>;
  /** proven.widgets, the one metafield all sections shared before 2026-12-25. */
  old: boolean;
}
export async function readInstallation(admin: AdminApiContext): Promise<Installation> {
  const response = await admin.graphql(INSTALLATION);
  const { data } = await response.json();
  const app = data?.currentAppInstallation;
  if (!app?.id) throw new Error("No app installation id");
  return { id: app.id, tz: data?.shop?.ianaTimezone ?? undefined, index: app.index?.value ? JSON.parse(app.index.value) : {}, old: Boolean(app.old) };
}

async function send(admin: AdminApiContext, query: string, name: "metafieldsSet" | "metafieldsDelete", metafields: Record<string, string>[]) {
  const response = await admin.graphql(query, { variables: { metafields } });
  const { data } = await response.json();
  const errors: { message: string }[] = data?.[name]?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((error) => error.message).join("; "));
}
/** Writes app-data JSON metafields (namespace "proven"); throws on user errors. */
export async function setAppMetafields(admin: AdminApiContext, ownerId: string, values: [key: string, json: string][]) {
  await send(admin, SET, "metafieldsSet", values.map(([key, value]) => ({ ownerId, namespace: NAMESPACE, key, type: "json", value })));
}

/**
 * Makes the store's sections equal to `sections`: writes the changed ones and
 * deletes the ones that are gone. One section that can't be published doesn't
 * hold back the others; it is reported at the end.
 */
export async function writeSections(admin: AdminApiContext, installation: Installation, sections: Record<string, Prepared & Record<string, unknown>>) {
  const { id: ownerId, index: before, old } = installation;
  const index = { ...before };
  const errors: string[] = [];
  const attempt = async (codes: string[], run: () => Promise<void>, done: (code: string) => void) => {
    try {
      await run();
      codes.forEach(done);
    } catch (error) {
      errors.push(`${codes.join(", ")}: ${(error as Error).message}`);
    }
  };
  const changed: [code: string, json: string, hash: string][] = [];
  for (const [code, section] of Object.entries(sections)) {
    const copy = { ...section };
    const json = fitJson(`Section ${code}`, copy, [copy]);
    if (json === null) errors.push(`${code}: too much content for one section`);
    else if (before[code] !== hashOf(json)) changed.push([code, json, hashOf(json)]);
  }
  for (const batch of chunks(changed, PER_WRITE)) {
    const hashes = Object.fromEntries(batch.map(([code, , hash]) => [code, hash]));
    await attempt(Object.keys(hashes), () => setAppMetafields(admin, ownerId, batch.map(([code, json]) => [keyOf(code), json])), (code) => (index[code] = hashes[code]));
  }
  const gone = Object.keys(before).filter((code) => !(code in sections));
  const remove = (keys: string[]) => send(admin, DELETE, "metafieldsDelete", keys.map((key) => ({ ownerId, namespace: NAMESPACE, key })));
  for (const batch of chunks(gone, 200)) await attempt(batch, () => remove(batch.map(keyOf)), (code) => delete index[code]);
  if (JSON.stringify(index) !== JSON.stringify(before)) await setAppMetafields(admin, ownerId, [[INDEX, JSON.stringify(index)]]);
  if (old) await attempt(["the old copy"], () => remove(["widgets"]), () => {});
  if (errors.length) throw new Error(`Some sections weren't published. ${errors.join("; ")}`);
  return { written: changed.length, removed: gone.length };
}
