import { testDeviceCode } from "../utils/testDevice";
import { ALL_ON, cleanDevices } from "../utils/sectionDevices";
import { sectionDevicesOf, setSectionDevices } from "./section-devices.server";
import { recordSectionTests } from "./test-results.server";
import { activePlan, liveWidgetIds } from "./plan-state.server";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { Prisma, Widget } from "@prisma/client";
import prisma from "../db.server";
import {
  CODE_PREFIX,
  cleanSettings,
  defaultSettings,
  translatableIds,
  usableTranslations,
  WIDGET_DEFS,
  type Settings,
} from "../widgets/registry";
import { findSection } from "../sections/catalog";
import { scopeCss } from "../css/scope";
import { DESIGN_KEY, designCss } from "../widgets/design";
import { CUSTOM_CSS_MAX } from "../css/cssTools";
import { cleanPlacement, effectivePlacement, PLACE_KEY, REQUIRED_PAGES, storefrontRule, suggestedPages } from "../widgets/placement";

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

async function setCustomCss(id: string, css: string) {
  await prisma.$executeRaw`UPDATE "Widget" SET "customCss" = ${css.slice(0, CUSTOM_CSS_MAX)} WHERE "id" = ${id}`;
}

export async function getWidget(shopId: string, id: string) {
  const widget = await prisma.widget.findFirst({ where: { shopId, id } });
  return widget ? (await migrateEuroCopy([widget]))[0] : widget;
}

/** Example discount-code settings (type, setting id) that a new widget starts blank. */
const EXAMPLE_CODES: [string, string][] = [
  ["promo-code-box", "code"],
  ["discount-applied", "offers"],
];

/**
 * Default settings for a new widget. A fixed date default would expire (a
 * countdown made next year would hide itself), so date settings start 7 days out.
 */
export function freshDefaults(type: string) {
  const settings = defaultSettings(type);
  if (typeof settings.end_at === "string" && /^\d{4}-\d{2}-\d{2}/.test(settings.end_at)) {
    const end = new Date(Date.now() + 7 * 864e5);
    settings.end_at = `${end.toISOString().slice(0, 10)} 23:59`;
  }
  // Example discount codes show in the library preview only: a new widget starts
  // blank so a merchant never publishes a code their store doesn't have.
  for (const [forType, key] of EXAMPLE_CODES) if (type === forType) settings[key] = "";
  // Shows on the page it was made for (and won on); merchants can add others.
  const pages = REQUIRED_PAGES[type] ? [] : suggestedPages(findSection(type)?.page);
  if (pages.length) settings[PLACE_KEY] = { pages };
  return settings;
}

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
          settings: (from?.settings ?? freshDefaults(type)) as Prisma.InputJsonValue,
          translations: (from?.translations ?? {}) as Prisma.InputJsonValue,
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
  // A running test ends with its section: keep the result.
  await recordSectionTests(shopId, widget.id);
  await prisma.widget.delete({ where: { id: widget.id } });
}

export async function duplicateWidget(shopId: string, id: string) {
  const widget = await getWidget(shopId, id);
  if (!widget) return null;
  const copy = await createWidget(shopId, widget.type, {
    name: `${widget.name} (copy)`,
    settings: widget.settings as Settings,
    translations: widget.translations,
    customCss: (await customCssOf([widget.id]))[widget.id] ?? "",
  });
  const devices = (await sectionDevicesOf(shopId))[widget.id]?.on ?? ALL_ON;
  if (devices !== ALL_ON) await setSectionDevices(shopId, copy.id, devices);
  return copy;
}

/**
 * The storefront copy of every widget: settings per widget, plus a full copy
 * per translated language (Liquid can't merge objects).
 */
export function compileWidgets(
  widgets: Widget[],
  cssById: Record<string, string> = {},
  /** Widgets in an on-store A/B test: id -> % of visitors who see it (`t`). */
  testSplitById: Record<string, number> = {},
  /** Tests on some devices only: id -> their letters, e.g. "m" or "td" (`d`). */
  testDeviceById: Record<string, string> = {},
  /** Devices each section is on: id -> letters (`o`, only when it is off somewhere; "-" = off everywhere). */
  devicesById: Record<string, string> = {},
) {
  const compiled: Record<
    string,
    { type: string; s: Settings; l?: Record<string, Settings>; css?: string; t?: number; d?: string; o?: string; r?: ReturnType<typeof storefrontRule> }
  > = {};
  for (const widget of widgets) {
    const { [DESIGN_KEY]: design, [PLACE_KEY]: place, ...settings } = cleanSettings(widget.type, widget.settings as Settings);
    // "Show on" rules (tags stay in the admin).
    const rule = storefrontRule(effectivePlacement(cleanPlacement(place) ?? {}, widget.type));
    const locales = Object.fromEntries(
      Object.entries(usableTranslations(widget.type, settings, widget.translations)).map(([locale, values]) => [locale, { ...settings, ...values }]),
    );
    // Design tab styles first, custom CSS after them (it wins).
    const css = scopeCss([designCss(design), cssById[widget.id] ?? ""].filter(Boolean).join("\n"), widget.code);
    compiled[widget.code] = {
      type: widget.type,
      s: settings,
      ...(css ? { css } : {}),
      ...(Object.keys(locales).length ? { l: locales } : {}),
      ...(testSplitById[widget.id] ? { t: testSplitById[widget.id] } : {}),
      ...(testSplitById[widget.id] && testDeviceById[widget.id] ? { d: testDeviceById[widget.id] } : {}),
      ...((devicesById[widget.id] ?? ALL_ON) !== ALL_ON ? { o: devicesById[widget.id] || "-" } : {}),
      ...(rule ? { r: rule } : {}),
    };
  }
  return { v: 1, widgets: compiled };
}

const INSTALLATION = `#graphql
  query Installation { currentAppInstallation { id } shop { ianaTimezone } }
`;
const SET = `#graphql
  mutation SetWidgets($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { field message } }
  }
`;

/** The app installation's id never changes for a shop: ask Shopify once. */
const installationIds = new Map<string, string>();
/** The store's time zone (e.g. "Europe/Berlin"), published as `tz` so sections use store time, not the shopper's clock. */
const shopTimezones = new Map<string, string>();
const readAt = new Map<string, number>();
async function installationId(admin: AdminApiContext, shopId: string) {
  // Re-read every hour so a changed store time zone reaches the storefront without a restart.
  const cached = installationIds.get(shopId);
  if (cached && Date.now() - (readAt.get(shopId) ?? 0) < 60 * 60 * 1000) return cached;
  const response = await admin.graphql(INSTALLATION);
  const { data } = await response.json();
  const id = data?.currentAppInstallation?.id;
  if (!id) throw new Error("No app installation id");
  if (data?.shop?.ianaTimezone) shopTimezones.set(shopId, data.shop.ianaTimezone as string);
  installationIds.set(shopId, id);
  readAt.set(shopId, Date.now());
  return id as string;
}

/** Writes one app-data JSON metafield (namespace "proven"); throws on user errors. */
async function setAppMetafield(admin: AdminApiContext, ownerId: string, key: string, value: string) {
  const response = await admin.graphql(SET, {
    variables: { metafields: [{ ownerId, namespace: NAMESPACE, key, type: "json", value }] },
  });
  const result = await response.json();
  const errors = result.data?.metafieldsSet?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
}

/**
 * One-time fix for sections made before the {amount} token existed: their old
 * default copy said "€50" even on USD stores. Swaps it for {amount} (shown in
 * the store's currency; the amount setting defaults to 50) in settings and
 * translations, and saves the result. Approved by the user on 2026-12-22.
 */
const EURO_TYPES = new Set(["announcement-bar", "benefit-checklist"]);
const EURO_50 = /€\s?50(?![\d.,])/g;
function swapEuro<T>(value: T): T {
  if (typeof value === "string") return value.replace(EURO_50, "{amount}") as T;
  if (Array.isArray(value)) return value.map(swapEuro) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swapEuro(item)])) as T;
  }
  return value;
}
/**
 * Made-up proof that used to be a default (2026-12-20/22 they became blank or
 * neutral). A saved section whose value STILL EQUALS the old default gets the
 * current default instead; anything the merchant typed is left alone. In
 * translations the copied old text is removed, so the main text shows.
 */
const OLD_PROOF_DEFAULTS: Record<string, Record<string, string>> = {
  "store-rating": { score: "4.8", source: "Trustpilot" },
  "review-highlights": { rating: "4.8", source_label: "Trustpilot" },
  "promo-banner": { new_text: "+121 new styles just added" },
  "press-logos": { badge_text: "As seen on TV" },
};

/**
 * Only sections last saved before this fix: running the fix saves the section (newer
 * updatedAt), so it happens once, and a "4.8" the merchant types later is kept.
 */
const OLD_PROOF_CUTOFF = new Date("2026-12-24T00:00:00Z");

function hasOldProof(type: string, settings: unknown, translations: unknown, updatedAt?: Date) {
  const old = OLD_PROOF_DEFAULTS[type];
  if (!old) return false;
  if (updatedAt && new Date(updatedAt) >= OLD_PROOF_CUTOFF) return false;
  const bags = [settings, ...Object.values((translations ?? {}) as Record<string, unknown>)];
  return bags.some((bag) => {
    if (!bag || typeof bag !== "object") return false;
    return Object.entries(old).some(([key, value]) => (bag as Settings)[key] === value);
  });
}

function swapOldProof(type: string, settings: unknown, translations: unknown) {
  const old = OLD_PROOF_DEFAULTS[type] ?? {};
  const defaults = defaultSettings(type);
  const nextSettings = settings && typeof settings === "object" ? { ...(settings as Settings) } : settings;
  if (nextSettings && typeof nextSettings === "object") {
    for (const [key, value] of Object.entries(old)) {
      const bag = nextSettings as Settings;
      if (bag[key] === value) bag[key] = typeof defaults[key] === "string" ? defaults[key] : "";
    }
  }
  let nextTranslations = translations;
  if (translations && typeof translations === "object" && !Array.isArray(translations)) {
    nextTranslations = Object.fromEntries(
      Object.entries(translations as Record<string, unknown>).map(([locale, bag]) => {
        if (!bag || typeof bag !== "object") return [locale, bag];
        const copy = { ...(bag as Settings) };
        for (const [key, value] of Object.entries(old)) if (copy[key] === value) delete copy[key];
        return [locale, copy];
      }),
    );
  }
  return { settings: nextSettings, translations: nextTranslations };
}

/** Runs the one-time copy fixes (€50 → {amount}, old made-up proof) and saves changed widgets. */
async function migrateEuroCopy<
  W extends { id: string; type: string; settings: unknown; translations: unknown; updatedAt?: Date },
>(widgets: W[]) {
  return Promise.all(
    widgets.map(async (widget) => {
      const euro =
        EURO_TYPES.has(widget.type) &&
        /€\s?50(?![\d.,])/.test(JSON.stringify([widget.settings, widget.translations]));
      const proof = hasOldProof(widget.type, widget.settings, widget.translations, widget.updatedAt);
      if (!euro && !proof) return widget;
      let settings = widget.settings;
      let translations = widget.translations;
      if (euro) {
        settings = swapEuro(settings);
        translations = swapEuro(translations);
      }
      if (proof) ({ settings, translations } = swapOldProof(widget.type, settings, translations));
      await prisma.widget.update({
        where: { id: widget.id },
        data: {
          settings: settings as Prisma.InputJsonValue,
          ...(translations ? { translations: translations as Prisma.InputJsonValue } : {}),
        },
      });
      return { ...widget, settings, translations };
    }),
  );
}

/**
 * Writes the sections to the storefront (app-data metafield). On the Free plan only the
 * picked ones; the others are listed as drafts (`x`), so the theme editor can say why the
 * block is empty.
 */
export async function publishWidgets(admin: AdminApiContext, shopId: string) {
  const [allWidgets, cssRows, ownerId, picked, { limits }] = await Promise.all([
    prisma.widget.findMany({ where: { shopId } }),
    prisma.$queryRaw<{ id: string; customCss: string; testMode: boolean; testSplit: number; testDevice: string; devices: string }[]>`
      SELECT "id", "customCss", "testMode", "testSplit", "testDevice", "devices" FROM "Widget" WHERE "shopId" = ${shopId}`,
    installationId(admin, shopId),
    liveWidgetIds(shopId),
    activePlan(shopId),
  ]);
  const rawWidgets = picked ? allWidgets.filter((widget) => picked.has(widget.id)) : allWidgets;
  const drafts = Object.fromEntries(allWidgets.filter((widget) => !rawWidgets.includes(widget)).map((widget) => [widget.code, { type: widget.type, x: 1 }]));
  const widgets = await migrateEuroCopy(rawWidgets);
  const cssById = Object.fromEntries(cssRows.map((row) => [row.id, row.customCss ?? ""]));
  const testSplitById = Object.fromEntries(
    cssRows.filter((row) => row.testMode).map((row) => [row.id, row.testSplit || 50]),
  );
  const testDeviceById = Object.fromEntries(
    cssRows.map((row) => [row.id, testDeviceCode(row.testDevice)]),
  );
  const tz = shopTimezones.get(shopId);
  const compiled = compileWidgets(
    widgets,
    cssById,
    testSplitById,
    testDeviceById,
    Object.fromEntries(cssRows.map((row) => [row.id, cleanDevices(row.devices)])),
  );
  await setAppMetafield(admin, ownerId, KEY, JSON.stringify({ ...compiled, widgets: { ...drafts, ...compiled.widgets }, ...(tz ? { tz } : {}) }));
  // Product content is the section's settings + each product's changes: it follows
  // every save of the section. Hash checks keep unchanged products untouched.
  const { publishProductContent } = await import("./product-content.server");
  await publishProductContent(admin, shopId, { compiled: compiled.widgets, widgets }).catch((error) =>
    console.error(`Product content publish failed for ${shopId}`, error),
  );
  // Free gift / second-item offers: their saving is the app's own discount
  // (the "ELX Bundles" automatic discount). Never fails the publish.
  const { syncSectionOffers } = await import("./bundles.server");
  const { isOfferType } = await import("./section-offers.server");
  const sources = [...widgets]
    .filter((w) => limits.offerDiscounts && isOfferType(w.type) && compiled.widgets[w.code])
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
    .map((w) => ({ code: w.code, type: w.type, s: compiled.widgets[w.code].s }));
  await syncSectionOffers(admin, shopId, sources);
}

/**
 * "Add to theme" helper: remembers the section the merchant is adding, so an
 * empty ELX block in the theme editor can preview it and show its ID to
 * paste (Shopify deep links can't fill block settings). App-data metafield
 * proven.pending = { c: code, at: unix seconds }. Storefront never uses it.
 */
export async function setPendingWidget(admin: AdminApiContext, shopId: string, code: string) {
  const ownerId = await installationId(admin, shopId);
  await setAppMetafield(admin, ownerId, "pending", JSON.stringify({ c: code, at: Math.floor(Date.now() / 1000) }));
}

/**
 * New settings reach the storefront only when a shop's sections are published
 * again (publishing fills every setting's default). After an app update the
 * first admin load per shop republishes once, in the background, so sections
 * saved before the update get the new settings' defaults.
 */
const refreshedShops = new Set<string>();
export function refreshPublishedOnce(admin: AdminApiContext, shopDomain: string) {
  if (refreshedShops.has(shopDomain)) return;
  refreshedShops.add(shopDomain);
  void (async () => {
    const shop = await prisma.shop.findUnique({
      where: { shop: shopDomain },
      select: { id: true, _count: { select: { widgets: true } } },
    });
    if (shop?._count.widgets) await publishWidgets(admin, shop.id);
  })().catch((error) => {
    refreshedShops.delete(shopDomain);
    console.error(`Refreshing published sections failed for ${shopDomain}`, error);
  });
}
