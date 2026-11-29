import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { Prisma, Widget } from "@prisma/client";
import prisma from "../db.server";
import {
  CODE_PREFIX,
  cleanSettings,
  defaultSettings,
  translatableIds,
  WIDGET_DEFS,
  type Settings,
} from "../widgets/registry";
import { findSection } from "../sections/catalog";
import { scopeCss } from "../css/scope.server";
import { CUSTOM_CSS_MAX } from "../css/cssTools";

/** Where the storefront reads widgets: app.metafields.proven.widgets.value */
const NAMESPACE = "proven";
const KEY = "widgets";
// Codes without look-alike characters (no 0/O, 1/I).
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function randomCode(type: string) {
  let tail = "";
  for (let i = 0; i < 4; i++)
    tail += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return `${CODE_PREFIX[type] ?? "PSX"}-${tail}`;
}

/**
 * Custom CSS lives in its own column, read and written with SQL: it then works
 * with any generated Prisma client (a running dev server keeps the one it
 * started with).
 */
export async function customCssOf(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const rows = await prisma.$queryRaw<{ id: string; customCss: string }[]>`
    SELECT "id", "customCss" FROM "Widget" WHERE "id" = ANY(${ids})`;
  return Object.fromEntries(rows.map((row) => [row.id, row.customCss ?? ""]));
}

export async function setCustomCss(id: string, css: string) {
  await prisma.$executeRaw`UPDATE "Widget" SET "customCss" = ${css.slice(0, CUSTOM_CSS_MAX)} WHERE "id" = ${id}`;
}

export async function listWidgets(shopId: string) {
  return prisma.widget.findMany({
    where: { shopId },
    orderBy: [{ updatedAt: "desc" }],
  });
}

export async function getWidget(shopId: string, id: string) {
  return prisma.widget.findFirst({ where: { shopId, id } });
}

/** A new widget of this type with its default settings (the first one is the default). */
export async function createWidget(
  shopId: string,
  type: string,
  from?: { name?: string; settings?: Settings; translations?: unknown; customCss?: string },
) {
  if (!WIDGET_DEFS[type]) throw new Error(`Unknown widget type ${type}`);
  const existing = await prisma.widget.count({ where: { shopId, type } });
  const section = findSection(type);
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const created = await prisma.widget.create({
        data: {
          shopId,
          type,
          code: randomCode(type),
          name:
            from?.name ??
            `${section?.name ?? WIDGET_DEFS[type].name}${existing ? ` ${existing + 1}` : ""}`,
          settings: (from?.settings ?? defaultSettings(type)) as Prisma.InputJsonValue,
          translations: (from?.translations ?? {}) as Prisma.InputJsonValue,
          isDefault: existing === 0,
        },
      });
      if (from?.customCss) await setCustomCss(created.id, from.customCss);
      return created;
    } catch (error) {
      // Code taken (unique per shop): try another one.
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  throw new Error("Couldn't find a free widget code");
}

export async function updateWidget(
  shopId: string,
  id: string,
  data: {
    name?: string;
    settings?: Settings;
    translations?: Record<string, Settings>;
    customCss?: string;
  },
) {
  const widget = await getWidget(shopId, id);
  if (!widget) return null;
  const allowed = new Set(translatableIds(widget.type));
  const translations = data.translations
    ? Object.fromEntries(
        Object.entries(data.translations).map(([locale, values]) => [
          locale,
          Object.fromEntries(
            Object.entries(values).filter(
              ([key, value]) => allowed.has(key) && typeof value === "string" && value.trim() !== "",
            ),
          ),
        ]),
      )
    : undefined;
  if (data.customCss !== undefined) await setCustomCss(widget.id, data.customCss);
  return prisma.widget.update({
    where: { id: widget.id },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim().slice(0, 80) || widget.name } : {}),
      ...(data.settings
        ? { settings: cleanSettings(widget.type, data.settings) as Prisma.InputJsonValue }
        : {}),
      ...(translations ? { translations: translations as Prisma.InputJsonValue } : {}),
    },
  });
}

export async function deleteWidget(shopId: string, id: string) {
  const widget = await getWidget(shopId, id);
  if (!widget) return;
  await prisma.widget.delete({ where: { id: widget.id } });
  // Another widget of the same type takes over as default.
  if (widget.isDefault) {
    const next = await prisma.widget.findFirst({
      where: { shopId, type: widget.type },
      orderBy: { createdAt: "asc" },
    });
    if (next) await prisma.widget.update({ where: { id: next.id }, data: { isDefault: true } });
  }
}

export async function makeDefault(shopId: string, id: string) {
  const widget = await getWidget(shopId, id);
  if (!widget) return;
  await prisma.$transaction([
    prisma.widget.updateMany({ where: { shopId, type: widget.type }, data: { isDefault: false } }),
    prisma.widget.update({ where: { id: widget.id }, data: { isDefault: true } }),
  ]);
}

export async function duplicateWidget(shopId: string, id: string) {
  const widget = await getWidget(shopId, id);
  if (!widget) return null;
  return createWidget(shopId, widget.type, {
    name: `${widget.name} (copy)`,
    settings: widget.settings as Settings,
    translations: widget.translations,
    customCss: (await customCssOf([widget.id]))[widget.id] ?? "",
  });
}

/**
 * The storefront copy of every widget: settings per widget, plus a full copy
 * per translated language (Liquid can't merge objects).
 */
export function compileWidgets(widgets: Widget[], cssById: Record<string, string> = {}) {
  const defaults: Record<string, string> = {};
  const compiled: Record<string, { type: string; s: Settings; l?: Record<string, Settings>; css?: string }> = {};
  for (const widget of widgets) {
    const settings = cleanSettings(widget.type, widget.settings as Settings);
    const translations = (widget.translations ?? {}) as Record<string, Settings>;
    const locales = Object.fromEntries(
      Object.entries(translations)
        .filter(([, values]) => values && Object.keys(values).length)
        .map(([locale, values]) => [locale, { ...settings, ...values }]),
    );
    const css = scopeCss(cssById[widget.id] ?? "", widget.code);
    compiled[widget.code] = {
      type: widget.type,
      s: settings,
      ...(css ? { css } : {}),
      ...(Object.keys(locales).length ? { l: locales } : {}),
    };
    if (widget.isDefault) defaults[widget.type] = widget.code;
  }
  return { v: 1, defaults, widgets: compiled };
}

const INSTALLATION = `#graphql
  query Installation { currentAppInstallation { id } }
`;
const SET = `#graphql
  mutation SetWidgets($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { field message } }
  }
`;

/** The app installation's id never changes for a shop: ask Shopify once. */
const installationIds = new Map<string, string>();
async function installationId(admin: AdminApiContext, shopId: string) {
  const cached = installationIds.get(shopId);
  if (cached) return cached;
  const response = await admin.graphql(INSTALLATION);
  const { data } = await response.json();
  const id = data?.currentAppInstallation?.id;
  if (!id) throw new Error("No app installation id");
  installationIds.set(shopId, id);
  return id as string;
}

/** Writes every widget to the storefront (app-data metafield). */
export async function publishWidgets(admin: AdminApiContext, shopId: string) {
  const [widgets, cssRows, ownerId] = await Promise.all([
    prisma.widget.findMany({ where: { shopId } }),
    prisma.$queryRaw<{ id: string; customCss: string }[]>`
      SELECT "id", "customCss" FROM "Widget" WHERE "shopId" = ${shopId}`,
    installationId(admin, shopId),
  ]);
  const cssById = Object.fromEntries(cssRows.map((row) => [row.id, row.customCss ?? ""]));
  const value = JSON.stringify(compileWidgets(widgets, cssById));
  const response = await admin.graphql(SET, {
    variables: {
      metafields: [{ ownerId, namespace: NAMESPACE, key: KEY, type: "json", value }],
    },
  });
  const result = await response.json();
  const errors = result.data?.metafieldsSet?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
}
