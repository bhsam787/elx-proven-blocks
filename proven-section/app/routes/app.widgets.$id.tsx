import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ActionFunctionArgs, ClientActionFunctionArgs, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { Link, useFetcher, useLoaderData, useNavigate, useRevalidator, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { productOnSale, sectionPreview, stageFor, storeContext, withPickedResources, type Stage } from "../services/preview.server";
import { listContent } from "../services/product-content.server";
import { bundleSetupStatus } from "../services/bundles.server";
import { themeReadError } from "../services/theme-style.server";
import { customCssOf, getWidget, publishWidgets, updateWidget } from "../services/widgets.server";
import { addToThemeUrl, addToThemeUrlFor, findSection, isRetired } from "../sections/catalog";
import { pct } from "../sections/proof";
import { loadProof } from "../services/store-proof.server";
import { fitPageTypes } from "../sections/pages";
import { ownPage as ownPageOf } from "../sections/spots.js";
import { researchFor } from "../sections/research";
import { LevelChip } from "../sections/ui";
import { cleanSettings, translatableIds, WIDGET_DEFS } from "../widgets/registry";
import { defaultSettings, registerDefs, usableTranslations, type Settings } from "../widgets/settingDefs";
import { EditorTabs } from "../components/EditorTabs";
import { PolarisField, PolarisSelect, Segmented } from "../widgets/polaris";
import { FieldGrid, SettingsForm, styleDefs, TranslationField, type PlaceRequest } from "../widgets/SettingsForm";
import { clipToPhone, DevicePreview, sectionBox } from "../components/DevicePreview";
import { ElxGuide, GuideRestore, spotBeside, type GuideLine, type GuideSpot } from "../components/ElxGuide";
import { PreviewLanguageNote, PreviewLanguageSelect, usePreviewLanguage } from "../components/PreviewLanguage";
import { lineFor, lineForSetting } from "../components/guideLine";
import { PlanNote, isPicked, useMakeLive, usePlan } from "../components/Plan";
import { AddToThemeLink, CopyCode } from "../components/WidgetId";
import { scopeCss } from "../css/scope";
import { DESIGN_KEY, designCss, itemNoun, KEYFRAMES, partKind, partLabel, uniqueLabels, type Design, type StyleKey } from "../widgets/design";
import { exampleNote } from "../widgets/previewExamples";
import { cleanPlacement, describeItems, PAGE_TYPES, effectivePlacement, PLACE_KEY, placementOf, type Placement } from "../widgets/placement";
import { EVERYWHERE, sectionDevicesOf, setSectionDevices } from "../services/section-devices.server";
import { cleanDevices } from "../utils/sectionDevices";
import { PlacementPanel } from "../widgets/PlacementPanel";
import { ProductContentPanel } from "../widgets/ProductContentPanel";
import { contentDefs, contentScopes, fieldName, moveTranslations, restoreTranslations, type FieldMoves } from "../widgets/productContent";
import { stickyOwners, unusedVars, varOwners, type OwnedVar } from "../widgets/colorOwners";
/** Section settings behind the Whole-section variables (ps-core.js sets them). */
const VAR_SETTING: Record<string, string> = { "--ps-bg": "background_color", "--ps-radius": "corner_radius", "--ps-accent": "accent_color", "--ps-text": "text_color" };
/** A section's border on/off switch, shown in the part it borders (`DesignPart.moved` name). */
const BORDER_VAR = "$border";
const BORDER_SWITCHES = ["show_border", "bordered"];
/** Content settings the Design tab already does better: hidden while they keep their default (announcement bar's
 * "Text size" = Design → Message → Size). */
const DESIGN_COVERS: Record<string, string[]> = { "announcement-bar": ["text_size"] };
import { DesignPanel, type DesignPart, type DesignScope } from "../widgets/DesignPanel";
import { DesignPicker } from "../widgets/DesignPicker";
import { applyTemplate, designsFor } from "../widgets/templates";
import { ignoredSettings } from "../widgets/ignoredSettings";
import { defaultPreviewState, previewStatesFor } from "../widgets/previewStates";
import { EditorTour, WatchRow } from "../components/WatchVideo";
import type { VideoId } from "../data/videos";

/** Sections that promise money off: the app's own discount applies it (needs a permission and the plan). */
const NEEDS_DISCOUNT = new Set(["free-gift-progress", "second-item-offer"]);
/** A section part's class (BEM element), the only selectors the Design tab styles. */
const PART_CLASS = /^ps-[a-z0-9-]+__[a-z0-9-]+$/;
const partClassOf = (element: Element) => [...element.classList].find((name) => PART_CLASS.test(name));
/**
 * Icons drawn with the shared classes (no part class of their own) are parts too: "<part> .ps-icon-badge"
 * or "<part> .ps-icon" (design.ts ICON_PART). Returns the icon's own class, or null when the element
 * isn't such an icon (an icon inside a badge belongs to the badge).
 */
const iconClassOf = (element: Element) =>
  element.classList.contains("ps-icon-badge")
    ? "ps-icon-badge"
    : element.classList.contains("ps-icon") && !element.parentElement?.closest(".ps-icon-badge")
      ? "ps-icon"
      : null;
/** The part an element belongs to, an icon counted as its own part (see iconClassOf). */
const ownPartOf = (start: Element | null, stop?: (element: Element) => boolean) => {
  let icon: { node: Element; cls: string } | null = null;
  for (let node = start; node && !stop?.(node); node = node.parentElement) {
    const name = partClassOf(node);
    if (name) {
      // An icon right inside an icon part (e.g. ".ps-faq__icon > svg") is just that part.
      if (!icon || (icon.node.parentElement === node && partKind(`.${name}`) === "media")) return { node, selector: `.${name}`, key: name };
      return { node: icon.node, selector: `.${name} .${icon.cls}`, key: `${name} .${icon.cls}` };
    }
    const cls = iconClassOf(node);
    if (cls && !icon) icon = { node, cls };
  }
  return null;
};
const DZ_STYLE = `[data-pv-dz-hover]{outline:2px solid #005bd3!important;outline-offset:2px!important}
[data-pv-dz-sel]{outline-style:solid!important;outline-width:2px!important;outline-offset:2px!important;outline-color:transparent;animation:pv-dz-glow 1.4s ease-out}
@keyframes pv-dz-glow{0%,30%{outline-color:#005bd3}100%{outline-color:transparent}}
html.pv-dz-picking [data-ps-widget],html.pv-dz-picking [data-ps-widget] *{cursor:crosshair!important;user-select:none!important}`;
/** Settings without the Design tab's styles (painted live, not rendered) and the Placement tab (admin/storefront rules only). */
const withoutDesign = (settings: Settings) => {
  const rest = { ...settings };
  delete rest[DESIGN_KEY];
  delete rest[PLACE_KEY];
  return rest;
};

/** Theme templates a section can be added to, by "Show on" page type. */
const THEME_TEMPLATES = [
  { page: "product", label: "Product pages", template: "product" },
  { page: "collection", label: "Collection pages", template: "collection" },
  { page: "cart", label: "Cart page", template: "cart" },
  { page: "index", label: "Home page", template: "index" },
  { page: "search", label: "Search results", template: "search" },
  { page: "blog", label: "Blog pages", template: "blog" },
  { page: "blog", label: "Articles", template: "article" },
  { page: "page", label: "Content pages", template: "page" },
];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const id = params.id ?? "";
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  // Everything that needs only the ID, side by side: the editor opens faster.
  const [widget, cssById, storeCtx, devices, proven] = await Promise.all([
    getWidget(shop.id, id),
    customCssOf([id]),
    // Previews use the merchant's own store: their products, photos, collections and name
    // (the demo store only when the store has no products with photos yet).
    storeContext(admin, session.shop, { freshTheme: true }),
    sectionDevicesOf(shop.id),
    loadProof(),
  ]);
  if (!widget) throw new Response("Not found", { status: 404 });
  const section = findSection(widget.type);
  const settings = cleanSettings(widget.type, widget.settings as Settings);
  const customCss = cssById[widget.id] ?? "";
  // Products and collections picked in the settings, read from the store for the preview.
  const context = await withPickedResources(admin, session.shop, storeCtx, widget.type, settings);
  const [contentRows, discountSetup, preview] = await Promise.all([
    listContent(shop.id, widget.id, widget.type).catch(() => []),
    // Free gift / second item: the app's own discount applies the saving (needs write_discounts).
    NEEDS_DISCOUNT.has(widget.type) ? bundleSetupStatus(admin, session.shop).catch(() => null) : null,
    sectionPreview(widget.type, context, { settings: withoutDesign(settings), css: scopeCss(customCss, "PREVIEW"), interactive: true, locale: "" }),
  ]);
  return {
    widget: {
      id: widget.id,
      code: widget.code,
      name: widget.name,
      type: widget.type,
      settings,
      translations: (widget.translations ?? {}) as Record<string, Settings>,
      customCss,
    },
    section: section
      ? { name: section.name, tagline: section.tagline, placement: section.placement, inBuyBox: section.target === "mainSection", page: section.page }
      : null,
    proof: (({ wins, medianLift }) => ({ wins, medianLift }))(proven.proofFor(widget.type)),
    level: researchFor(widget.type)?.level ?? null,
    defs: WIDGET_DEFS[widget.type]?.settings ?? [],
    designs: designsFor(widget.type, defaultSettings(widget.type)),
    translatable: translatableIds(widget.type),
    languages: context.languages,
    devices: devices[widget.id] ?? EVERYWHERE,
    /** Custom data rows: their texts are translated in the row. */
    contentRows: contentRows.length,
    /** Savings price: the preview product has a real compare-at price (else an example saving is shown). */
    productOnSale: productOnSale(context),
    hasTheme: Boolean((context as { theme?: unknown }).theme),
    /** null: not an offer section. */
    discountReady: discountSetup ? discountSetup.scope && discountSetup.discount !== "error" : null,
    /** Why the live theme couldn't be read (the preview then has a plain look). */
    themeError: themeReadError(session.shop),
    stage: stageFor(widget.type),
    preview,
    addUrl: section ? addToThemeUrl(session.shop, process.env.SHOPIFY_API_KEY || "", section) : null,
    // One-click "Add to …" per page template (Placement tab). Header sections sit in
    // the header group, on every page: their one link is the usual Add to theme.
    themeLinks: !section
      ? []
      : section.target.startsWith("sectionGroup")
        ? [{ page: "all", label: "Header (every page)", url: addToThemeUrl(session.shop, process.env.SHOPIFY_API_KEY || "", section) }]
        : THEME_TEMPLATES.map(({ page, label, template }) => ({
            page,
            label,
            url: addToThemeUrlFor(
              session.shop,
              process.env.SHOPIFY_API_KEY || "",
              template,
              // On its own template a section keeps its usual spot (e.g. the product buy box).
              template === section.template ? section.target : "newAppsSection",
            ),
          })),
    storeUrl: `https://${session.shop}${section?.template === "cart" ? "/cart" : section?.template === "product" ? "/collections/all" : "/"}`,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const body = (await request.json()) as {
    intent: "save";
    name?: string;
    settings?: Settings;
    translations?: Record<string, Settings>;
    customCss?: string;
    /** Phones / tablets / desktop letters: part of the unsaved changes, applied on Save (user, 2026-12-25). */
    devices?: string;
  };
  const updated = await updateWidget(shop.id, params.id ?? "", {
    name: body.name,
    settings: body.settings,
    translations: body.translations,
    customCss: typeof body.customCss === "string" ? body.customCss : undefined,
  });
  if (!updated) return { ok: false as const, error: "This section no longer exists." };
  if (typeof body.devices === "string") {
    // A device in a running A/B test stays on: the test decides who sees it there.
    const before = (await sectionDevicesOf(shop.id))[params.id ?? ""];
    if (before) await setSectionDevices(shop.id, params.id ?? "", cleanDevices(body.devices + before.testing));
  }
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    return { ok: false as const, error: "Saved, but your store couldn't be updated yet. Save again in a moment." };
  }
  return { ok: true as const, intent: body.intent };
};

/** A lost connection becomes a message: an error thrown here would replace the editor and lose the edits. */
export const clientAction = async ({ serverAction }: ClientActionFunctionArgs) => {
  try {
    return await serverAction<typeof action>();
  } catch (error) {
    if (error instanceof Response) throw error;
    return { ok: false as const, error: "Couldn't save. Check your connection and try again." };
  }
};

const SPLIT_KEY = "elx:editor-split";
const SPLIT_DEFAULT = 46;
const clampSplit = (value: number) => Math.max(30, Math.min(66, value));

/**
 * A fresh editor per section: React Router reuses the route component when only the id changes,
 * and every piece of state (name, settings, parts…) kept the previous section's values, so a save
 * could write one section's settings into another.
 */
/** The video that fits each tab. */
const TAB_VIDEO: Record<"content" | "products" | "design" | "translate" | "place", VideoId> = {
  content: "content",
  products: "custom-data",
  design: "design",
  translate: "translate",
  place: "placement",
};

/**
 * A text part's size and line height as the preview draws them without Design values
 * (the caller switches the live design style off while measuring), so Size / Line height start
 * from what the merchant sees instead of a fixed guess.
 */
/**
 * The icons and photos inside a part (or the part itself when it is one), with their size in the
 * preview now: the part then offers Icon size / Photo height, starting at that size.
 */
function mediaNow(root: Element, selector: string): { icon?: number; photo?: number; cover?: number; fit?: boolean; video?: boolean } | undefined {
  let icon: number | undefined;
  let photo: number | undefined;
  let cover: number | undefined;
  const view = root.ownerDocument.defaultView;
  let fit = false;
  let video = false;
  for (const element of root.querySelectorAll(selector)) {
    // Fill / Fit needs a photo or video in (or as) the part.
    const filled = [element, ...element.querySelectorAll("img, video")].filter((item) => /^(img|video)$/i.test(item.tagName) && !item.classList.contains("ps-icon--img"));
    if (filled.length) fit = true;
    if (filled.some((item) => item.tagName.toLowerCase() === "video")) video = true;
    const items = [element, ...element.querySelectorAll("svg, img")];
    for (const item of items) {
      const tag = item.tagName.toLowerCase();
      if (tag !== "svg" && tag !== "img") continue;
      if (tag === "svg" && item.parentElement?.closest("svg")) continue;
      const box = item.getBoundingClientRect();
      if (box.width < 6 || box.height < 6) continue;
      const isIcon = tag === "svg" || item.classList.contains("ps-icon--img");
      // An icon that is a part of its own ("Badge icon", "Benefit icon") is sized there, not twice:
      // only the part a click on the icon opens offers its Icon size.
      if (isIcon && ownPartOf(item)?.node !== element) continue;
      if (tag === "svg" || item.classList.contains("ps-icon--img")) icon ??= Math.round(Math.max(box.width, box.height));
      else if (photo === undefined && cover === undefined) {
        // A photo that fills its whole card (laid over it, or stretched to it): the card's height sizes
        // it, not the photo's (a shorter photo would leave an empty card).
        const part = element.getBoundingClientRect();
        const over = view?.getComputedStyle(item).position === "absolute";
        const fills = item !== element && box.height >= part.height * (over ? 0.9 : 0.85) && box.width >= part.width * 0.85;
        if (fills) cover = Math.round(part.height);
        else photo = Math.round(box.height);
      }
    }
    if (icon !== undefined && (photo !== undefined || cover !== undefined)) break;
  }
  const out = { ...(icon !== undefined ? { icon } : {}), ...(photo !== undefined ? { photo } : {}), ...(cover !== undefined ? { cover } : {}), ...(fit ? { fit } : {}), ...(video ? { video } : {}) };
  return Object.keys(out).length ? out : undefined;
}

/**
 * Can "Space between items" (gap) do anything here? Only on a row or grid (flex / grid) with at least two
 * visible items inside; a video, a photo or a plain block has nothing to space out.
 */
function gapMatters(root: Element, selector: string) {
  const view = root.ownerDocument.defaultView;
  if (!view) return true;
  return [...root.querySelectorAll(selector)].some((element) => {
    if (!/(flex|grid)/.test(view.getComputedStyle(element).display)) return false;
    const items = [...element.children].filter((child) => {
      const box = child.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && view.getComputedStyle(child).position !== "absolute";
    });
    return items.length >= 2;
  });
}

function textNow(root: Element, selector: string): { size?: number; lh?: number; ls?: number } | undefined {
  const view = root.ownerDocument.defaultView;
  if (!view) return undefined;
  let text: Element | null = null;
  for (const element of root.querySelectorAll(selector)) {
    const walker = root.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent?.trim() && (node.parentElement as HTMLElement | null)?.getClientRects().length) {
        text = node.parentElement;
        break;
      }
    }
    if (text) break;
  }
  if (!text) return undefined;
  const cs = view.getComputedStyle(text);
  const size = parseFloat(cs.fontSize);
  const lh = cs.lineHeight === "normal" ? 1.2 : parseFloat(cs.lineHeight) / size;
  const ls = cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing) / size;
  if (!size || !Number.isFinite(lh)) return undefined;
  return {
    size: Math.round(size),
    lh: Math.min(2.4, Math.max(0.8, Math.round(lh * 20) / 20)),
    ls: Number.isFinite(ls) ? Math.min(0.3, Math.max(-0.05, Math.round(ls * 100) / 100)) : 0,
  };
}

/** Where a part and its text sit, as one string: equal strings = nothing visibly moved. */
function footprint(root: Element, selector: string) {
  const out: number[] = [root.getBoundingClientRect().height];
  root.querySelectorAll(selector).forEach((element) => {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(element);
    for (const rect of range.getClientRects()) out.push(rect.top, rect.left, rect.width, rect.height);
    const box = element.getBoundingClientRect();
    out.push(box.width, box.height);
    const parent = element.parentElement?.getBoundingClientRect();
    if (parent) out.push(parent.width, parent.height);
  });
  return out.map(Math.round).join(",");
}

/**
 * Can Line height change anything on this part in the layout shown? Not on a one-line label in a
 * fixed-height button, tab or number badge: there the editor hides it. Tried for a moment with a
 * temporary rule (same frame, nothing paints in between).
 */
function lineHeightMatters(root: Element, selector: string) {
  const doc = root.ownerDocument;
  const before = footprint(root, selector);
  const probe = doc.createElement("style");
  probe.textContent = `[data-ps-widget] ${selector},[data-ps-widget] ${selector} *{line-height:2.6 !important}`;
  doc.head.appendChild(probe);
  const tall = footprint(root, selector);
  probe.textContent = `[data-ps-widget] ${selector},[data-ps-widget] ${selector} *{line-height:0.8 !important}`;
  const short = footprint(root, selector);
  probe.remove();
  return tall !== before || short !== before;
}

/**
 * Whole section colours hidden where they paint nothing (design.ts SECTION_VARS). Not accent / text: sections
 * often use them only on hover or for the picked item, which a still picture doesn't show.
 */
const ROOT_COLOR_VARS: [string, StyleKey][] = [["--ps-muted", "muted"], ["--ps-line", "line"]];
const ICON_PART_RE = / \.ps-icon(-badge)?$/;
const isSaved = (value: unknown) => value !== undefined && value !== "" && value !== null;

/** Left and right edges of everything the section draws (its root, what's inside it, and its pop-ups / bars elsewhere). */
function widthPrint(doc: Document, attr: string) {
  const out: number[] = [];
  doc.querySelectorAll(`[data-ps-widget="${attr}"]`).forEach((node) => {
    const box = node.getBoundingClientRect();
    let left = Infinity;
    let right = -Infinity;
    node.querySelectorAll("*").forEach((child) => {
      const rect = child.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
    });
    out.push(box.left, box.right, left, right);
  });
  return out.map((n) => (Number.isFinite(n) ? Math.round(n) : 0)).join(",");
}

/**
 * Does Design's Max width change anything in the layout shown? Not where the section is already narrow (badges,
 * chips, a buy-box line), a fixed bar or pop-up ignores it, or the section's own CSS sets its width. Tried with the
 * same rule designCss writes, placed where the live design sits, for one moment (nothing paints in between).
 */
function maxWidthMatters(root: Element) {
  const doc = root.ownerDocument;
  const attr = root.getAttribute("data-ps-widget") ?? "";
  const width = root.getBoundingClientRect().width;
  const probeWidth = Math.max(240, Math.round(width * 0.6));
  if (width <= probeWidth) return false;
  const before = widthPrint(doc, attr);
  const probe = doc.createElement("style");
  probe.textContent = `[data-ps-widget="${attr}"]{max-width:${probeWidth}px;margin-left:auto;margin-right:auto}`;
  const live = doc.getElementById("pv-live-design");
  if (live?.parentNode) live.parentNode.insertBefore(probe, live.nextSibling);
  else doc.head.appendChild(probe);
  const after = widthPrint(doc, attr);
  probe.remove();
  return after !== before;
}

export default function WidgetEditorRoute() {
  const { widget } = useLoaderData<typeof loader>();
  return <WidgetEditor key={widget.id} />;
}

function WidgetEditor() {
  const data = useLoaderData<typeof loader>();
  const { widget, section, defs, designs, preview, addUrl, languages, translatable, proof, level, storeUrl } = data;
  registerDefs(widget.type, defs);
  const revalidator = useRevalidator();
  const [params] = useSearchParams();
  const save = useFetcher<typeof clientAction>();
  const render = useFetcher<{ html: string | null }>();

  // Free plan: a section that isn't one of the 3 picks is a draft (saved, not on the store).
  const plan = usePlan();
  const draft = !isPicked(plan, widget.id);
  const makeLive = useMakeLive();

  const [name, setName] = useState(widget.name);
  const [settings, setSettingsState] = useState<Settings>(widget.settings);
  // ELX flies beside the preview's section and says what each change does.
  const [guideLine, setGuideLine] = useState<GuideLine | null>(null);
  const [spot, setSpot] = useState<GuideSpot | null>(null);
  // Undo / redo for settings (⌘Z, ⇧⌘Z); typing in one field is one step.
  const history = useRef<{ past: Settings[]; future: Settings[]; lastKey: string | null; at: number }>({
    past: [],
    future: [],
    lastKey: null,
    at: 0,
  });
  // The newest settings, also between two edits of the same render (history steps are taken from it).
  const latest = useRef(settings);
  const show = (next: Settings) => {
    latest.current = next;
    setSettingsState(next);
  };
  const setSettings = (update: (current: Settings) => Settings, key: string | null = null) => {
    const current = latest.current;
    const h = history.current;
    const sameField = key !== null && key === h.lastKey && Date.now() - h.at < 1200;
    if (!sameField) h.past = [...h.past.slice(-49), current];
    h.future = [];
    h.lastKey = key;
    h.at = Date.now();
    show(update(current));
  };
  // Moving or removing a list item takes its translations along; undo and redo bring them back.
  const listMoves = useRef(new WeakMap<Settings, { ids: string[]; before: Record<string, Settings>; after: Record<string, Settings> }>());
  const moveItems = (patch: Settings, moves: FieldMoves) => {
    const next = { ...latest.current, ...patch };
    const after = moveTranslations(translations, moves);
    listMoves.current.set(next, { ids: Object.keys(moves), before: translations, after });
    setSettings(() => next);
    setTranslations(after);
  };
  const undo = () => {
    const h = history.current;
    const previous = h.past.pop();
    if (!previous) return;
    const moved = listMoves.current.get(latest.current);
    if (moved) setTranslations((current) => restoreTranslations(current, moved.before, moved.ids));
    h.future.push(latest.current);
    h.lastKey = null;
    show(previous);
    setGuideLine(lineFor("Undone", "History", "think"));
  };
  const redo = () => {
    const h = history.current;
    const next = h.future.pop();
    if (!next) return;
    const moved = listMoves.current.get(next);
    if (moved) setTranslations((current) => restoreTranslations(current, moved.after, moved.ids));
    h.past.push(latest.current);
    h.lastKey = null;
    show(next);
    setGuideLine(lineFor("Redone", "History", "point"));
  };
  const [translations, setTranslations] = useState<Record<string, Settings>>(widget.translations);
  const [customRows, setCustomRows] = useState(data.contentRows);
  const [tab, setTab] = useState<"content" | "design" | "translate" | "place" | "products">(() =>
    params.get("tab") === "place" ? "place" : params.get("tab") === "products" ? "products" : "content",
  );
  // Design tab's "which screens" choice: on Desktop or Mobile the preview switch shows only that device.
  const [designScope, setDesignScope] = useState<DesignScope>("all");
  // Edited in the CSS studio (its own page in a max modal), saved there.
  const customCss = widget.customCss;
  const locales = useMemo(() => languages.filter((language) => !language.primary), [languages]);
  const [locale, setLocale] = useState(locales[0]?.locale ?? "");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [stage, setStage] = useState<Stage>(data.stage);
  // Page picker: preview on another page type ("" = the section's own page).
  const [previewPage, setPreviewPage] = useState("");
  // "Show:" a moment the shopper only sees after acting (goal reached, code copied…).
  const [previewState, setPreviewState] = useState(() => defaultPreviewState(widget.type));
  const states = previewStatesFor(widget.type, settings);
  // A state that no longer fits the settings (e.g. product finder "Result" in Tiles mode) falls back to the first view.
  useEffect(() => {
    if (previewState && !states.some((item) => item.value === previewState)) setPreviewState("");
  }, [previewState, states]);
  const [html, setHtml] = useState(preview ?? "");
  // Device switches are edited like everything else: unsaved until Save, reset by Discard.
  const [devicesOn, setDevicesOn] = useState(data.devices.on);
  const [saved, setSaved] = useState(() =>
    JSON.stringify({ name: widget.name, settings: widget.settings, translations: widget.translations, devices: data.devices.on }),
  );

  const snapshot = JSON.stringify({ name, settings, translations, devices: devicesOn });

  // Page picker: the section's own page first, then the other pages it may show on.
  const ownPage = ownPageOf(widget.type, data.stage);
  const shownPages = effectivePlacement(placementOf(settings), widget.type).pages;
  // Custom data: only sections whose content depends on the product or collection, while they show on those pages.
  const scopes = contentScopes(widget.type, shownPages);
  const customData = scopes.product || scopes.collection;
  // The tab goes away when those pages are switched off: fall back to Content.
  useEffect(() => {
    if (tab === "products" && !customData) setTab("content");
  }, [tab, customData]);
  const fitPages = section ? fitPageTypes({ id: widget.type, page: section.page }) : PAGE_TYPES.map((item) => item.value as string);
  const pageName = (page: string) => PAGE_TYPES.find((item) => item.value === page)?.label ?? page;
  // Pages picked in Placement, else the pages the section fits (sections/pages.ts).
  const pickedPages = shownPages?.length ? (shownPages as string[]) : fitPages;
  // Its usual page only while it may show there ("Blogs and articles" covers the article page too).
  const ownAllowed = !shownPages?.length || !ownPage || pickedPages.includes(ownPage) || (ownPage === "article" && pickedPages.includes("blog"));
  const previewPages = [
    ...(ownAllowed ? [{ value: "own", label: ownPage ? pageName(ownPage) : "Its usual page" }] : []),
    ...PAGE_TYPES.filter((item) => item.value !== ownPage && pickedPages.includes(item.value)).flatMap(
      // "Blogs and articles" covers two different pages: preview each.
      (item) =>
        item.value === "blog"
          ? [
              { value: "blog", label: "Blog page" },
              { value: "article", label: "Article page" },
            ]
          : [{ value: item.value, label: item.label }],
    ),
  ];
  // The page the preview shows: the one picked in the preview bar while it is still allowed, else the first allowed page
  // (user, 2026-12-26: picking "Content pages" in Placement must show the section on a content page).
  const firstPage = previewPages[0]?.value ?? "own";
  const shownPage = previewPages.some((item) => item.value === (previewPage || "own")) ? previewPage : firstPage === "own" ? "" : firstPage;
  const dirty = snapshot !== saved;
  const saving = save.state !== "idle";

  // ---- Layout: settings | splitter | preview (the split is remembered) ----
  const [split, setSplit] = useState(SPLIT_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(96);
  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(SPLIT_KEY));
      if (stored) setSplit(clampSplit(stored));
    } catch {
      // Private mode: the default split.
    }
  }, []);
  const keepSplit = (value: number) => {
    const next = clampSplit(value);
    setSplit(next);
    try {
      localStorage.setItem(SPLIT_KEY, String(Math.round(next)));
    } catch {
      // Only the choice isn't remembered.
    }
  };
  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = body.current?.getBoundingClientRect();
    if (!box) return;
    event.preventDefault();
    setDragging(true);
    const move = (moveEvent: PointerEvent) => keepSplit(((moveEvent.clientX - box.left) / box.width) * 100);
    const stop = () => {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeaderHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The Design tab's styles are painted into the preview live (no re-render).
  const content = useMemo(() => withoutDesign(settings), [settings]);
  const contentKey = JSON.stringify(content);
  const design = (settings[DESIGN_KEY] ?? {}) as Design;

  // The language the preview shows: the one being edited, or the one picked in the preview.
  const editKey = `${contentKey}${JSON.stringify(translations)}`;
  const previewLang = usePreviewLanguage({
    languages,
    editing: tab === "translate" ? "translation" : tab === "content" ? "main" : null,
    locale,
    onLocale: setLocale,
    edited: editKey,
  });
  const translated = useMemo(
    () => (previewLang.shown ? (usableTranslations(widget.type, content, { [previewLang.shown]: translations[previewLang.shown] })[previewLang.shown] ?? {}) : null),
    [previewLang.shown, widget.type, content, translations],
  );
  // Like the store: the section's settings with this language's texts on top.
  const shownContent = translated ? { ...content, ...translated } : content;
  const shownKey = JSON.stringify(shownContent);

  // Re-render the preview shortly after the merchant stops typing.
  const renderPreview = (refresh = false) =>
    render.submit(
      JSON.stringify({ type: widget.type, settings: shownContent, stage, source: "store", css: customCss, page: stage === "bare" ? "" : shownPage, state: previewState, locale: previewLang.shown, refresh }),
      { method: "post", action: "/app/api/preview", encType: "application/json" },
    );
  const first = useRef(true);
  useEffect(() => {
    const opening = first.current && stage === data.stage && !shownPage && !previewState && !previewLang.shown;
    first.current = false;
    if (opening) return;
    const timer = setTimeout(() => renderPreview(), 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey, previewLang.shown, stage, customCss, shownPage, previewState]);
  useEffect(() => {
    if (render.data?.html) setHtml(render.data.html);
  }, [render.data]);

  // ---- ELX finds the section in the shown preview and flies beside it ----
  const view = useRef<HTMLDivElement>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const followed = useRef(0);
  const locate = (reveal: boolean) => {
    const wrap = stageBox.current;
    if (!wrap) return;
    const frame = wrap.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]");
    const doc = frame?.contentDocument;
    const box = sectionBox(doc);
    if (!frame || !box) {
      setSpot(null);
      return;
    }
    const outer = frame.getBoundingClientRect();
    const scale = outer.width / (frame.offsetWidth || outer.width);
    const base = wrap.getBoundingClientRect();
    const rect = clipToPhone({
      left: outer.left - base.left + box.left * scale,
      top: outer.top - base.top + box.top * scale,
      right: outer.left - base.left + box.right * scale,
      bottom: outer.top - base.top + box.bottom * scale,
    }, frame, base);
    const next = spotBeside(rect, base.width, base.height);
    setSpot((current) =>
      current && Math.abs(current.x - next.x) < 2 && Math.abs(current.y - next.y) < 2 && current.side === next.side ? current : next,
    );
    // Keep the section in sight in the preview pane.
    const pane = view.current;
    if (reveal && pane) {
      const paneBox = pane.getBoundingClientRect();
      const top = rect.top + base.top - paneBox.top;
      const bottom = rect.bottom + base.top - paneBox.top;
      if (top < 12 || bottom > pane.clientHeight - 12) {
        pane.scrollTo({ top: Math.max(0, pane.scrollTop + top - Math.max(40, (pane.clientHeight - (bottom - top)) / 2)), behavior: "smooth" });
      }
    }
  };
  // A change: follow the section once the new preview is in.
  useEffect(() => {
    if (!guideLine) return;
    const id = ++followed.current;
    const timers = [450, 900, 1600].map((ms) => window.setTimeout(() => followed.current === id && locate(true), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guideLine, html]);
  // Layout moves (device switch, split, loading images) move ELX along.
  useEffect(() => {
    const timers = [80, 500].map((ms) => window.setTimeout(() => locate(false), ms));
    const tick = window.setInterval(() => locate(false), 1200);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, split, stage, html]);

  // ---- Design tab: parts from the preview, live styles, Select mode ----
  const [parts, setParts] = useState<DesignPart[]>([]);
  /** Which part each Whole-section setting styles on its own; kept while editing one layout. */
  const owned = useRef<{ look: unknown; owners: Record<string, OwnedVar> }>({ look: undefined, owners: {} });
  const lookNow = useRef<unknown>(undefined);
  /** Line height tried per layout + part (see `lineHeightMatters`). */
  const lhTried = useRef(new Map<string, boolean>());
  /** Max width tried per layout + preview width (see `maxWidthMatters`); false = hidden on Whole section. */
  const mwTried = useRef(new Map<string, boolean>());
  const [maxwWorks, setMaxwWorks] = useState(true);
  /** Whole section colour variables found to paint nothing in this layout (comma list), see `unusedVars`. */
  const unusedTried = useRef(new Map<string, string>());
  const [unusedColors, setUnusedColors] = useState("");
  const [part, setPart] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [hoverPart, setHoverPart] = useState<string | null>(null);
  const liveDesign = useMemo(() => scopeCss(designCss(settings[DESIGN_KEY]), "PREVIEW"), [settings]);
  const dz = useRef({ css: liveDesign, picking, part, hover: hoverPart });
  dz.current = { css: liveDesign, picking, part, hover: hoverPart };
  const previewDocs = () =>
    [...(stageBox.current?.querySelectorAll<HTMLIFrameElement>(".pv-devices iframe") ?? [])]
      .map((frame) => frame.contentDocument)
      .filter((doc): doc is Document => !!doc?.body?.childElementCount);
  const pickedFrom = (target: EventTarget | null) => {
    // The preview's elements come from the iframe's window: no `instanceof Element` here.
    const node = (target as Node | null)?.nodeType === 1 ? (target as Element) : null;
    const own = ownPartOf(node, (element) => element.hasAttribute("data-ps-widget"));
    return own ? { node: own.node, selector: own.selector } : null;
  };
  /** Brings one preview page up to date: live design CSS, outlines, pick listeners. */
  const prepare = (doc: Document) => {
    const { css, picking: on, part: selected, hover } = dz.current;
    const marked = doc as Document & { __pvDz?: boolean };
    if (!marked.__pvDz) {
      marked.__pvDz = true;
      const tools = doc.createElement("style");
      tools.textContent = DZ_STYLE;
      doc.head.appendChild(tools);
      // In <head>: after the section's own CSS, before custom CSS (which wins).
      const live = doc.createElement("style");
      live.id = "pv-live-design";
      doc.head.appendChild(live);
      let hovered: Element | null = null;
      doc.addEventListener("mouseover", (event) => {
        if (!dz.current.picking) return;
        hovered?.removeAttribute("data-pv-dz-hover");
        hovered = pickedFrom(event.target)?.node ?? (event.target as Element | null)?.closest?.("[data-ps-widget]") ?? null;
        hovered?.setAttribute("data-pv-dz-hover", "");
      });
      doc.addEventListener("mouseleave", () => hovered?.removeAttribute("data-pv-dz-hover"));
      doc.addEventListener(
        "click",
        (event) => {
          if (!dz.current.picking) return;
          // Select mode: nothing in the page reacts (links, add to cart…).
          const inSection = (event.target as Element | null)?.closest?.("[data-ps-widget]");
          if (inSection || (event.target as Element | null)?.closest?.("a, button, form")) {
            event.preventDefault();
            event.stopPropagation();
          }
          const picked = pickedFrom(event.target) ?? (inSection ? { node: inSection, selector: ":root" } : null);
          if (!picked) return;
          event.preventDefault();
          event.stopPropagation();
          hovered?.removeAttribute("data-pv-dz-hover");
          setPart(picked.selector);
          setTab("design");
        },
        true,
      );
    }
    const live = doc.getElementById("pv-live-design");
    if (live && live.textContent !== css) live.textContent = css;
    doc.documentElement.classList.toggle("pv-dz-picking", on);
    const mark = (attr: string, selector: string | null) => {
      doc.querySelectorAll(`[${attr}]`).forEach((element) => {
        if (!selector || !element.matches(`[data-ps-widget] ${selector}`)) element.removeAttribute(attr);
      });
      if (selector) doc.querySelectorAll(`[data-ps-widget] ${selector}`).forEach((element) => element.setAttribute(attr, ""));
    };
    mark("data-pv-dz-sel", tab === "design" && selected && selected !== ":root" ? selected : null);
    if (!on) mark("data-pv-dz-hover", hover);
  };
  // "Place on photo": the next click on the preview photo sets a hotspot's x/y (in % of the photo box).
  const [placing, setPlacing] = useState<PlaceRequest | null>(null);
  useEffect(() => {
    if (!placing) return;
    const ready = new WeakSet<Document>();
    const cleanups: (() => void)[] = [];
    const attach = () => {
      stageBox.current?.querySelectorAll<HTMLIFrameElement>(".pv-devices iframe").forEach((frame) => {
        const doc = frame.contentDocument;
        if (!doc?.body || ready.has(doc)) return;
        ready.add(doc);
        const style = doc.createElement("style");
        style.textContent = "[data-ps-widget], [data-ps-widget] * { cursor: crosshair !important; }";
        doc.head.appendChild(style);
        const onClick = (event: MouseEvent) => {
          const root = doc.querySelector("[data-ps-widget]");
          if (!root) return;
          // The photo box = what the dots are positioned in (left/top or --x/--y in %).
          const spot = [...root.querySelectorAll<HTMLElement>("[style]")].find((el) => /(?:left|--x)\s*:\s*[\d.]+%/.test(el.getAttribute("style") ?? ""));
          const box = (spot?.offsetParent as HTMLElement | null) ?? root.querySelector("img")?.parentElement;
          if (!box) return;
          const rect = box.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
          event.preventDefault();
          event.stopPropagation();
          const at = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
          const x = at(((event.clientX - rect.left) / rect.width) * 100);
          const y = at(((event.clientY - rect.top) / rect.height) * 100);
          setSettings((current) => ({ ...current, [placing.x]: x, [placing.y]: y }));
          shopify.toast.show(`${placing.label} placed`);
          setPlacing(null);
        };
        // Esc also cancels while focus is inside the preview frame.
        const onFrameKey = (event: KeyboardEvent) => event.key === "Escape" && setPlacing(null);
        doc.addEventListener("click", onClick, true);
        doc.addEventListener("keydown", onFrameKey);
        cleanups.push(() => {
          doc.removeEventListener("click", onClick, true);
          doc.removeEventListener("keydown", onFrameKey);
          style.remove();
        });
      });
    };
    attach();
    const timer = window.setInterval(attach, 300);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setPlacing(null);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey);
      cleanups.forEach((cleanup) => cleanup());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placing]);

  /** The section's border switch, if it has one (moves into the bordered part). */
  const borderId = defs.find((def) => def.type === "checkbox" && def.id && BORDER_SWITCHES.includes(def.id))?.id;
  const hiddenIdsRef = useRef<string[]>([]);
  /** The section's parts, in page order, from the shown preview. */
  const readParts = () => {
    const frame = stageBox.current?.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]");
    const root = frame?.contentDocument?.querySelector("[data-ps-widget]");
    if (!root) return;
    const found = new Map<string, number>();
    root.querySelectorAll("*").forEach((element) => {
      const name = partClassOf(element);
      if (name) found.set(name, (found.get(name) ?? 0) + 1);
      else if (iconClassOf(element)) {
        // An icon: listed as "<part> .ps-icon(-badge)" unless it is just its icon part's content.
        const own = ownPartOf(element, (node) => node === root.parentElement);
        if (own && own.node === element) found.set(own.key, (found.get(own.key) ?? 0) + 1);
      }
    });
    const noun = itemNoun(defs as { type: string; content?: string }[]);
    // Colours Whole section edits: accent, text, secondary text, lines; the background only via the section's own setting.
    const vars = ["--ps-accent", "--ps-text", "--ps-muted", "--ps-line", ...(defs.some((def) => def.id === "background_color") ? ["--ps-bg"] : []), ...(defs.some((def) => def.id === "corner_radius") ? ["--ps-radius"] : [])];
    // Another layout: start over (its parts differ).
    if (owned.current.look !== lookNow.current) owned.current = { look: lookNow.current, owners: {} };
    owned.current.owners = stickyOwners(owned.current.owners, varOwners(root as HTMLElement, partClassOf, vars), new Set(found.keys()));
    // Whole section colours that paint nothing in this layout are hidden there (tried again when the section or its design changes).
    const unusedKey = `${String(lookNow.current)}|${root.innerHTML.length}|${dz.current.css.length}`;
    let unused = unusedTried.current.get(unusedKey);
    if (!unused) unusedTried.current.set(unusedKey, (unused = unusedVars(root as HTMLElement, ROOT_COLOR_VARS.map(([name]) => name)).join(",")));
    setUnusedColors((current) => (current === unused ? current : unused));
    const surface = root.querySelector(".ps-surface");
    const surfacePart = surface ? (partClassOf(surface) ?? null) : null;
    const movedOf = (name: string) => {
      let list = Object.values(owned.current.owners).filter((owner) => owner.part === name).map(({ name: variable, key }) => ({ name: variable, key }));
      // Two section settings painting the same thing here (discount bar: "Banner colour" and "Background", which
      // falls back to it): the part shows its own one (Background); the other (it also paints icons, rails…)
      // stays under Whole section.
      const dupes = list.filter((item) => list.some((other) => other !== item && other.key === item.key));
      if (dupes.length) {
        const keep = dupes.find((item) => item.name === "--ps-bg") ?? dupes[0];
        list = list.filter((item) => !dupes.includes(item) || item === keep);
      }
      // The section's border switch ("Show border", "Frame around the table") goes to the box it switches on: the
      // section's surface (ps-surface), else the part with the border colour. Not when the layout ignores it.
      if (borderId && !hiddenIdsRef.current.includes(borderId) && (surfacePart ? surfacePart === name : list.some((item) => item.name === "--ps-line"))) list.unshift({ name: BORDER_VAR, key: "bc" });
      return list;
    };
    // Design values off for the measuring (one style recalc), back on before anything paints.
    const live = frame?.contentDocument?.getElementById("pv-live-design") as HTMLStyleElement | null | undefined;
    const liveOn = !!live && !live.disabled;
    // The entrance animation lives in the design CSS: switched off for a moment, it would start over on every
    // measure (every 700 ms, so it looked endless). A copy of it stays on meanwhile, so it plays once.
    let keepAnim: HTMLStyleElement | null = null;
    // Hover effects (lift, colours) would snap off and animate back on each measure: the hovered part "danced".
    // Their transitions are off for the moment; the hover look is back before they return.
    let freeze: HTMLStyleElement | null = null;
    if (liveOn) {
      freeze = root.ownerDocument.createElement("style");
      freeze.textContent = "[data-ps-widget],[data-ps-widget] *,[data-ps-widget] *::before,[data-ps-widget] *::after{transition:none!important}";
      live.after(freeze);
      const cs = root.ownerDocument.defaultView?.getComputedStyle(root);
      if (cs && cs.animationName.startsWith("psd-")) {
        keepAnim = root.ownerDocument.createElement("style");
        keepAnim.textContent = `${KEYFRAMES}[data-ps-widget]{animation:${cs.animationName} ${cs.animationDuration} ${cs.animationTimingFunction} ${cs.animationDelay} both}`;
        live.after(keepAnim);
      }
      live.disabled = true;
    }
    const next = uniqueLabels([...found].map(([name, count]) => {
      const selector = `.${name}`;
      const moved = movedOf(name);
      const kind = partKind(selector);
      let now: (ReturnType<typeof textNow> & { lhOff?: boolean }) | undefined = kind === "text" || kind === "button" ? textNow(root, selector) : undefined;
      if (now) {
        // Tried once per layout and part (the result rarely changes; content edits re-try).
        const key = `${String(lookNow.current)}|${selector}|${root.querySelector(selector)?.textContent?.length ?? 0}`;
        let matters = lhTried.current.get(key);
        if (matters === undefined) lhTried.current.set(key, (matters = lineHeightMatters(root, selector)));
        if (!matters) now = { ...now, lhOff: true };
      }
      const media = mediaNow(root, selector);
      // One media frame in the whole section isn't an item's photo ("Bullet photo"): "Video" or "Photo".
      const label = kind === "media" && count === 1 && !ICON_PART_RE.test(selector) && media && (media.video || media.fit) ? (media.video ? "Video" : "Photo") : partLabel(selector, noun);
      const gapOff = !gapMatters(root, selector);
      return { selector, label, kind, count, ...(gapOff ? { gapOff } : {}), ...(moved.length ? { moved } : {}), ...(now ? { now } : {}), ...(media ? { media } : {}) };
    }), noun);
    // Max width, with the design values off too (a saved max width would make every section look "narrow").
    const mwKey = `${String(lookNow.current)}|${Math.round(frame?.clientWidth ?? 0)}|${root.textContent?.length ?? 0}`;
    let mw = mwTried.current.get(mwKey);
    if (mw === undefined) mwTried.current.set(mwKey, (mw = maxWidthMatters(root)));
    setMaxwWorks(mw);
    if (liveOn) live.disabled = false;
    if (freeze) {
      root.ownerDocument.body?.getBoundingClientRect(); // hover styles settled without a transition
      freeze.remove();
    }
    keepAnim?.remove();
    setParts((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  };
  // New preview pages load at their own pace: keep them all prepared.
  useEffect(() => {
    const run = () => {
      previewDocs().forEach(prepare);
      readParts();
    };
    run();
    const timers = [120, 450].map((ms) => window.setTimeout(run, ms));
    const tick = window.setInterval(run, 700);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveDesign, picking, part, hoverPart, html, device, tab]);
  // The section's own "Style" settings live in the Design tab (Whole section).
  const ownStyle = useMemo(() => styleDefs(defs), [defs]);
  // Options that change nothing in the picked layout are hidden (measured, app/widgets/ignoredSettings.ts).
  const hiddenIds = useMemo(() => ignoredSettings(widget.type, settings.look), [widget.type, settings.look]);
  hiddenIdsRef.current = hiddenIds;
  const oldHide = (settings[DESIGN_KEY] as Design | undefined)?.root;
  const hideRoot = useMemo(() => {
    const ids = new Set(ownStyle.map((def) => def.id));
    const map: [string, StyleKey][] = [
      ["accent_color", "accent"],
      ["text_color", "text"],
      ["background_color", "bg"],
      ["corner_radius", "radius"],
      ["margin_top", "mt"],
      ["margin_bottom", "mb"],
    ];
    const keys = map.filter(([id]) => ids.has(id)).map(([, key]) => key);
    // The section's own "Show border" (+ "Lines & borders" colour) already draws its border.
    // (Not when it borders each item: "Show border around each reason" is a different border.)
    const border = ownStyle.find((def) => def.id === "show_border");
    if (border && !/\beach\b/i.test(border.label ?? "")) keys.push("bw", "bc");
    // A whole-section "Alignment" setting (not just the heading's) does what Design's Align does.
    if (defs.some((def) => def.id === "align" && def.label === "Alignment")) keys.push("align");
    // Pop-ups and floating tabs sit outside the section, so Design's hide switches can't reach them:
    // the section's own device option does it.
    if (defs.some((def) => def.id === "devices")) keys.push("hideMobile", "hideDesktop");
    if (widget.type === "store-rating" && settings.mode === "floating") keys.push("hideMobile");
    // Whole section per device = the switches in Placement; an older choice made here can still be undone here.
    if (!oldHide?.hideMobile) keys.push("hideMobile");
    if (!oldHide?.hideDesktop) keys.push("hideDesktop");
    // Max width (and its Position) where it changes nothing in this layout; a saved value keeps it, so it can be reset.
    const maxwSaved = [oldHide, oldHide?.m, oldHide?.d].some((s) => s?.maxw !== undefined || s?.place !== undefined);
    if (!maxwWorks && !maxwSaved) keys.push("maxw", "place");
    // Colours that paint nothing in this layout ("Lines & borders" in a section without lines); a saved one stays.
    for (const [name, key] of ROOT_COLOR_VARS) if (unusedColors.split(",").includes(name) && !isSaved(oldHide?.[key])) keys.push(key);
    return keys;
  }, [ownStyle, defs, widget.type, settings.mode, oldHide, maxwWorks, unusedColors]);
  const changeDesign = (next: Design, label: string, key: string) => {
    setSettings((current) => ({ ...current, [DESIGN_KEY]: next }), `dz:${key}`);
    setGuideLine((last) =>
      last && last.text === label && last.caption === "Design" ? { ...last } : lineFor(label, "Design", "point"),
    );
  };

  useEffect(() => {
    if (save.state !== "idle" || !save.data) return;
    if (save.data.ok) {
      if (save.data.intent === "save") setSaved(sent.current);
      if (pendingAb.current) {
        pendingAb.current = false;
        shopify.toast.show("Saved");
        navigate(abTestsUrl);
      } else if (pendingCss.current) {
        pendingCss.current = false;
        showCss();
      } else if (pendingOpen.current) {
        const then = pendingOpen.current;
        pendingOpen.current = null;
        then();
      } else shopify.toast.show(draft ? "Saved as a draft. Click “Make it live” to show it on your store." : "Saved. Your store is up to date.");
    } else {
      pendingCss.current = false;
      pendingAb.current = false;
      pendingOpen.current = null;
      shopify.toast.show(save.data.error, { isError: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.state, save.data]);

  useEffect(() => {
    if (params.get("new")) shopify.toast.show(draft ? "Draft created. Make it yours, then click “Make it live”." : "Section created with the defaults that won");
    // Only when it was just created, not when the plan changes later.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // What the running save sent: edits made while it runs stay unsaved.
  const sent = useRef(snapshot);
  const doSave = () => {
    sent.current = snapshot;
    save.submit(JSON.stringify({ intent: "save", name, settings, translations, devices: devicesOn }), {
      method: "post",
      encType: "application/json",
    });
  };
  /** Back to the last saved version (⌘Z still brings the settings back). */
  const discard = () => {
    const last = JSON.parse(saved) as { name: string; settings: Settings; translations: Record<string, Settings>; devices: string };
    setName(last.name);
    setDevicesOn(last.devices);
    setTranslations(last.translations);
    if (JSON.stringify(settings) !== JSON.stringify(last.settings)) setSettings(() => last.settings);
    setPlacing(null);
    setGuideLine(lineFor("Back to your saved version", "History", "think"));
    shopify.toast.show("Changes discarded");
  };

  // Warm up the CSS studio's code (code editor included) so it opens fast.
  useEffect(() => {
    const id = window.setTimeout(() => {
      const manifest = (window as unknown as { __reactRouterManifest?: { routes: Record<string, { module: string; imports?: string[] }> } })
        .__reactRouterManifest;
      const route = manifest?.routes["routes/app_.css.$widgetId"];
      if (!route) return;
      for (const href of [route.module, ...(route.imports ?? [])]) {
        if (document.head.querySelector(`link[href="${href}"]`)) continue;
        const link = document.createElement("link");
        link.rel = "modulepreload";
        link.href = href;
        document.head.appendChild(link);
      }
    }, 1200);
    return () => window.clearTimeout(id);
  }, []);

  /** Chopi's way: the CSS studio is its own page in an App Bridge max modal. */
  const pendingCss = useRef(false);
  // Product content rows build on the saved section: save first, then open the row.
  const pendingOpen = useRef<(() => void) | null>(null);
  const saveThen = (then: () => void) => {
    if (dirty) {
      pendingOpen.current = then;
      doSave();
    } else then();
  };
  // "Set up A/B test" saves unsaved changes first (the test runs on the saved section), then opens the page.
  const navigate = useNavigate();
  const pendingAb = useRef(false);
  const abTestsUrl = `/app/ab-tests/${widget.id}`;
  const openAbTests = () => {
    if (dirty) {
      pendingAb.current = true;
      doSave();
    } else navigate(abTestsUrl);
  };
  const showCss = () => {
    const modal = document.getElementById("css-studio") as (HTMLElement & { src?: string; show?: () => Promise<void> }) | null;
    if (!modal) return;
    modal.src = `/app/css/${widget.id}?v=${Date.now()}`;
    if (modal.show) void modal.show();
    else void shopify.modal.show("css-studio");
  };
  // Unsaved changes are saved first (the studio works on the saved section).
  const openCss = () => {
    if (dirty) {
      pendingCss.current = true;
      doSave();
    } else showCss();
  };
  useEffect(() => {
    const modal = document.getElementById("css-studio") as (HTMLElement & { hide?: () => Promise<void> }) | null;
    const onDone = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "elx:css-done") void modal?.hide?.();
    };
    // Loads the CSS the studio saved; the preview renders again with it.
    const onHide = () => revalidator.revalidate();
    window.addEventListener("message", onDone);
    modal?.addEventListener("hide", onHide);
    return () => {
      window.removeEventListener("message", onDone);
      modal?.removeEventListener("hide", onHide);
    };
  }, [revalidator]);
  // ⌘Z / ⇧⌘Z undo and redo, ⌘S saves. Plain inputs undo themselves; in Polaris fields (shadow DOM: the target is
  // the field, not its input) the editor's undo takes the typing back, which is one step.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        if (dirty && !saving) doSave();
        return;
      }
      if (key !== "z") return;
      const typing = (event.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]");
      if (typing) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const translatableDefs = useMemo(
    () => defs.filter((def) => def.id && translatable.includes(def.id) && typeof settings[def.id] === "string" && String(settings[def.id]).trim()),
    [defs, translatable, settings],
  );

  /** Free plan: saves first, so what goes live is what the merchant sees. */
  const goLive = () => saveThen(() => makeLive.open({ id: widget.id, name: name || "This section" }));

  /** Re-read the store and its theme, then re-render the preview ("Refresh from my store"). */
  const refreshPreview = () => renderPreview(true);

  /** Back to the settings that won the tests (keeps the Design tab's styles and the placement). */
  const resetToDefaults = () => {
    setSettings((current) => ({
      ...defaultSettings(widget.type),
      ...(current[DESIGN_KEY] ? { [DESIGN_KEY]: current[DESIGN_KEY] } : {}),
      ...(current[PLACE_KEY] ? { [PLACE_KEY]: current[PLACE_KEY] } : {}),
    }));
    setGuideLine(lineFor("Back to the settings that won the tests", "Proven defaults", "celebrate"));
  };

  // The editor's tabs (the rail on the left); each hint is the tab's tooltip.
  lookNow.current = settings.look;
  /** Section settings shown inside the one part they style (not under Whole section): user, 2026-12-26. */
  const movedSettings = new Set(
    parts.flatMap((item) => (item.moved ?? []).map((moved) => (moved.name === BORDER_VAR ? borderId : VAR_SETTING[moved.name]))).filter((id): id is string => Boolean(id) && defs.some((def) => def.id === id)),
  );
  const settingField = (id: string, label?: string) => {
    // Style-group settings and Content-tab switches ("Border around each add-on") alike.
    const def = defs.find((item) => item.id === id);
    return def ? (
      <FieldGrid
        defs={[label ? { ...def, label } : def]}
        values={settings}
        onChange={(key, value) => {
          setGuideLine((last) => lineForSetting(defs, key, settings[key], value, last));
          setSettings((current) => ({ ...current, [key]: value }), key);
        }}
      />
    ) : null;
  };
  const movedControls: Record<string, (label: string) => ReactNode> = Object.fromEntries(
    [...Object.entries(VAR_SETTING), ...(borderId ? [[BORDER_VAR, borderId]] : [])]
      .filter(([, id]) => movedSettings.has(id))
      // Named for its job in the part ("Background", "Border color"…); Show border keeps its own name.
      .map(([variable, id]) => [variable, (label: string) => settingField(id, variable.startsWith("$") ? undefined : label)]),
  );
  const editorTabs = [
    { value: "content", icon: "text-block", label: "Content", hint: "What shoppers read: texts, items, photos and links. The preview updates as you type." },
    ...(customData
      ? [{ value: "products", icon: "metafields", label: "Custom data", hint: `Different texts or photos on some ${scopes.product && scopes.collection ? "products or collections" : scopes.product ? "products" : "collections"}; everything else keeps the section's own content.` }]
      : []),
    { value: "design", icon: "paint-brush-flat", label: "Design", hint: "How it looks: layout, colours, fonts, sizes and spacing, for all devices or one. Switch the preview to Select to click a part." },
    { value: "translate", icon: "language", label: "Translations", hint: "The section's texts in your store's other languages. The preview shows the language you pick." },
    { value: "place", icon: "location", label: "Placement", hint: "Which devices and pages it shows on, and adding it to your theme." },
  ];

  return (
    <s-page heading={name || "Section"} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/widgets">
        My sections
      </s-link>
      <div
        className={`pve${dragging ? " is-dragging" : ""}`}
        style={{ ["--pve-split" as string]: `${split}%`, ["--pve-top" as string]: `${headerHeight + 12}px` }}
      >
        {/* Design A "Tidy two columns" (user, 2026-12-26: the page looked cluttered): a two-line header,
            plain tabs, and one row of preview controls. Less-used tools live in the ⋯ menu. */}
        <header className="pve-head pve-top" ref={header}>
          <div className="pve-head__main">
            <div className="pve-head__name">
              <PolarisField label="Section name (only you see it)" hideLabel value={name} maxLength={80} onValue={setName} />
            </div>
            <div className="pve-head__meta">
              {section?.name && <span>{section.name}</span>}
              {proof.wins > 0 && (
                <Link to={`/app/library/${widget.type}`} className="pve-badgelink">
                  <s-badge tone="success" icon="reward">
                    {`Won ${proof.wins} ${proof.wins === 1 ? "test" : "tests"}`}{proof.wins === 1 && proof.medianLift === null ? "" : ` · ${pct(proof.medianLift)}`}
                  </s-badge>
                </Link>
              )}
              {level && (
                <Link to={`/app/popular/${widget.type}`} className="pve-badgelink">
                  <LevelChip level={level} won={proof.wins > 0} />
                </Link>
              )}
              {plan.slots && (draft ? <s-badge tone="info">Draft, not on your store</s-badge> : <s-badge tone="success">1 of your 3 free sections</s-badge>)}
              <span className="pve-head__id">
                ID <CopyCode code={widget.code} />
              </span>
            </div>
          </div>
          <div className="pve-top__actions">
            <s-button variant="tertiary" icon="undo" onClick={undo} disabled={!history.current.past.length || undefined} accessibilityLabel="Undo" interestFor="pve-undo-tip" />
            <s-button variant="tertiary" icon="redo" onClick={redo} disabled={!history.current.future.length || undefined} accessibilityLabel="Redo" interestFor="pve-redo-tip" />
            {/* Custom CSS stays a button of its own (user, 2026-12-26); a small dot when the section has custom CSS. */}
            <span className={`pve-cssbtn${customCss.trim() ? " is-used" : ""}`}>
              <s-button icon="code" onClick={openCss} interestFor="pve-css-tip" accessibilityLabel={`Custom CSS: opens the CSS studio${customCss.trim() ? " (this section has custom CSS)" : ""}`}>
                Custom CSS
              </s-button>
            </span>
            {/* "A/B test & more" (A/B test, View store, reset): named after its best feature, not a bare ⋯ (user, 2026-12-26). */}
            <s-button icon="split" commandFor="pve-more" accessibilityLabel="A/B test and more: set up an A/B test, view your store, reset to proven defaults" interestFor="pve-more-tip">
              A/B test &amp; more
            </s-button>
            <s-menu id="pve-more" accessibilityLabel="A/B test and more">
              <s-button icon="split" onClick={openAbTests}>
                {dirty ? "Set up A/B test (saves first)" : "Set up A/B test"}
              </s-button>
              <s-button icon="external" href={storeUrl} target="_blank">
                View store
              </s-button>
              <s-button icon="reset" onClick={resetToDefaults}>
                Reset to proven defaults
              </s-button>
            </s-menu>
            <span className="pve-top__sep" aria-hidden="true" />
            {dirty && <span className="pve-top__dirty">Unsaved</span>}
            {dirty && (
              <s-button variant="tertiary" disabled={saving || undefined} commandFor="discard-changes" command="--show">
                Discard
              </s-button>
            )}
            {draft ? (
              <s-button onClick={goLive}>Make it live</s-button>
            ) : (
              addUrl && <AddToThemeLink code={widget.code} href={addUrl} unsaved={dirty} />
            )}
            <s-button variant="primary" disabled={!dirty || saving || undefined} loading={saving || undefined} onClick={doSave} accessibilityLabel="Save (⌘S)">
              Save
            </s-button>
          </div>
          {/* Tooltips live outside the button row: inside it an open tooltip took a gap slot and moved the buttons (hover shake). */}
          <span className="pv-tips">
            <s-tooltip id="pve-undo-tip">Undo</s-tooltip>
            <s-tooltip id="pve-redo-tip">Redo</s-tooltip>
            <s-tooltip id="pve-css-tip">{customCss.trim() ? "This section has custom CSS. Open the CSS studio to edit it." : "Open the CSS studio to add your own CSS."}</s-tooltip>
            <s-tooltip id="pve-more-tip">A/B test, view your store, reset to proven defaults</s-tooltip>
          </span>
        </header>

        <div className="pve-body" ref={body}>
          {/* One card: plain tabs on top, the open tab under them. The cards inside it render flat
              (Polaris draws a section nested in a section without its own card). */}
          <div className="pve-settings pve-panel">
            <s-section padding="none" accessibilityLabel="Section settings">
            <EditorTabs plain label="Editor" value={tab} onValue={(next) => setTab(next as typeof tab)} tabs={editorTabs} />
            <div className="pve-panel__body">
            <EditorTour />
            <WatchRow id={tab === "design" && designScope !== "all" ? "devices" : TAB_VIDEO[tab]} text={editorTabs.find((one) => one.value === tab)?.hint ?? ""} />

            {isRetired(widget.type) && (
              <div style={{ marginBlockEnd: 12 }}>
                <s-banner tone="warning" heading="Use Bundles instead">
                  <s-paragraph>
                    This old section&apos;s discount isn&apos;t applied automatically: shoppers pay full price unless you create a matching discount yourself. Bundles applies its discounts at checkout for you.
                  </s-paragraph>
                  <s-button slot="secondary-actions" href="/app/bundles">
                    Go to Bundles
                  </s-button>
                </s-banner>
              </div>
            )}
            {NEEDS_DISCOUNT.has(widget.type) && !plan.limits.offerDiscounts && (
              <div style={{ marginBlockEnd: 12 }}>
                <PlanNote allows={(limits) => limits.offerDiscounts} heading={(name) => `The checkout discount is on ${name}`}>
                  This section shows the offer, but shoppers pay full price until a discount exists. On your plan, create the matching discount in Shopify yourself (Discounts), or upgrade and the app does it for you.
                </PlanNote>
              </div>
            )}
            {NEEDS_DISCOUNT.has(widget.type) && plan.limits.offerDiscounts && data.discountReady === false && (
              <div style={{ marginBlockEnd: 12 }}>
                <s-banner tone="warning" heading="Approve the discounts permission">
                  <s-paragraph>
                    The app applies this section&apos;s discount at checkout itself, but it needs permission to create discounts first. Until then shoppers pay full price. Open the app again and approve the new permission.
                  </s-paragraph>
                </s-banner>
              </div>
            )}
            {NEEDS_DISCOUNT.has(widget.type) && plan.limits.offerDiscounts && data.discountReady !== false && (
              <div style={{ marginBlockEnd: 12 }}>
                <s-banner tone="info" heading="The discount is applied at checkout for you">
                  <s-paragraph>
                    {widget.type === "free-gift-progress"
                      ? "Once the rest of the cart reaches the goal, the app takes 100% off one gift added by this section. No discount to create in Shopify."
                      : "The app takes the offer off at checkout when a shopper buys 2 or more of a product (in carts that showed this section). No discount to create in Shopify."}
                  </s-paragraph>
                </s-banner>
              </div>
            )}

            {tab === "design" ? (
              <DesignPanel
                onScope={setDesignScope}
                design={design}
                parts={parts}
                selected={part}
                onSelect={setPart}
                onHover={setHoverPart}
                varControls={movedControls}
                borderOn={borderId ? (settings[borderId] === undefined ? defs.find((def) => def.id === borderId)?.default !== false : Boolean(settings[borderId])) : undefined}
                sectionFields={
                  ownStyle.length ? (
                    <FieldGrid
                      defs={ownStyle.filter((def) => !def.id || (!hiddenIds.includes(def.id) && !movedSettings.has(def.id)))}
                      values={settings}
                      onChange={(id, value) => {
                        setGuideLine((last) => lineForSetting(defs, id, settings[id], value, last));
                        setSettings((current) => ({ ...current, [id]: value }), id);
                      }}
                    />
                  ) : undefined
                }
                hideRoot={hideRoot}
                onChange={changeDesign}
                device={device}
                onDevice={setDevice}
              />
            ) : tab === "products" && customData ? (
              <ProductContentPanel widgetId={widget.id} type={widget.type} defs={contentDefs(widget.type)} scopes={scopes} locales={locales} onCount={setCustomRows} beforeOpen={saveThen} />
            ) : tab === "place" ? (
              <PlacementPanel
                place={placementOf(settings)}
                savedPlace={placementOf((JSON.parse(saved) as { settings: Settings }).settings)}
                type={widget.type}
                madeFor={section?.page}
                code={widget.code}
                themeLinks={data.themeLinks}
                unsaved={dirty}
                saving={saving}
                onSave={doSave}
                onMakeLive={draft ? goLive : undefined}
                deviceSwitches={{
                  name: widget.name,
                  on: devicesOn,
                  savedOn: (JSON.parse(saved) as { devices: string }).devices,
                  testing: data.devices.testing,
                  onChange: setDevicesOn,
                }}
                onChange={(next: Placement, label: string) => {
                  // A page just switched on: show the section there right away.
                  const before = effectivePlacement(placementOf(settings), widget.type).pages ?? [];
                  const added = (next.pages ?? []).find((page) => !(before as string[]).includes(page));
                  if (added) setPreviewPage(added === ownPage ? "" : added);
                  setSettings((current) => {
                    const rest = { ...current };
                    const clean = cleanPlacement(next);
                    if (clean) rest[PLACE_KEY] = clean;
                    else delete rest[PLACE_KEY];
                    return rest;
                  }, null);
                  setGuideLine(lineFor(label, "Placement", "point"));
                }}
              />
            ) : tab === "content" ? (
              <>
                <DesignPicker
                  type={widget.type}
                  sectionName={section?.name ?? widget.name}
                  designs={designs}
                  settings={settings}
                  onApply={(template) => {
                    setSettings((current) => applyTemplate(current, template, designs));
                    setGuideLine(lineFor(`${template.name} design`, "Design", "dance"));
                  }}
                />
                <SettingsForm
                  defs={defs}
                  values={settings}
                  hideStyle
                  hideIds={[
                    ...hiddenIds,
                    // Moved into the part they style in the Design tab (border switches): one place each.
                    ...movedSettings,
                    // Done by a Design field; still shown while it holds a non-default value, so it can be reset.
                    ...(DESIGN_COVERS[widget.type] ?? []).filter((id) => {
                      const value = settings[id];
                      return value === undefined || value === null || value === "" || value === defs.find((def) => def.id === id)?.default;
                    }),
                  ]}
                  onPlace={(request) => {
                    setPlacing(request);
                    if (stage === "bare") setStage(data.stage);
                  }}
                  onChangeMany={(patch, label, moves) => {
                    moveItems(patch, moves);
                    setGuideLine(lineFor(label, "Content", "point"));
                  }}
                  onChange={(id, value) => {
                    setGuideLine((last) => lineForSetting(defs, id, settings[id], value, last));
                    setSettings((current) => ({ ...current, [id]: value }), id);
                  }}
                />
              </>
            ) : locales.length === 0 ? (
              <s-section heading="Your store has one language">
                <s-paragraph color="subdued">Add languages in Settings → Languages, and you can translate this section here.</s-paragraph>
              </s-section>
            ) : (
              <s-section heading="Translations">
                <s-stack gap="base">
                  {customData && customRows > 0 && (
                    <s-banner tone="info">
                      <s-paragraph>These are the section&apos;s own texts. Texts you changed in Custom data are translated there: open a row and choose Translations.</s-paragraph>
                      <s-button slot="secondary-actions" onClick={() => setTab("products")}>
                        Go to Custom data
                      </s-button>
                    </s-banner>
                  )}
                  <PolarisSelect
                    label="Language"
                    value={locale}
                    options={locales.map((item) => ({ value: item.locale, label: item.name }))}
                    details="The preview shows this language while you type. Blank fields show your main-language text."
                    onValue={setLocale}
                  />
                  {translatableDefs.map((def) => (
                    <TranslationField
                      key={`${locale}-${def.id}`}
                      setting={def}
                      label={fieldName(defs, def.id!)}
                      original={settings[def.id!]}
                      value={translations[locale]?.[def.id!]}
                      onValue={(next) =>
                        setTranslations((current) => ({
                          ...current,
                          [locale]: { ...(current[locale] ?? {}), [def.id!]: next },
                        }))
                      }
                    />
                  ))}
                </s-stack>
              </s-section>
            )}
            </div>
            </s-section>
          </div>

          {/* A focusable separator is an interactive ARIA widget (keyboard resize); the a11y lint rules treat every separator as static. */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <div
            className="pve-split"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize settings and preview"
            aria-valuenow={Math.round(split)}
            aria-valuemin={30}
            aria-valuemax={66}
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            title="Drag to resize · double-click to reset"
            onPointerDown={startDrag}
            onDoubleClick={() => keepSplit(SPLIT_DEFAULT)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") keepSplit(split - 2);
              if (event.key === "ArrowRight") keepSplit(split + 2);
            }}
          >
            <span aria-hidden="true" />
          </div>

          <section className="pve-preview" aria-label="Live preview">
            <div className="pve-preview__bar pve-bar" role="toolbar" aria-label="Preview options">
              <Segmented
                toolbar
                label="Preview size"
                value={device}
                onValue={(next) => setDevice(next as typeof device)}
                options={[
                  { value: "desktop", icon: "desktop", title: "Desktop preview" },
                  { value: "mobile", icon: "mobile", title: "Mobile preview" },
                ].filter((option) => tab !== "design" || designScope === "all" || option.value === designScope)}
              />
              <Segmented
                toolbar
                label="Preview mode"
                value={picking ? "select" : "preview"}
                onValue={(next) => {
                  setPicking(next === "select");
                  if (next === "select") setTab("design");
                }}
                options={[
                  { value: "preview", title: "Preview: use it like a shopper", label: "Preview" },
                  { value: "select", title: "Select: click any part of the section to style it", label: "Select" },
                ]}
              />
              <span className="pve-bar__gap" />
              {stage !== "bare" && data.stage !== "header" && previewPages.length > 1 && (
                <div className="pve-bar__select">
                  {/* In the bar, not under the gear: with several pages picked the merchant flips between them here. */}
                  <PolarisSelect label="Page" hideLabel value={shownPage || "own"} options={previewPages} onValue={(next) => setPreviewPage(next === "own" ? "" : next)} />
                </div>
              )}
              {states.length > 0 && (
                <div className="pve-bar__select">
                  <PolarisSelect
                    label="Show"
                    hideLabel
                    value={previewState || "normal"}
                    options={[{ value: "normal", label: "First view" }, ...states.map((item) => ({ value: item.value, label: item.label }))]}
                    onValue={(next) => setPreviewState(next === "normal" ? "" : next)}
                  />
                </div>
              )}
              <PreviewLanguageSelect languages={languages} shown={previewLang.shown} onPick={previewLang.pick} />
              <s-button variant="tertiary" icon="settings" commandFor="pve-view" accessibilityLabel="View options: section only, refresh" interestFor="pve-view-tip" />
              <span className="pv-tips"><s-tooltip id="pve-view-tip">View options</s-tooltip></span>
              <s-popover id="pve-view">
                <div className="pve-viewpop">
                  <PolarisSelect
                    label="Show the section"
                    value={stage === "bare" ? "bare" : "page"}
                    options={[
                      { value: "page", label: "On a page" },
                      { value: "bare", label: "Section only" },
                    ]}
                    onValue={(next) => setStage(next === "bare" ? "bare" : data.stage)}
                  />
                  <s-button icon="refresh" loading={render.state !== "idle" || undefined} onClick={refreshPreview} accessibilityLabel="Refresh from my store: re-reads your products and your live theme's look">
                    Refresh from my store
                  </s-button>
                  {section && (
                    <s-text color="subdued">
                      Best placement: {section.placement}
                      {section.inBuyBox && <> · On Horizon, drag the block into Details to put it in the buy box.</>}
                    </s-text>
                  )}
                </div>
              </s-popover>
            </div>
            <PreviewLanguageNote
              languages={languages}
              shown={previewLang.shown}
              done={Object.keys(translated ?? {}).length}
              total={translatableDefs.length}
              thing="section"
              page={stage !== "bare"}
              action={tab !== "translate" && <s-button onClick={() => setTab("translate")}>Translate texts</s-button>}
            />
            {(() => {
              // The preview ignores product/collection/tag rules (it would often show nothing): say so.
              const only = describeItems(placementOf(settings));
              // Sections hidden until a real sale price / code exists show an example: say so.
              const example = exampleNote(widget.type, settings, data.productOnSale, data.defs);
              return only || example ? (
                <>
                  {only && (
                    <p className="pve-preview__note" role="note">
                      The preview shows this section on any product. On your store it only shows for: {only}.
                    </p>
                  )}
                  {example && (
                    <p className="pve-preview__note" role="note">
                      {example}
                    </p>
                  )}
                </>
              ) : null;
            })()}
            {data.themeError && !data.hasTheme && (
              <s-banner tone="warning">
                The preview couldn&apos;t read your live theme, so it uses a plain look ({data.themeError}). Try Refresh from my store (the gear in the preview bar).
              </s-banner>
            )}
            <div className="pve-preview__view" ref={view}>
              <div className="pv-eguide-wrap" ref={stageBox}>
                {placing && (
                  <div className="pve-placing" role="status">
                    Click the photo where {placing.label.toLowerCase()} goes
                    <s-button variant="secondary" onClick={() => setPlacing(null)}>
                      Cancel
                    </s-button>
                  </div>
                )}
                <DevicePreview html={html} device={device} title={name || "Preview"} live />
                <ElxGuide line={guideLine} spot={spot} />
              </div>
            </div>
            <div className="pve-preview__foot">
              <GuideRestore />
            </div>
          </section>
        </div>
      </div>
      <s-modal id="discard-changes" heading="Discard all unsaved changes?">
        <s-paragraph>The section goes back to the version you last saved. Your store is not affected.</s-paragraph>
        <s-button slot="primary-action" variant="primary" tone="critical" commandFor="discard-changes" command="--hide" onClick={discard}>
          Discard changes
        </s-button>
        <s-button slot="secondary-actions" commandFor="discard-changes" command="--hide">
          Keep editing
        </s-button>
      </s-modal>
      {makeLive.modal}
      <ui-modal id="css-studio" variant="max">
        <ui-title-bar title="Custom CSS"></ui-title-bar>
      </ui-modal>
    </s-page>
  );
}

/** Live preview renders (the preview API) don't change this page's data. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ formAction, json, defaultShouldRevalidate }) => {
  if (formAction?.startsWith("/app/api/preview") || formAction?.startsWith("/app/api/plan")) return false;
  // A save keeps the editor's own state: nothing to reload.
  if ((json as { intent?: string } | undefined)?.intent === "save") return false;
  return defaultShouldRevalidate;
};
