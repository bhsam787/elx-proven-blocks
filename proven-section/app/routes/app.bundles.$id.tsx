import { stickyOwners, varOwners, type OwnedVar } from "../widgets/colorOwners";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { shopIdOf } from "../services/cart.server";
import { shopLanguages } from "../services/locales.server";
import { bundleStats, collectionProducts, getBundle, liveReach, publishBundle, saveBundleDraft, setBundleStatus, simulateCart } from "../services/bundles.server";
import type { Bundle, EvalLine } from "../../packages/bundle-core/src/types";
import { bundleReach, checkBundle, cleanBundle, sharedProducts } from "../../packages/bundle-core/src/compile";
import { stableJson } from "../cart/design";
import { useHistory } from "../cart/useHistory";
import { PhoneMock } from "../components/cart-gallery";
import { EditorTabs } from "../components/EditorTabs";
import { PolarisField, PolarisSelect, Segmented } from "../widgets/polaris";
import { BundlePreview } from "../bundles/BundlePreview";
import { CatalogContext, type Catalog } from "../bundles/fields";
import { KIND_INFO, PATCH_KEYS, formatMoney, pickProducts, provenHeadline, referencedIds, withVariant, type CatalogProduct } from "../bundles/lib";
import { blockDeepLink } from "../bundles/links";
import { previewPool, productsByIds } from "../bundles/products.server";
import { BUNDLE_WORDS } from "../bundles/words.server";
import { OfferTab } from "../bundles/OfferTab";
import { DesignTab } from "../bundles/DesignTab";
import { RulesTab } from "../bundles/RulesTab";
import { TranslationsTab } from "../bundles/TranslationsTab";
import { TestTab, testOf } from "../bundles/TestTab";
import { AnalyticsTab, GLANCE_DAYS } from "../bundles/AnalyticsTab";
import { CartSimulator, type SimResult } from "../bundles/CartSimulator";
import { clipToPhone } from "../components/DevicePreview";
import { StorePagePreview } from "../bundles/StorePagePreview";
import { bundleLine } from "../bundles/guide";
import { PreviewLanguageNote, PreviewLanguageSelect, usePreviewLanguage } from "../components/PreviewLanguage";
import { ElxGuide, GuideRestore, spotBeside, type GuideLine, type GuideSpot } from "../components/ElxGuide";
import { CopyCode } from "../components/WidgetId";
import { defaultBundle } from "../../packages/bundle-core/src/defaults";
import { bundleTemplate } from "../../packages/bundle-core/src/templates";
import type { StatDay } from "../bundles/stats";
import { bundlePartClass, bundlePartInfo, bundleStyleCss, withoutStyle } from "../bundles/style";
import type { DesignPart, DesignScope } from "../widgets/DesignPanel";
import { scopeCss } from "../../packages/bundle-renderer/src/dom";
import { PlanNote } from "../components/Plan";
import { WatchRow } from "../components/WatchVideo";

const COLLECTIONS = `#graphql
  query BundleCollections($ids: [ID!]!) { nodes(ids: $ids) { ... on Collection { id title } } }
`;

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const row = await getBundle(shopId, params.id ?? "");
  if (!row) throw new Response("Not found", { status: 404 });
  const ids = [...new Set([...referencedIds(row.draft), ...(row.published ? referencedIds(row.published) : [])])];
  const collectionIds = row.draft.target.collectionIds;
  const [pool, refs, languages, others, inCollections, collections] = await Promise.all([
    previewPool(admin, session.shop),
    productsByIds(admin, ids),
    shopLanguages(admin),
    // The other live bundles, to say when they share products with this one.
    liveReach(admin, shopId)
      .then((live) => live.filter((other) => other.id !== row.id))
      .catch(() => []),
    collectionProducts(admin, collectionIds).catch(() => ({}) as Record<string, string[]>),
    collectionIds.length
      ? admin
          .graphql(COLLECTIONS, { variables: { ids: collectionIds.map((id) => `gid://shopify/Collection/${id}`) } })
          .then((response) => response.json())
          .then(({ data }) =>
            Object.fromEntries(((data?.nodes ?? []) as ({ id: string; title: string } | null)[]).filter(Boolean).map((node) => [node!.id.replace(/\D+/g, ""), node!.title])),
          )
          .catch(() => ({}) as Record<string, string>)
      : Promise.resolve({} as Record<string, string>),
  ]);
  return {
    bundle: { id: row.id, code: row.code, kind: row.kind, status: row.status, updatedAt: row.updatedAt },
    draft: row.draft,
    published: row.published,
    pool,
    refs,
    languages,
    words: BUNDLE_WORDS,
    others,
    inCollections,
    collections,
    blockUrl: blockDeepLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
  };
};

type Intent = "save" | "publish" | "activate" | "pause" | "simulate" | "stats";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const id = params.id ?? "";
  const body = (await request.json()) as { intent: Intent; bundle?: unknown; lines?: EvalLine[]; days?: number; code?: string };
  try {
    switch (body.intent) {
      case "save": {
        const result = await saveBundleDraft(shopId, id, body.bundle);
        return result.ok ? { ok: true as const, intent: body.intent } : { ok: false as const, intent: body.intent, error: result.error };
      }
      case "publish": {
        if (body.bundle !== undefined) {
          const saved = await saveBundleDraft(shopId, id, body.bundle);
          if (!saved.ok) return { ok: false as const, intent: body.intent, error: saved.error };
        }
        const result = await publishBundle(admin, session.shop, id);
        return result.ok ? { ok: true as const, intent: body.intent } : { ok: false as const, intent: body.intent, error: result.error };
      }
      case "activate":
      case "pause": {
        const result = await setBundleStatus(admin, session.shop, id, body.intent === "activate" ? "active" : "paused");
        return result.ok ? { ok: true as const, intent: body.intent } : { ok: false as const, intent: body.intent, error: result.error };
      }
      case "simulate": {
        const bundle = body.bundle as Bundle;
        const collections = bundle.target?.mode === "collections" ? Object.values(await collectionProducts(admin, bundle.target.collectionIds)).flat() : undefined;
        const discounts = simulateCart(bundle, body.code ?? "", body.lines ?? [], collections);
        return { ok: true as const, intent: body.intent, discounts };
      }
      case "stats": {
        const days = [7, 30, 90].includes(Number(body.days)) ? Number(body.days) : 30;
        const stats = await bundleStats(shopId, { bundleIds: [id], days });
        return { ok: true as const, intent: body.intent, days, daily: (stats[id]?.daily ?? []) as StatDay[] };
      }
    }
  } catch (error) {
    console.error(`Bundle ${body.intent} failed for ${session.shop}`, error);
    return {
      ok: false as const,
      intent: body.intent,
      error:
        body.intent === "publish"
          ? "Saved, but your store couldn't be updated yet. Publish again in a moment."
          : body.intent === "simulate"
            ? "The cart check couldn't run. Try again in a moment."
            : "Something went wrong. Please try again.",
    };
  }
  return { ok: false as const, intent: body.intent, error: "Unknown action" };
};

const SAVE_BAR_ID = "bundle-save-bar";
const SPLIT_KEY = "elx:bundle-split";
const SPLIT_DEFAULT = 48;
const clampSplit = (value: number) => Math.max(30, Math.min(66, value));

type Tab = "offer" | "design" | "rules" | "translations" | "test" | "analytics";
const TABS: Tab[] = ["offer", "design", "rules", "translations", "test", "analytics"];
type Device = "desktop" | "phone";

/** The layout tiles show each layout's own look: the merchant's edits change the preview, never the tiles. */
const LAYOUT_SAMPLE = defaultBundle("tiers");

/** Select mode and the Design tab's outlines, inside the preview (page or shadow root). */
const DZ_STYLE = `[data-pv-dz-hover]{outline:2px solid #005bd3!important;outline-offset:2px!important}
[data-pv-dz-sel]{outline-style:solid!important;outline-width:2px!important;outline-offset:2px!important;outline-color:transparent;animation:pv-dz-glow 1.4s ease-out}
@keyframes pv-dz-glow{0%,30%{outline-color:#005bd3}100%{outline-color:transparent}}
[data-pv-dz-picking],[data-pv-dz-picking] *{cursor:crosshair!important}`;

const STATUS: Record<string, { label: string; tone?: "success" | "warning" | "info" }> = {
  active: { label: "Active", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  draft: { label: "Draft" },
};

export default function BundleEditor() {
  const data = useLoaderData<typeof loader>();
  const history = useHistory<Bundle>(data.draft);
  const bundle = history.value;
  const [saved, setSaved] = useState<Bundle>(data.draft);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(initialTab && TABS.includes(initialTab) ? initialTab : "offer");
  // Design tab's "which screens" choice: on Desktop or Mobile the preview switch shows only that device.
  const [designScope, setDesignScope] = useState<DesignScope>("all");
  const [device, setDevice] = useState<Device>("desktop");
  // "page": the store's product page around the bundle (like the section editor); "bundle": the bundle alone.
  const [stage, setStage] = useState<"page" | "bundle">("page");
  const [guideLine, setGuideLine] = useState<GuideLine | null>(null);
  const [focusPart, setFocusPart] = useState<string | null>(null);
  const [editing, setEditing] = useState("main");
  const [previewProduct, setPreviewProduct] = useState<string>("");
  const [trLocale, setTrLocale] = useState(data.languages.find((language) => !language.primary)?.locale ?? "");
  const [collections, setCollections] = useState<Record<string, string>>(data.collections);
  const fetcher = useFetcher<typeof action>();
  const simFetcher = useFetcher<typeof action>();
  const statsFetcher = useFetcher<typeof action>();
  const revalidator = useRevalidator();
  const simModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [simOpen, setSimOpen] = useState(0);
  const submitted = useRef<Bundle | null>(null);

  const dirty = bundle !== saved && stableJson(bundle) !== stableJson(saved);
  const busy = fetcher.state !== "idle";
  const pendingIntent = busy ? (fetcher.json as { intent?: Intent } | undefined)?.intent : undefined;
  const status = data.bundle.status;
  const live = status === "active" || status === "scheduled";
  // Compared the way it is stored: a stray space in a field isn't a change.
  const changedSinceLive = useMemo(() => !data.published || stableJson(data.published) !== stableJson(cleanBundle(bundle)), [data.published, bundle]);
  const problems = useMemo(() => checkBundle(bundle), [bundle]);
  const currency = data.pool.currency;
  const format = useCallback((minor: number) => formatMoney(minor, data.pool.moneyFormat, currency), [data.pool.moneyFormat, currency]);

  // ---- Catalog: store products + referenced + picked ----
  const [extra, setExtra] = useState<CatalogProduct[]>(data.refs);
  const byId = useMemo(() => {
    const map: Record<string, CatalogProduct> = {};
    for (const product of [...data.pool.products, ...extra]) map[product.id] = product;
    return map;
  }, [data.pool.products, extra]);
  const catalog: Catalog = useMemo(
    () => ({
      byId,
      add: (products) => setExtra((current) => [...current.filter((one) => !products.some((product) => product.id === one.id)), ...products]),
      format,
      focus: setFocusPart,
    }),
    [byId, format],
  );

  // ---- Editing the main offer or an A/B variant ----
  const view = editing === "main" ? bundle : withVariant(bundle, editing);
  const change = useCallback(
    (next: Bundle, key?: string) => {
      setGuideLine((last) => bundleLine(key, last));
      if (editing === "main") return history.set(next, key);
      history.set((base) => {
        const variant = base.test?.variants.find((item) => item.id === editing);
        if (!variant) return next;
        const patch: Record<string, unknown> = {};
        const main: Bundle = { ...next };
        for (const name of PATCH_KEYS) {
          if (stableJson(next[name]) !== stableJson(base[name])) patch[name] = next[name];
          (main as unknown as Record<string, unknown>)[name] = base[name];
        }
        const test = next.test ?? base.test!;
        return {
          ...main,
          test: { ...test, variants: test.variants.map((item) => (item.id === editing ? { ...item, patch: patch as typeof item.patch } : item)) },
        };
      }, key);
    },
    [editing, history],
  );
  // A removed variant can't stay the one being edited.
  useEffect(() => {
    if (editing !== "main" && !bundle.test?.variants.some((variant) => variant.id === editing)) setEditing("main");
  }, [bundle.test, editing]);

  const submit = useCallback(
    // `next`: a bundle just set, before the history has re-rendered with it.
    (intent: Intent, next: Bundle = history.value) => {
      const withBundle = intent === "save" || intent === "publish";
      submitted.current = withBundle ? next : null;
      fetcher.submit(JSON.stringify({ intent, bundle: withBundle ? next : undefined }), { method: "post", encType: "application/json" });
    },
    [fetcher, history.value],
  );

  // Save Bar.
  useEffect(() => {
    if (dirty) void shopify.saveBar.show(SAVE_BAR_ID);
    else void shopify.saveBar.hide(SAVE_BAR_ID);
  }, [dirty]);
  useEffect(() => () => void shopify.saveBar.hide(SAVE_BAR_ID), []);

  // Results.
  const handled = useRef<unknown>(null);
  useEffect(() => {
    const result = fetcher.data;
    if (!result || fetcher.state !== "idle" || handled.current === result) return;
    handled.current = result;
    if (!result.ok) {
      shopify.toast.show("error" in result ? result.error : "Something went wrong.", { isError: true });
      return;
    }
    if ((result.intent === "save" || result.intent === "publish") && submitted.current) setSaved(submitted.current);
    if (result.intent === "publish" || result.intent === "activate" || result.intent === "pause") revalidator.revalidate();
    shopify.toast.show(
      result.intent === "publish"
        ? "Bundle published. It's live on your store."
        : result.intent === "activate"
          ? "Bundle is active"
          : result.intent === "pause"
            ? "Bundle paused. Shoppers don't see it now."
            : "Bundle saved",
    );
  }, [fetcher.data, fetcher.state, revalidator]);

  // "?new=1" after creating.
  useEffect(() => {
    if (!searchParams.get("new")) return;
    setSearchParams(
      (params) => {
        params.delete("new");
        return params;
      },
      { replace: true },
    );
    shopify.toast.show("Bundle created. Pick your products, then publish.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A glance for the Analytics tab; the full numbers and test results have their own pages.
  const stats = statsFetcher.data && "daily" in statsFetcher.data && statsFetcher.data.days === GLANCE_DAYS ? statsFetcher.data.daily : null;
  const statsError = statsFetcher.data && !statsFetcher.data.ok && statsFetcher.data.intent === "stats";
  useEffect(() => {
    if (tab !== "analytics") return;
    if (statsFetcher.state !== "idle") return;
    if (statsFetcher.data && "days" in statsFetcher.data) return;
    statsFetcher.submit(JSON.stringify({ intent: "stats", days: GLANCE_DAYS }), { method: "post", encType: "application/json" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // ⌘Z / ⇧⌘Z, ⌘S.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        if (dirty && !busy) submit("save");
        return;
      }
      if (key !== "z") return;
      const path = event.composedPath() as HTMLElement[];
      if (path.some((element) => element?.matches?.("input, textarea, [contenteditable]"))) return;
      event.preventDefault();
      if (event.shiftKey) history.redo();
      else history.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---- Layout: settings | splitter | sticky preview ----
  const [split, setSplit] = useState(SPLIT_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(80);
  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(SPLIT_KEY));
      if (stored) setSplit(clampSplit(stored));
    } catch {
      // Private mode: default split.
    }
  }, []);
  const keepSplit = (value: number) => {
    const next = clampSplit(value);
    setSplit(next);
    try {
      localStorage.setItem(SPLIT_KEY, String(Math.round(next)));
    } catch {
      // Not remembered.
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
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  };
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeaderHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // ---- Preview ----
  const targetProducts = bundle.target.productIds.map((id) => byId[id]).filter(Boolean) as CatalogProduct[];
  const shownProduct = previewProduct && byId[previewProduct] ? previewProduct : (targetProducts[0]?.id ?? data.pool.products[0]?.id ?? "");
  const shownTitle = byId[shownProduct]?.title ?? "";
  const previewLang = usePreviewLanguage({
    languages: data.languages,
    editing: tab === "translations" ? "translation" : tab === "offer" ? "main" : null,
    locale: trLocale,
    onLocale: setTrLocale,
    edited: bundle,
  });
  const previewLocale = previewLang.shown || undefined;
  const test = testOf(bundle);
  // The Design tab's per-part styles are painted live into the preview (no re-render), so previews get the bundle without them.
  const plain = useMemo(() => withoutStyle(view), [view]);
  const frame = (
    <BundlePreview
      bundle={plain}
      code={data.bundle.code}
      catalog={Object.values(byId)}
      productId={shownProduct}
      device={device}
      moneyFormat={data.pool.moneyFormat}
      currency={currency}
      locale={previewLocale}
      words={previewLocale ? data.words[previewLocale.split("-")[0].toLowerCase()] : undefined}
      interactive
      highlight={focusPart}
      label={`${bundle.name} preview`}
    />
  );

  // ---- ELX beside the bundle (in the store page's iframe, or the bundle alone) ----
  const paneRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<GuideSpot | null>(null);
  const locate = useCallback((reveal: boolean) => {
    const wrap = stageRef.current;
    if (!wrap) return;
    const base = wrap.getBoundingClientRect();
    let rect: { left: number; top: number; right: number; bottom: number } | null = null;
    const frame = wrap.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]");
    if (frame) {
      const box = frame.contentDocument?.querySelector<HTMLElement>(".elx-bd")?.getBoundingClientRect();
      if (box && box.width > 2 && box.height > 2) {
        const outer = frame.getBoundingClientRect();
        const scale = outer.width / (frame.offsetWidth || outer.width);
        rect = clipToPhone({ left: outer.left - base.left + box.left * scale, top: outer.top - base.top + box.top * scale, right: outer.left - base.left + box.right * scale, bottom: outer.top - base.top + box.bottom * scale }, frame, base);
      }
    } else {
      const box = wrap.querySelector<HTMLElement>(".pvb-buybox, .pvb-phone")?.getBoundingClientRect();
      if (box) rect = { left: box.left - base.left, top: box.top - base.top, right: box.right - base.left, bottom: box.bottom - base.top };
    }
    if (!rect) return setSpot(null);
    const next = spotBeside(rect, base.width, base.height);
    setSpot((current) => (current && Math.abs(current.x - next.x) < 2 && Math.abs(current.y - next.y) < 2 && current.side === next.side ? current : next));
    const pane = paneRef.current;
    if (reveal && pane) {
      const paneBox = pane.getBoundingClientRect();
      const top = rect.top + base.top - paneBox.top;
      const bottom = rect.bottom + base.top - paneBox.top;
      if (top < 12 || bottom > pane.clientHeight - 12)
        pane.scrollTo({ top: Math.max(0, pane.scrollTop + top - Math.max(40, (pane.clientHeight - (bottom - top)) / 2)), behavior: "smooth" });
    }
  }, []);
  const relocate = useCallback(() => locate(false), [locate]);
  useEffect(() => {
    if (!guideLine) return;
    const timers = [450, 1000].map((ms) => window.setTimeout(() => locate(true), ms));
    return () => timers.forEach(clearTimeout);
  }, [guideLine, locate]);
  // A new device or stage: bring the bundle into view (on phones it sits below the photos).
  useEffect(() => {
    const timers = [700, 1600].map((ms) => window.setTimeout(() => locate(true), ms));
    return () => timers.forEach(clearTimeout);
  }, [device, stage, locate]);
  useEffect(() => {
    const timers = [80, 600].map((ms) => window.setTimeout(() => locate(false), ms));
    const tick = window.setInterval(() => locate(false), 1500);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(tick);
    };
  }, [device, split, stage, locate]);

  // ---- Design tab: parts from the preview, live styles, Select mode (like the section editor) ----
  const [parts, setParts] = useState<DesignPart[]>([]);
  /** Which part each Whole-bundle colour styles on its own; kept while editing one layout. */
  const owned = useRef<{ layout: string; owners: Record<string, OwnedVar> }>({ layout: "", owners: {} });
  const layoutNow = useRef("");
  layoutNow.current = `${bundle.kind}:${bundle.design?.layout ?? ""}`;
  const [part, setPart] = useState<string | null>(null);
  const [hoverPart, setHoverPart] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const scope = `[data-elx-bundle="${data.bundle.code}"]`;
  const liveCss = useMemo(() => scopeCss(bundleStyleCss(view.design.style), scope), [view.design.style, scope]);
  const dz = useRef({ css: liveCss, picking, part, hover: hoverPart, tab });
  dz.current = { css: liveCss, picking, part, hover: hoverPart, tab };
  /** Every preview root on screen: the store page's documents, or the bundle's shadow root. */
  const previewRoots = () => {
    const wrap = stageRef.current;
    if (!wrap) return [] as (Document | ShadowRoot)[];
    const roots: (Document | ShadowRoot)[] = [];
    wrap.querySelectorAll<HTMLIFrameElement>(".pv-devices iframe").forEach((frame) => {
      if (frame.contentDocument?.querySelector(".elx-bd")) roots.push(frame.contentDocument);
    });
    wrap.querySelectorAll<HTMLElement>(".pvb-buybox *, .pvb-phone *").forEach((element) => {
      if (element.shadowRoot?.querySelector(".elx-bd")) roots.push(element.shadowRoot);
    });
    return roots;
  };
  const pickedFrom = (target: EventTarget | null) => {
    // Elements come from the iframe's window: no `instanceof Element` here.
    let node = (target as Node | null)?.nodeType === 1 ? (target as Element) : null;
    while (node && !node.classList.contains("elx-bd")) {
      const name = bundlePartClass(node);
      if (name) return { node, selector: `.${name}` };
      node = node.parentElement;
    }
    return null;
  };
  /** Brings one preview root up to date: live design CSS, outlines, pick listeners. */
  const prepare = (root: Document | ShadowRoot) => {
    const { css, picking: on, part: selected, hover, tab: shownTab } = dz.current;
    const marked = root as (Document | ShadowRoot) & { __pvDz?: boolean };
    // A shadow root is a fragment (nodeType 11); the store page is a document (its <head> gets the styles).
    const isShadow = root.nodeType === 11;
    const host: ParentNode & Node = isShadow ? root : (root as Document).head;
    // The styles are checked every time: a preview that mounts again empties its shadow root but keeps the listeners below.
    if (!(root as ParentNode).querySelector("style[data-pv-live-design]")) {
      const doc = isShadow ? root.ownerDocument! : (root as Document);
      const tools = doc.createElement("style");
      tools.textContent = DZ_STYLE;
      host.appendChild(tools);
      const live = doc.createElement("style");
      live.setAttribute("data-pv-live-design", "");
      host.appendChild(live);
    }
    if (!marked.__pvDz) {
      marked.__pvDz = true;
      let hovered: Element | null = null;
      root.addEventListener("mouseover", (event) => {
        if (!dz.current.picking) return;
        hovered?.removeAttribute("data-pv-dz-hover");
        hovered = pickedFrom(event.target)?.node ?? (event.target as Element | null)?.closest?.(".elx-bd") ?? null;
        hovered?.setAttribute("data-pv-dz-hover", "");
      });
      root.addEventListener(
        "click",
        (event) => {
          if (!dz.current.picking) return;
          const inBundle = (event.target as Element | null)?.closest?.(".elx-bd");
          // Select mode: nothing reacts (pack choice, add to cart, page links).
          if (inBundle || (event.target as Element | null)?.closest?.("a, button, form, label")) {
            event.preventDefault();
            event.stopPropagation();
          }
          const picked = pickedFrom(event.target) ?? (inBundle ? { node: inBundle, selector: ":root" } : null);
          if (!picked) return;
          hovered?.removeAttribute("data-pv-dz-hover");
          setPart(picked.selector);
          setTab("design");
        },
        true,
      );
    }
    const live = (root as ParentNode).querySelector<HTMLStyleElement>("style[data-pv-live-design]");
    if (live && live.textContent !== css) live.textContent = css;
    // Keep it last (after the widget's own and custom CSS, added as the widget mounts).
    if (live && live.nextElementSibling && live.parentNode === host) host.appendChild(live);
    root.querySelectorAll(".elx-bd").forEach((element) => element.toggleAttribute("data-pv-dz-picking", on));
    const mark = (attr: string, selector: string | null) => {
      root.querySelectorAll(`[${attr}]`).forEach((element) => {
        if (!selector || !element.matches(selector)) element.removeAttribute(attr);
      });
      if (selector) root.querySelectorAll(selector).forEach((element) => element.setAttribute(attr, ""));
    };
    const inBundle = (selector: string | null) => (!selector ? null : selector === ":root" ? ".elx-bd" : `.elx-bd ${selector}`);
    mark("data-pv-dz-sel", shownTab === "design" ? inBundle(selected) : null);
    if (!on) mark("data-pv-dz-hover", inBundle(hover));
  };
  /** The bundle's parts, in page order, from the preview on screen. */
  const readParts = () => {
    const wrap = stageRef.current;
    const frame = wrap?.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]");
    const shadow = [...(wrap?.querySelectorAll<HTMLElement>(".pvb-buybox *, .pvb-phone *") ?? [])].find((element) => element.shadowRoot)?.shadowRoot;
    const root = (frame?.contentDocument ?? shadow)?.querySelector(".elx-bd");
    if (!root) return;
    const found = new Map<string, number>();
    root.querySelectorAll("*").forEach((element) => {
      const name = bundlePartClass(element);
      if (name) found.set(name, (found.get(name) ?? 0) + 1);
    });
    // The colours Whole bundle edits (text, background, cards, picked card, lines, accent).
    if (owned.current.layout !== layoutNow.current) owned.current = { layout: layoutNow.current, owners: {} };
    owned.current.owners = stickyOwners(
      owned.current.owners,
      varOwners(root as HTMLElement, bundlePartClass, ["--elx-text", "--elx-bg", "--elx-card", "--elx-sel", "--elx-line", "--elx-accent", "--elx-r"]),
      new Set(found.keys()),
    );
    const movedOf = (name: string) => Object.values(owned.current.owners).filter((owner) => owner.part === name)
      // The picked-card colour sits beside the card's own Background (that one is the unpicked card).
      .map(({ name: variable, key }) => ({ name: variable, key, ...(variable === "--elx-sel" ? { extra: true } : {}) }));
    const next = [...found].map(([name, count]) => {
      const moved = movedOf(name);
      return { selector: `.${name}`, ...bundlePartInfo(`.${name}`), count, ...(moved.length ? { moved } : {}) };
    });
    setParts((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  };
  useEffect(() => {
    const run = () => {
      previewRoots().forEach(prepare);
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
  }, [liveCss, picking, part, hoverPart, device, stage, tab]);

  // ---- Custom CSS: its own studio page in an App Bridge max modal (like sections and the cart) ----
  const pendingCss = useRef(false);
  const showCss = () => {
    const modal = document.getElementById("bundle-css-studio") as (HTMLElement & { src?: string; show?: () => Promise<void> }) | null;
    if (!modal) return;
    modal.src = `/app/bundle-css/${data.bundle.id}?product=${encodeURIComponent(shownProduct)}&v=${Date.now()}`;
    if (modal.show) void modal.show();
    else void shopify.modal.show("bundle-css-studio");
  };
  // Unsaved changes are saved first (the studio works on the saved draft).
  const openCss = () => {
    if (dirty) {
      pendingCss.current = true;
      submit("save");
    } else showCss();
  };
  useEffect(() => {
    if (fetcher.state !== "idle" || !pendingCss.current) return;
    pendingCss.current = false;
    if (fetcher.data?.ok) showCss();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);
  useEffect(() => {
    const modal = document.getElementById("bundle-css-studio") as (HTMLElement & { hide?: () => Promise<void> }) | null;
    const onDone = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== "elx:bundle-css-done") return;
      void modal?.hide?.();
      const css = event.data.css as string | null;
      if (css === null) return;
      // The studio saved it into the draft: the editor takes it as saved.
      const next: Bundle = { ...history.value, design: { ...history.value.design, customCss: css.trim() ? css : undefined } };
      history.set(next, "design:css");
      setSaved(next);
      setGuideLine((last) => bundleLine("design:css", last));
    };
    window.addEventListener("message", onDone);
    return () => window.removeEventListener("message", onDone);
  }, [history]);

  /** Opens "Check what shoppers pay" (fresh each time). */
  const openSim = () => {
    setSimOpen((n) => n + 1);
    window.setTimeout(() => simModal.current?.showOverlay(), 0);
  };

  const collectionIdsOf = bundle.target.mode === "collections" ? bundle.target.collectionIds : null;
  const inTarget = useMemo(() => collectionIdsOf?.flatMap((id) => data.inCollections[id] ?? []), [collectionIdsOf, data.inCollections]);
  // Other live bundles on the same products: a product page shows only one of them.
  const overlaps = useMemo(() => {
    const mine = bundleReach(bundle, inTarget);
    return data.others.flatMap((other) => {
      const shared = sharedProducts(mine, other);
      if (!shared.length) return [];
      const names = shared === "all" ? [] : shared.map((id) => byId[id]?.title).filter(Boolean);
      const what = shared === "all" ? "All products are" : names.length === 1 && shared.length === 1 ? `${names[0]} is` : names.length ? `${names[0]} and ${shared.length - 1} more are` : `${shared.length} products are`;
      return [{ id: other.id, name: other.name, what }];
    });
  }, [bundle, byId, data.others, inTarget]);

  const statusInfo = STATUS[status] ?? STATUS.draft;
  // The proven template it started from: its best result as a chip (like a section's "Won N tests").
  const proven = useMemo(() => {
    const template = bundle.template ? bundleTemplate(bundle.template) : undefined;
    const headline = template?.group === "proven" ? provenHeadline(template) : null;
    if (!headline) return null;
    return { line: template!.proven!.join("\n"), short: `Proven layout · ${headline}` };
  }, [bundle.template]);

  return (
    <s-page heading={bundle.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/bundles">
        Bundles
      </s-link>

      <ui-save-bar id={SAVE_BAR_ID}>
        <button {...({ variant: "primary" } as object)} onClick={() => submit("save")} disabled={busy || undefined}>
          Save
        </button>
        <button onClick={() => history.reset(saved)} disabled={busy || undefined}>
          Discard
        </button>
      </ui-save-bar>

      <CatalogContext.Provider value={catalog}>
        <div className={`pve pvb${dragging ? " is-dragging" : ""}`} style={{ ["--pve-split" as string]: `${split}%`, ["--pve-top" as string]: `${headerHeight + 12}px` }}>
          {/* Same layout as the section editor ("Tidy two columns"): name + one quiet meta line | one row of actions. */}
          <header className="pve-head pve-top" ref={header}>
            <div className="pve-head__main">
              <div className="pve-head__name">
                <PolarisField label="Bundle name (only you see it)" hideLabel value={bundle.name} maxLength={80} onValue={(name) => history.set({ ...bundle, name }, "name")} />
              </div>
              <div className="pve-head__meta">
                <span>{KIND_INFO[bundle.kind].label}</span>
                {proven && (
                  <span className="pvb-badgewrap" title={proven.line}>
                    <s-badge tone="success" icon="reward">
                      {proven.short}
                    </s-badge>
                  </span>
                )}
                <s-badge tone={statusInfo.tone}>{live && changedSinceLive ? `${statusInfo.label} · changes not published` : statusInfo.label}</s-badge>
                <span className="pve-head__id">
                  ID <CopyCode code={data.bundle.code} />
                </span>
              </div>
            </div>
            <div className="pve-top__actions">
              <s-button variant="tertiary" icon="undo" onClick={history.undo} disabled={!history.canUndo || undefined} accessibilityLabel="Undo" interestFor="pvb-undo-tip" />
              <s-button variant="tertiary" icon="redo" onClick={history.redo} disabled={!history.canRedo || undefined} accessibilityLabel="Redo" interestFor="pvb-redo-tip" />
              <span className={`pve-cssbtn${bundle.design.customCss?.trim() ? " is-used" : ""}`}>
                <s-button
                  icon="code"
                  onClick={openCss}
                  interestFor="pvb-css-tip"
                  accessibilityLabel={`Custom CSS: opens the CSS studio${bundle.design.customCss?.trim() ? " (this bundle has custom CSS)" : ""}`}
                >
                  Custom CSS
                </s-button>
              </span>
              <span className="pve-top__sep" aria-hidden="true" />
              {dirty && <span className="pve-top__dirty">Unsaved</span>}
              {dirty && (
                <s-button variant="tertiary" disabled={busy || undefined} commandFor="bundle-discard" command="--show">
                  Discard
                </s-button>
              )}
              {live ? (
                <s-button icon="pause-circle" onClick={() => submit("pause")} loading={pendingIntent === "pause" || undefined} disabled={busy || undefined}>
                  Pause
                </s-button>
              ) : (
                status === "paused" &&
                data.published && (
                  <s-button icon="play-circle" onClick={() => submit("activate")} loading={pendingIntent === "activate" || undefined} disabled={busy || undefined}>
                    Activate
                  </s-button>
                )
              )}
              <s-button onClick={() => submit("save")} disabled={!dirty || busy || undefined} loading={pendingIntent === "save" || undefined} accessibilityLabel="Save (⌘S)">
                Save
              </s-button>
              <s-button
                variant="primary"
                onClick={() => {
                  if (problems.length) shopify.toast.show(problems[0], { isError: true });
                  else submit("publish");
                }}
                disabled={(live && !changedSinceLive && !dirty) || busy || undefined}
                loading={pendingIntent === "publish" || undefined}
              >
                {live ? "Publish changes" : "Publish"}
              </s-button>
            </div>
            {/* Outside the button row, or an open tooltip moves the buttons (hover shake). */}
            <span className="pv-tips">
              <s-tooltip id="pvb-undo-tip">Undo</s-tooltip>
              <s-tooltip id="pvb-redo-tip">Redo</s-tooltip>
              <s-tooltip id="pvb-css-tip">{bundle.design.customCss?.trim() ? "This bundle has custom CSS. Open the CSS studio to edit it." : "Open the CSS studio to add your own CSS."}</s-tooltip>
            </span>
          </header>

          <div className="pve-body" ref={body}>
            <div className="pve-settings pve-panel">
              <s-section padding="none" accessibilityLabel="Bundle settings">
              <EditorTabs
                plain
                label="Editor"
                value={tab}
                onValue={(next) => setTab(next as Tab)}
                tabs={[
                  { value: "offer", icon: "discount", label: "Offer", hint: "What shoppers get: packs, deals, gifts and add-ons." },
                  { value: "design", icon: "paint-brush-flat", label: "Design", hint: "How it looks: layout, prices, button, colours and every part. Switch the preview to Select to click a part." },
                  { value: "rules", icon: "settings", label: "Rules", hint: "Which products it shows on, when it runs, how the discount combines, and what shoppers pay." },
                  { value: "translations", icon: "language", label: "Translations", hint: "The bundle's words in your store's other languages." },
                  { value: "test", icon: "chart-vertical", label: "A/B test", hint: "Try a second version against this one and see which sells more." },
                  { value: "analytics", icon: "chart-line", label: "Analytics", hint: "Views, adds, orders and revenue from this bundle." },
                ]}
              />
              <div className="pve-panel__body">
              {(tab === "offer" || tab === "design" || tab === "rules") && <WatchRow id="bundle-design" text="Packs, looks and what shoppers pay, step by step." />}
              <PlanNote allows={(limits) => limits.liveBundles > 0} heading={(name) => `Live bundles start on ${name}`}>
                Build and preview any bundle here and save it. To sell it on your store with the discount at checkout, upgrade.
              </PlanNote>

              {editing !== "main" && (tab === "offer" || tab === "design") && (
                <s-banner tone="info">
                  Editing {test.variants.find((variant) => variant.id === editing)?.name ?? "a variant"}: changes to tiers, deals, words and design apply to this variant only.{" "}
                  <s-link onClick={() => setTab("test")}>Done, back to the A/B test</s-link>
                </s-banner>
              )}
              {problems.length > 0 && tab !== "test" && tab !== "analytics" && (
                <s-banner tone="warning" heading="Before you publish">
                  <ul className="pvb-proof">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </s-banner>
              )}

              {overlaps.length > 0 && (tab === "offer" || tab === "rules") && (
                <s-banner tone="warning" heading="Another active bundle has the same products">
                  <s-stack gap="small-200">
                    {overlaps.map((other) => (
                      <s-text key={other.id}>
                        {other.what} also in <s-link href={`/app/bundles/${other.id}`}>{other.name}</s-link>.
                      </s-text>
                    ))}
                    <s-text>
                      A product page shows one bundle: the last one published. At checkout both discounts can count, and shoppers get the better one, even if its offer
                      wasn&apos;t on the page. Pause the other bundle, or turn on “Only through the bundle” (Rules) in both. To choose per page, paste a bundle ID in the ELX
                      Bundle block.
                    </s-text>
                  </s-stack>
                </s-banner>
              )}
              {tab === "offer" && <OfferTab bundle={view} change={change} onRules={() => setTab("rules")} />}
              {tab === "design" && (
                <DesignTab
                  bundle={view}
                  change={change}
                  parts={parts}
                  part={part}
                  onPart={setPart}
                  onHoverPart={setHoverPart}
                  device={device}
                  onDevice={setDevice}
                  onScope={setDesignScope}
                  onOpenCss={openCss}
                  thumb={(layout) => (
                    <BundlePreview
                      bundle={{ ...LAYOUT_SAMPLE, design: { ...LAYOUT_SAMPLE.design, layout } }}
                      code="LAYOUT"
                      catalog={Object.values(byId)}
                      productId={shownProduct}
                      device="desktop"
                      moneyFormat={data.pool.moneyFormat}
                      currency={currency}
                      lazy
                      label={`${layout} layout`}
                    />
                  )}
                />
              )}
              {tab === "rules" && (
                <RulesTab
                  onCheck={openSim}
                  bundle={bundle}
                  change={(next, key) => history.set(next, key)}
                  collections={collections}
                  onCollections={(found) => setCollections((current) => ({ ...current, ...Object.fromEntries(found.map((one) => [one.id, one.title])) }))}
                  blockUrl={data.blockUrl}
                />
              )}
              {tab === "translations" && (
                <TranslationsTab
                  bundle={bundle}
                  change={(next, key) => {
                    setGuideLine((last) => bundleLine(key, last));
                    history.set(next, key);
                  }} languages={data.languages} locale={trLocale} onLocale={setTrLocale} />
              )}
              {tab === "test" && (
                <TestTab
                  bundle={bundle}
                  change={(next, key) => history.set(next, key)}
                  editing={editing}
                  onEdit={(variant) => {
                    setEditing(variant);
                  }}
                  onGo={setTab}
                  onRun={(next) => {
                    history.set(next, "test:run");
                    submit("publish", next);
                  }}
                  busy={busy}
                  problems={problems}
                  live={live}
                  liveTest={live && data.published?.test?.status === "running"}
                  bundleId={data.bundle.id}
                  hasResults={Boolean(data.published?.test?.startedAt && data.published.test.status !== "off")}
                />
              )}
              {tab === "analytics" && (
                <AnalyticsTab bundleId={data.bundle.id} stats={stats} failed={Boolean(statsError)} format={format} published={Boolean(data.published)} />
              )}
              </div>
              </s-section>
            </div>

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
                  onValue={(next) => setDevice(next as Device)}
                  options={[
                    { value: "desktop", icon: "desktop", title: "Desktop preview" },
                    { value: "phone", icon: "mobile", title: "Mobile preview" },
                  ].filter(
                    (option) =>
                      tab !== "design" || designScope === "all" || option.value === (designScope === "mobile" ? "phone" : "desktop"),
                  )}
                />
                <Segmented
                  toolbar
                  label="Preview mode"
                  value={picking ? "select" : "preview"}
                  onValue={(next) => setPicking(next === "select")}
                  options={[
                    { value: "preview", title: "Preview: use it like a shopper", label: "Preview" },
                    { value: "select", title: "Select: click any part of the bundle to style it", label: "Select" },
                  ]}
                />
                <span className="pve-bar__gap" />
                  <PreviewLanguageSelect languages={data.languages} shown={previewLang.shown} onPick={previewLang.pick} />
                  <span title={shownTitle || undefined}>
                    {/* Shopify's own product picker: any product in the store can be the preview's product page. */}
                    <s-button
                      icon="product"
                      accessibilityLabel={`Preview product: ${shownTitle}. Choose another product`}
                      onClick={async () => {
                        const picked = await pickProducts([], false);
                        const product = picked?.[0];
                        if (!product) return;
                        catalog.add([product]);
                        setPreviewProduct(product.id);
                      }}
                    >
                      {shownTitle.length > 19 ? `${shownTitle.slice(0, 18).trimEnd()}…` : shownTitle || "Choose a product"}
                    </s-button>
                  </span>
                {/* View options under the gear, like the section editor (On a page / Bundle only). */}
                <s-button variant="tertiary" icon="settings" commandFor="pvb-view" accessibilityLabel="View options: on a page or bundle only" interestFor="pvb-view-tip" />
                <span className="pv-tips">
                  <s-tooltip id="pvb-view-tip">View options</s-tooltip>
                </span>
                <s-popover id="pvb-view">
                  <div className="pve-viewpop">
                    <PolarisSelect
                      label="Show the bundle"
                      value={stage}
                      options={[
                        { value: "page", label: "On a page" },
                        { value: "bundle", label: "Bundle only" },
                      ]}
                      onValue={(next) => setStage(next === "bundle" ? "bundle" : "page")}
                    />
                    <s-text color="subdued">Best placement: right above the Add to cart button.</s-text>
                  </div>
                </s-popover>
              </div>
              <PreviewLanguageNote
                languages={data.languages}
                shown={previewLang.shown}
                thing="bundle"
                page={stage === "page"}
                action={tab !== "translations" && <s-button onClick={() => setTab("translations")}>Translate texts</s-button>}
              />
              <div className="pve-preview__view" ref={paneRef}>
                <div className="pv-eguide-wrap" ref={stageRef}>
                  {stage === "page" ? (
                    <StorePagePreview
                      bundle={plain}
                      code={data.bundle.code}
                      catalog={Object.values(byId)}
                      productId={shownProduct}
                      device={device}
                      moneyFormat={data.pool.moneyFormat}
                      currency={currency}
                      locale={previewLocale}
                      highlight={focusPart}
                      title={`${bundle.name} on your product page`}
                      onFrame={relocate}
                    />
                  ) : (
                    <div className={`pvb-stagewrap is-${device}`}>
                      {device === "phone" ? <PhoneMock className="pcg-phone--editor pvb-phone">{frame}</PhoneMock> : <div className="pvb-buybox">{frame}</div>}
                    </div>
                  )}
                  <ElxGuide line={guideLine} spot={spot} idle="Change any setting: I'll tell you what we learned about it in our tests." />
                </div>
              </div>
              <div className="pve-preview__foot">
                <GuideRestore />
                <s-text color="subdued">
                  {editing !== "main"
                    ? `Showing ${test.variants.find((variant) => variant.id === editing)?.name ?? "the variant"}.`
                    : data.pool.isSample
                        ? "Sample products: your store has none yet."
                        : stage === "page"
                          ? "Your store's look and this product. Click it like a shopper: the cart here is a preview cart. Best placement: right above the Add to cart button."
                          : "Click it like a shopper. Add to cart is simulated."}
                </s-text>
              </div>
            </section>
          </div>
        </div>

        <s-modal id="bundle-sim" heading="Check what shoppers pay" size="large" ref={simModal}>
          {simOpen > 0 && (
            <CartSimulator
              key={simOpen}
              bundle={bundle}
              inTarget={inTarget}
              code={data.bundle.code}
              live={live && !changedSinceLive}
              running={simFetcher.state !== "idle"}
              result={
                simFetcher.data
                  ? "discounts" in simFetcher.data
                    ? ({ ok: true, discounts: simFetcher.data.discounts } as SimResult)
                    : ({ ok: false, error: "error" in simFetcher.data ? simFetcher.data.error : "The cart check failed." } as SimResult)
                  : null
              }
              onRun={(lines) =>
                simFetcher.submit(JSON.stringify({ intent: "simulate", bundle: history.value, code: data.bundle.code, lines }), { method: "post", encType: "application/json" })
              }
            />
          )}
          <s-button slot="primary-action" commandFor="bundle-sim" command="--hide">
            Done
          </s-button>
        </s-modal>
      </CatalogContext.Provider>
      <s-modal id="bundle-discard" heading="Discard all unsaved changes?">
        <s-paragraph>The bundle goes back to the version you last saved. Your store is not affected.</s-paragraph>
        <s-button slot="primary-action" variant="primary" tone="critical" commandFor="bundle-discard" command="--hide" onClick={() => history.reset(saved)}>
          Discard changes
        </s-button>
        <s-button slot="secondary-actions" commandFor="bundle-discard" command="--hide">
          Keep editing
        </s-button>
      </s-modal>
      <ui-modal id="bundle-css-studio" variant="max">
        <ui-title-bar title="Custom CSS"></ui-title-bar>
      </ui-modal>
    </s-page>
  );
}

/** Save keeps the editor's own state; stats/simulate never reload. Publish and status changes reload the status. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ json, defaultShouldRevalidate }) => {
  const intent = (json as { intent?: string } | undefined)?.intent;
  if (intent === "save" || intent === "simulate" || intent === "stats") return false;
  return defaultShouldRevalidate;
};
