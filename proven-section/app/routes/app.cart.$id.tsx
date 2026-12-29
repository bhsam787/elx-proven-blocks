import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import {
  embedDeepLink,
  getDrawer,
  otherLiveName,
  publishDrawer,
  renameDrawer,
  saveDraft,
  shopIdOf,
  storeProducts,
  unpublishDrawer,
} from "../services/cart.server";
import { shopLanguages } from "../services/locales.server";
import type { Block, CartDesign } from "../../packages/cart-core/src/types";
import { applyPhoneBlock, applyPhoneView, forDevice, mergeOver, phoneCount, resetPhone } from "../../packages/cart-core/src/phone";
import { blockName, changedSincePublish, locateBlock, stableJson, updateBlock } from "../cart/design";
import { foreignTexts, hasGoal, withGoalToken } from "../../packages/cart-core/src/moneyCheck";
import { useHistory } from "../cart/useHistory";
import { describeChange } from "../cart/guide";
import { PreviewLanguageNote, PreviewLanguageSelect, usePreviewLanguage } from "../components/PreviewLanguage";
import { ElxGuide, GuideRestore, spotBeside, type GuideLine, type GuideSpot } from "../components/ElxGuide";
import { BlockList } from "../cart/BlockList";
import { BlockContent, BlockDesign, HeaderContent, HeaderDesign, NO_DESIGN } from "../cart/BlockForm";
import { DesignTab, DeviceSwitch, SettingsTab } from "../cart/DesignTab";
import { TranslationsTab } from "../cart/TranslationsTab";
import { CartPreview, type PreviewDevice } from "../cart/Preview";
import { PhoneMock, screenColor } from "../components/cart-gallery";
import { FilesContext, HighlightContext } from "../cart/fields";
import { fileScopes } from "../cart/files.server";
import { EditorTabs } from "../components/EditorTabs";
import { PolarisField, PolarisSwitch, Segmented } from "../widgets/polaris";
import { PlanNote } from "../components/Plan";
import { WatchRow } from "../components/WatchVideo";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const id = params.id ?? "";
  const [drawer, liveOther, store, languages] = await Promise.all([
    getDrawer(shopId, id),
    otherLiveName(shopId, id),
    storeProducts(admin, session.shop),
    shopLanguages(admin),
  ]);
  if (!drawer) throw new Response("Not found", { status: 404 });
  return {
    drawer: {
      id: drawer.id,
      name: drawer.name,
      isLive: drawer.isLive,
      publishedAt: drawer.publishedAt,
      updatedAt: drawer.updatedAt,
      changedSincePublish: changedSincePublish(drawer.draft, drawer.published),
    },
    design: drawer.draft,
    liveOther,
    store,
    languages,
    enableUrl: embedDeepLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
    files: fileScopes(session.scope),
  };
};

type Intent = "save" | "publish" | "unpublish" | "rename";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const id = params.id ?? "";
  const body = (await request.json()) as { intent: Intent; design?: unknown; name?: string };
  try {
    switch (body.intent) {
      case "save":
        if (!(await saveDraft(shopId, id, body.design))) return { ok: false as const, intent: body.intent, error: "This drawer no longer exists." };
        return { ok: true as const, intent: body.intent };
      case "publish": {
        const result = await publishDrawer(admin, shopId, id, body.design);
        if (!result.ok) return { ok: false as const, intent: body.intent, error: result.error };
        return { ok: true as const, intent: body.intent, warnSize: result.warnSize };
      }
      case "unpublish":
        await unpublishDrawer(admin, shopId, id);
        return { ok: true as const, intent: body.intent };
      case "rename": {
        const name = await renameDrawer(shopId, id, body.name ?? "");
        return name ? { ok: true as const, intent: body.intent, name } : { ok: false as const, intent: body.intent, error: "Enter a name." };
      }
    }
  } catch (error) {
    console.error(`Cart drawer ${body.intent} failed for ${session.shop}`, error);
    return {
      ok: false as const,
      intent: body.intent,
      error: body.intent === "publish" ? "Saved, but your store couldn't be updated yet. Publish again in a moment." : "Something went wrong. Please try again.",
    };
  }
  return { ok: false as const, intent: body.intent, error: "Unknown action" };
};

const SAVE_BAR_ID = "cart-save-bar";
const SPLIT_KEY = "elx:cart-split";
const SPLIT_DEFAULT = 46;
const clampSplit = (value: number) => Math.max(30, Math.min(66, value));

type MaxModal = HTMLElement & { src?: string; show?: () => Promise<void>; hide?: () => Promise<void> };
const maxModal = (id: string) => document.getElementById(id) as MaxModal | null;
/** Opens an App Bridge max modal on `src` (fresh `v`: always the latest saved draft). */
function showMaxModal(id: string, src: string) {
  const modal = maxModal(id);
  if (!modal) return;
  modal.src = `${src}${src.includes("?") ? "&" : "?"}v=${Date.now()}`;
  if (modal.show) void modal.show();
  else void shopify.modal.show(id);
}

type Tab = "blocks" | "design" | "translations" | "settings";
type Popup = { kind: "customize" | "design"; id: string } | null;

/** A Polaris modal with a settings column and the drawer preview beside it (Chopi's DesignWorkspace). */
function Workspace({ children, preview }: { children: ReactNode; preview: ReactNode }) {
  return (
    <div className="pvc-ws">
      <div className="pvc-ws__settings">{children}</div>
      <aside className="pvc-ws__preview" aria-label="Live preview">
        {preview}
      </aside>
    </div>
  );
}

/** A fresh editor per drawer: React Router reuses the component when only the id changes, so all state kept the previous one's values. */
export default function CartEditorRoute() {
  const data = useLoaderData<typeof loader>();
  return <CartEditor key={data.drawer.id} />;
}

function CartEditor() {
  const data = useLoaderData<typeof loader>();
  const history = useHistory<CartDesign>(data.design);
  const design = history.value;
  const [savedDesign, setSavedDesign] = useState<CartDesign>(data.design);
  const [name, setName] = useState(data.drawer.name);
  const [nameDraft, setNameDraft] = useState(data.drawer.name);
  const [isLive, setIsLive] = useState(data.drawer.isLive);
  const [liveDesign, setLiveDesign] = useState<CartDesign | null>(data.drawer.isLive && !data.drawer.changedSincePublish ? data.design : null);
  const [tab, setTab] = useState<Tab>("blocks");
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const [empty, setEmpty] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const [trLocale, setTrLocale] = useState(data.languages.find((language) => !language.primary)?.locale ?? "");
  const fetcher = useFetcher<typeof action>();
  const revalidator = useRevalidator();
  const [searchParams, setSearchParams] = useSearchParams();
  const popupModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const renameModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const replaceModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const pendingOpen = useRef<{ kind: "canvas"; id: string } | { kind: "css" } | null>(null);
  const reloadFromServer = useRef(false);
  const submitted = useRef<CartDesign | null>(null);

  const dirty = design !== savedDesign && stableJson(design) !== stableJson(savedDesign);
  const busy = fetcher.state !== "idle";
  const pendingIntent = busy ? (fetcher.json as { intent?: Intent } | undefined)?.intent : undefined;
  // Always the merchant's own products (the demo cart only when the store has none).
  const products = data.store.products.length ? data.store.products : null;
  const currency = data.store.currency || "USD";
  const changedSinceLive = isLive && liveDesign !== null ? stableJson(liveDesign) !== stableJson(design) : isLive;

  // ELX flies beside the block that changed and says what changed.
  const [guideLine, setGuideLine] = useState<GuideLine | null>(null);
  const [guideTarget, setGuideTarget] = useState<string | null>(null);
  const [spot, setSpot] = useState<GuideSpot | null>(null);
  const guideWrap = useRef<HTMLDivElement>(null);
  const guideId = useRef(0);
  const lastGuide = useRef<{ key?: string; target: string } | null>(null);
  const change = useCallback(
    (next: CartDesign, key?: string) => {
      const said = describeChange(history.value, next);
      history.set(next, key);
      if (!said) return;
      // The same field typed again updates the bubble in place.
      const same = key && lastGuide.current?.key === key && lastGuide.current.target === said.target;
      if (!same) guideId.current += 1;
      lastGuide.current = { key, target: said.target };
      setGuideLine({ id: guideId.current, ...said.line });
      setGuideTarget(said.target);
    },
    [history],
  );

  const submit = useCallback(
    (intent: Intent, extra: Record<string, unknown> = {}) => {
      submitted.current = intent === "save" || intent === "publish" ? history.value : null;
      fetcher.submit(JSON.stringify({ intent, design: intent === "save" || intent === "publish" ? history.value : undefined, ...extra }), {
        method: "post",
        encType: "application/json",
      });
    },
    [fetcher, history.value],
  );

  // Save Bar on unsaved changes.
  useEffect(() => {
    if (dirty) void shopify.saveBar.show(SAVE_BAR_ID);
    else void shopify.saveBar.hide(SAVE_BAR_ID);
  }, [dirty]);
  useEffect(() => () => void shopify.saveBar.hide(SAVE_BAR_ID), []);

  // Where ELX sits: beside the changed block in the preview (it follows layout moves).
  useEffect(() => {
    const locate = () => {
      // In a popup ELX has its own strip above the preview (it never covers the drawer there).
      if (popup) return;
      const wrap = guideWrap.current;
      const root = wrap?.querySelector(".pvc-frame__host")?.shadowRoot;
      if (!wrap || !root) return;
      const target = guideTarget ?? "drawer";
      const selector =
        target === "footer" ? ".elx-footer" : target === "drawer" ? ".elx-drawer" : `[data-elx-block="${target.replace(/["\\]/g, "")}"]`;
      const element = root.querySelector<HTMLElement>(selector) ?? root.querySelector<HTMLElement>(".elx-drawer");
      if (!element) return;
      const base = wrap.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      const rect = { left: box.left - base.left, top: box.top - base.top, right: box.right - base.left, bottom: box.bottom - base.top };
      // Keep inside the visible part of the drawer's scroll area.
      rect.top = Math.max(0, Math.min(rect.top, base.height - 80));
      rect.bottom = Math.max(rect.top + 40, Math.min(rect.bottom, base.height));
      const next = spotBeside(rect, base.width, base.height);
      setSpot((current) =>
        current && Math.abs(current.x - next.x) < 2 && Math.abs(current.y - next.y) < 2 && current.side === next.side ? current : next,
      );
    };
    const timers = [60, 400, 900].map((ms) => window.setTimeout(locate, ms));
    const tick = window.setInterval(locate, 1200);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(tick);
    };
  }, [guideTarget, guideLine, device, empty, popup]);

  const showCanvas = useCallback((blockId: string) => showMaxModal("cart-canvas", `/app/cart-canvas/${data.drawer.id}/${blockId}`), [data.drawer.id]);
  const showCss = useCallback(() => showMaxModal("cart-css", `/app/cart-css/${data.drawer.id}`), [data.drawer.id]);

  // Results of save / publish / rename.
  const handled = useRef<unknown>(null);
  useEffect(() => {
    const result = fetcher.data;
    if (!result || fetcher.state !== "idle" || handled.current === result) return;
    handled.current = result;
    if (!result.ok) {
      pendingOpen.current = null;
      shopify.toast.show(result.error, { isError: true });
      return;
    }
    if (result.intent === "rename" && "name" in result && result.name) {
      setName(result.name);
      shopify.toast.show("Drawer renamed");
      return;
    }
    if (result.intent === "unpublish") {
      setIsLive(false);
      setLiveDesign(null);
      shopify.toast.show("Drawer unpublished. Your theme's cart shows again.");
      return;
    }
    if (submitted.current) setSavedDesign(submitted.current);
    if (result.intent === "publish") {
      setIsLive(true);
      setLiveDesign(submitted.current);
    }
    const next = pendingOpen.current;
    pendingOpen.current = null;
    if (next?.kind === "canvas") return showCanvas(next.id);
    if (next?.kind === "css") return showCss();
    shopify.toast.show(result.intent === "publish" ? "Drawer published. It's live on your store." : "Drawer saved");
    if ("warnSize" in result && result.warnSize)
      shopify.toast.show("This drawer is close to Shopify's 128 KB limit. Remove some blocks, translations or custom CSS.", { isError: true });
  }, [fetcher.data, fetcher.state, showCanvas, showCss]);

  const foreign = useMemo(() => foreignTexts(design, currency), [design, currency]);
  /** The drawer's first canvas section: "Edit canvas" opens the canvas editor there (it shows all of them). */
  const firstCanvas = [...design.body, ...design.footer, ...(design.empty ?? [])].find((block) => block.type === "canvas")?.id;
  const openCanvas = (blockId: string) => {
    popupModal.current?.hideOverlay();
    if (dirty) {
      pendingOpen.current = { kind: "canvas", id: blockId };
      submit("save");
    } else showCanvas(blockId);
  };
  const openCss = () => {
    if (dirty) {
      pendingOpen.current = { kind: "css" };
      submit("save");
    } else showCss();
  };
  const publish = () => {
    if (data.liveOther && !isLive) replaceModal.current?.showOverlay();
    else submit("publish");
  };

  // "Start on canvas" lands here with ?canvas=<blockId>; "?new=1" after a template.
  useEffect(() => {
    const canvasId = searchParams.get("canvas");
    const isNew = searchParams.get("new");
    if (!canvasId && !isNew) return;
    setSearchParams(
      (params) => {
        params.delete("canvas");
        params.delete("new");
        return params;
      },
      { replace: true },
    );
    if (canvasId) showCanvas(canvasId);
    else shopify.toast.show("Drawer created. Make it yours, then publish.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The canvas editor and CSS studio save to the database: reload when one closes.
  useEffect(() => {
    const canvas = maxModal("cart-canvas");
    const css = maxModal("cart-css");
    const onDone = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const type = event.data?.type;
      if (type === "elx:cart-canvas-done") void canvas?.hide?.();
      if (type === "elx:cart-css-done" || type === "elx:css-done") void css?.hide?.();
    };
    const onHide = () => {
      reloadFromServer.current = true;
      revalidator.revalidate();
    };
    window.addEventListener("message", onDone);
    canvas?.addEventListener("hide", onHide);
    css?.addEventListener("hide", onHide);
    return () => {
      window.removeEventListener("message", onDone);
      canvas?.removeEventListener("hide", onHide);
      css?.removeEventListener("hide", onHide);
    };
  }, [revalidator]);
  useEffect(() => {
    if (!reloadFromServer.current) return;
    reloadFromServer.current = false;
    history.reset(data.design);
    setSavedDesign(data.design);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.design]);

  // ⌘Z / ⇧⌘Z (not while typing: the field undoes itself), ⌘S saves.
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

  // ---- Popups (Customize / Design of one block or the header) ----
  const openPopup = (kind: "customize" | "design", id: string) => {
    if (id === "drawer") {
      setTab("design");
      return;
    }
    const target = id === "header" ? undefined : locateBlock(design, id)?.block;
    setPopup({ kind: target && NO_DESIGN.has(target.type) ? "customize" : kind, id });
    setSelected(id);
    // The modal mounts its content first, then opens.
    window.setTimeout(() => popupModal.current?.showOverlay(), 0);
  };
  const popupBlock: Block | undefined = popup && popup.id !== "header" ? locateBlock(design, popup.id)?.block : undefined;
  const popupTitle = popup
    ? `${popup.kind === "customize" ? "Customize" : "Design"} · ${popup.id === "header" ? "Header" : popupBlock ? blockName(popupBlock) : "Block"}`
    : "Block";
  const setPopupBlock = (next: Block) => popup && change(updateBlock(design, popup.id, () => next), `${popup.kind}:${popup.id}`);

  const translate = (locale: string, key: string, value: string) =>
    change(
      {
        ...design,
        translations: {
          ...(design.translations ?? {}),
          [locale]: { ...(design.translations?.[locale] ?? {}), [key]: value },
        },
      },
      `tr:${locale}:${key}`,
    );

  const previewLang = usePreviewLanguage({
    languages: data.languages,
    editing: tab === "translations" ? "translation" : tab === "blocks" ? "main" : null,
    locale: trLocale,
    onLocale: setTrLocale,
    edited: design,
  });
  const previewLocale = previewLang.shown || undefined;
  const highlight = hovered;
  const preview = (fit: "pane" | "card", extra: { selected?: string | null; device?: PreviewDevice } = {}) => {
    const shown = extra.device ?? (fit === "card" ? "phone" : device);
    const frame = previewFrame(fit, extra);
    // Phones get the same phone mock as the template gallery (status bar, island, bezel).
    return fit === "pane" && shown === "phone" ? (
      <PhoneMock className="pcg-phone--editor" screen={screenColor(design)}>
        {frame}
      </PhoneMock>
    ) : (
      frame
    );
  };
  const previewFrame = (fit: "pane" | "card", extra: { selected?: string | null; device?: PreviewDevice } = {}) => (
    <CartPreview
      design={design}
      products={products}
      currency={currency}
      moneyFormat={data.store.moneyFormat}
      device={extra.device ?? (fit === "card" ? "phone" : device)}
      empty={empty || (popupBlock ? locateBlock(design, popupBlock.id)?.zone === "empty" : false)}
      locale={previewLocale}
      title={`${name} preview`}
      highlight={highlight}
      selected={extra.selected ?? selected}
      selecting={fit === "pane" && selecting}
      onSelect={({ blockId, zone }) => {
        setSelecting(false);
        setTab("blocks");
        if (zone === "header") openPopup("customize", "header");
        else if (!blockId) openPopup("design", "drawer");
        else if (locateBlock(design, blockId)?.block.type === "canvas") openCanvas(blockId);
        else openPopup("customize", blockId);
      }}
    />
  );

  const headerRow = (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={`pvc-row is-fixed${selected === "header" ? " is-selected" : ""}`} onMouseEnter={() => setHovered("header")} onMouseLeave={() => setHovered(null)}>
      <span className="pvc-row__icon" aria-hidden="true">
        <s-icon type="layout-header" color="subdued" />
      </span>
      <span className="pvc-row__text">
        <s-text type="strong">Header</s-text>
        <span className="pvc-row__sum">{design.header.title}</span>
      </span>
      <span className="pvc-row__tools">
        <s-button icon="edit" onClick={() => openPopup("customize", "header")} accessibilityLabel="Customize the header">
          Customize
        </s-button>
        <s-button icon="paint-brush-flat" onClick={() => openPopup("design", "header")} accessibilityLabel="Design the header">
          Design
        </s-button>
      </span>
    </div>
  );

  const statusBadge = isLive ? (
    changedSinceLive ? (
      <s-badge tone="caution">Live · changes not published</s-badge>
    ) : (
      <s-badge tone="success">Live</s-badge>
    )
  ) : (
    <s-badge>Draft</s-badge>
  );

  /** What publishing would refuse to go live without (same rules as checkPublish). */
  const missing = useMemo(() => {
    const shown = [...design.body, ...design.footer].filter((block) => !block.hidden);
    const list: string[] = [];
    if (!shown.some((block) => block.type === "items")) list.push("Cart items");
    if (!shown.some((block) => block.type === "checkout" || (block.type === "button" && block.action === "checkout"))) list.push("a Checkout button");
    return list;
  }, [design]);

  return (
    <s-page heading={name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/cart">
        Cart drawer
      </s-link>

      <ui-save-bar id={SAVE_BAR_ID}>
        <button variant="primary" onClick={() => submit("save")} disabled={busy || undefined}>
          Save
        </button>
        <button onClick={() => history.reset(savedDesign)} disabled={busy || undefined}>
          Discard
        </button>
      </ui-save-bar>

      <FilesContext.Provider value={data.files}>
      <HighlightContext.Provider value={setHovered}>
        <div
          className={`pve pvc${dragging ? " is-dragging" : ""}`}
          style={{ ["--pve-split" as string]: `${split}%`, ["--pve-top" as string]: `${headerHeight + 12}px` }}
        >
          {/* Same layout as the section editor ("Tidy two columns"): name + one quiet meta line | one row of actions. */}
          <header className="pve-head pve-top" ref={header}>
            <div className="pve-head__main">
              <div className="pve-head__name pvc-name">
                <s-heading>{name}</s-heading>
                <s-button
                  variant="tertiary"
                  icon="edit"
                  accessibilityLabel="Rename drawer"
                  onClick={() => {
                    setNameDraft(name);
                    renameModal.current?.showOverlay();
                  }}
                />
              </div>
              <div className="pve-head__meta">
                <span>Cart drawer</span>
                {statusBadge}
              </div>
            </div>
            <div className="pve-top__actions">
              <s-button variant="tertiary" icon="undo" onClick={history.undo} disabled={!history.canUndo || undefined} accessibilityLabel="Undo" interestFor="pvc-undo-tip" />
              <s-button variant="tertiary" icon="redo" onClick={history.redo} disabled={!history.canRedo || undefined} accessibilityLabel="Redo" interestFor="pvc-redo-tip" />
              <s-button icon="layout-block" onClick={() => openCanvas(firstCanvas ?? "new")}>
                {firstCanvas ? "Edit canvas" : "Edit with canvas"}
              </s-button>
              <span className={`pve-cssbtn${design.customCss?.trim() ? " is-used" : ""}`}>
                <s-button
                  icon="code"
                  onClick={openCss}
                  interestFor="pvc-css-tip"
                  accessibilityLabel={`Custom CSS: opens the CSS studio${design.customCss?.trim() ? " (this drawer has custom CSS)" : ""}`}
                >
                  Custom CSS
                </s-button>
              </span>
              <span className="pve-top__sep" aria-hidden="true" />
              {dirty && <span className="pve-top__dirty">Unsaved</span>}
              {dirty && (
                <s-button variant="tertiary" disabled={busy || undefined} commandFor="cart-discard" command="--show">
                  Discard
                </s-button>
              )}
              {isLive && (
                <s-button onClick={() => submit("unpublish")} loading={pendingIntent === "unpublish" || undefined} disabled={busy || undefined}>
                  Unpublish
                </s-button>
              )}
              <s-button onClick={() => submit("save")} disabled={!dirty || busy || undefined} loading={pendingIntent === "save" || undefined} accessibilityLabel="Save (⌘S)">
                Save
              </s-button>
              <s-button
                variant="primary"
                onClick={publish}
                disabled={(isLive && !changedSinceLive) || busy || undefined}
                loading={pendingIntent === "publish" || undefined}
              >
                {isLive ? "Publish changes" : "Publish"}
              </s-button>
            </div>
            {/* Outside the button row, or an open tooltip moves the buttons (hover shake). */}
            <span className="pv-tips">
              <s-tooltip id="pvc-undo-tip">Undo</s-tooltip>
              <s-tooltip id="pvc-redo-tip">Redo</s-tooltip>
              <s-tooltip id="pvc-css-tip">{design.customCss?.trim() ? "This drawer has custom CSS. Open the CSS studio to edit it." : "Open the CSS studio to add your own CSS."}</s-tooltip>
            </span>
          </header>

          <div className="pve-body" ref={body}>
            <div className="pve-settings pve-panel">
              <s-section padding="none" accessibilityLabel="Drawer settings">
              <EditorTabs
                plain
                label="Editor"
                value={tab}
                onValue={(next) => setTab(next as Tab)}
                tabs={[
                  { value: "blocks", icon: "layout-block", label: "Blocks", hint: "What's in the drawer: rewards, cart items, upsells, totals and checkout. Drag to reorder, click one to edit it." },
                  { value: "design", icon: "paint-brush-flat", label: "Design", hint: "How it looks: colours, fonts, spacing and the header, for desktop and phones." },
                  { value: "translations", icon: "language", label: "Translations", hint: "The drawer's texts in your store's other languages." },
                  { value: "settings", icon: "settings", label: "Settings", hint: "Where it opens from, its width, the overlay and what happens after add to cart." },
                ]}
              />
              <div className="pve-panel__body">
              <WatchRow id="cart-design" text="Rewards, blocks and colors, step by step." />
              <PlanNote allows={(limits) => limits.cartDrawer} heading={(name) => `A live cart drawer starts on ${name}`}>
                Design and preview your drawer here and save it. To use it on your store instead of your theme&apos;s cart, upgrade.
              </PlanNote>

              {foreign.length > 0 && (
                <s-banner tone="warning" heading={`Prices in another currency (your store sells in ${currency})`}>
                  <s-stack gap="small-200">
                    <s-text>
                      {foreign
                        .slice(0, 4)
                        .map((text) => `${text.label}${text.locale ? ` (${text.locale})` : ""}: “${text.amounts.join(", ")}”`)
                        .join(" · ")}
                      {foreign.length > 4 ? ` · and ${foreign.length - 4} more` : ""}
                    </s-text>
                    {hasGoal(design) ? (
                      <div>
                        <s-button onClick={() => change(withGoalToken(design, currency))}>Use my free-shipping goal instead</s-button>
                      </div>
                    ) : (
                      <s-text>Change them in the block&apos;s text.</s-text>
                    )}
                  </s-stack>
                </s-banner>
              )}
              {tab === "blocks" && (
                <BlockList
                  design={design}
                  change={change}
                  selected={selected}
                  onHover={setHovered}
                  onCustomize={(id) => openPopup("customize", id)}
                  onDesign={(id) => openPopup("design", id)}
                  onCanvas={openCanvas}
                  onAdded={setSelected}
                  store={{ products, currency, moneyFormat: data.store.moneyFormat }}
                  header={
                    <s-section heading="Header">
                      <s-stack gap="small-200">
                        {headerRow}
                        {missing.length > 0 && (
                          <s-banner tone={isLive ? "warning" : "info"}>
                            {`Before you publish, add ${missing.join(" and ")} with “Add block” below.`}
                          </s-banner>
                        )}
                      </s-stack>
                    </s-section>
                  }
                />
              )}
              {tab === "design" && <DesignTab design={design} change={change} device={device} onDevice={setDevice} />}
              {tab === "translations" && (
                <TranslationsTab design={design} languages={data.languages} locale={trLocale} onLocale={setTrLocale} onTranslate={translate} />
              )}
              {tab === "settings" && (
                <>
                  <SettingsTab design={design} change={change} />
                  <s-section heading="App embed">
                    <s-stack gap="small-200">
                      <s-paragraph color="subdued">
                        The drawer shows on your store once “ELX Cart Drawer” is on in your theme&apos;s App embeds and a drawer is published.
                      </s-paragraph>
                      <div>
                        <s-button href={data.enableUrl} target="_blank" icon="external">
                          Open App embeds
                        </s-button>
                      </div>
                    </s-stack>
                  </s-section>
                </>
              )}
              </div>
              </s-section>
            </div>

            {/* A focusable separator is an interactive ARIA widget (keyboard resize). */}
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
                  onValue={(next) => setDevice(next as PreviewDevice)}
                  options={[
                    { value: "desktop", icon: "desktop", title: "Desktop preview" },
                    { value: "phone", icon: "mobile", title: "Phone preview" },
                  ]}
                />
                <Segmented
                  toolbar
                  label="Preview mode"
                  value={selecting ? "select" : "preview"}
                  onValue={(next) => setSelecting(next === "select")}
                  options={[
                    { value: "preview", title: "Preview: use it like a shopper", label: "Preview" },
                    { value: "select", title: "Select: click a part of the drawer to edit it", label: "Select" },
                  ]}
                />
                <span className="pve-bar__gap" />
                <PreviewLanguageSelect languages={data.languages} shown={previewLang.shown} onPick={previewLang.pick} />
                <PolarisSwitch label="Empty cart" checked={empty} onValue={setEmpty} />
              </div>
              <PreviewLanguageNote
                languages={data.languages}
                shown={previewLang.shown}
                thing="drawer"
                page={false}
                action={tab !== "translations" && <s-button onClick={() => setTab("translations")}>Translate texts</s-button>}
              />
              <div className="pve-preview__view">
                <div className="pv-eguide-wrap" ref={guideWrap}>
                  {preview("pane")}
                  <ElxGuide line={guideLine} spot={spot} idle="Change any setting and I'll show you where it lands in the cart." />
                </div>
              </div>
              <div className="pve-preview__foot">
                <GuideRestore />
                <s-text color="subdued">
                  {selecting
                    ? "Click a part of the drawer to edit it."
                    : "Hover a block or a setting to see it outlined."}
                </s-text>
              </div>
            </section>
          </div>
        </div>

        <s-modal
          id="cart-block-popup"
          heading={popupTitle}
          size="large-100"
          ref={popupModal}
          // React 18 can't listen to custom events on custom elements; the close button and Esc reset it via afterhide below.
        >
          {popup && (
            <Workspace
              preview={
                <div className="pv-eguide-wrap pvc-popguide">
                  {/* ELX in a strip above the preview: never over the drawer (the block is outlined below). */}
                  <ElxGuide line={guideLine} spot={null} idle="Change a setting: the part you're editing glows for a moment." />
                  {preview("pane", { selected: popup.id, device: popup.kind === "design" ? device : "phone" })}
                </div>
              }
            >
              {popup.kind === "design" && (popup.id === "header" || popupBlock) && (
                <DeviceSwitch
                  device={device}
                  onDevice={setDevice}
                  count={popup.id === "header" ? phoneCount(design.phone?.header) : phoneCount(design.phone?.blocks?.[popup.id])}
                  onReset={() => change(resetPhone(design, popup.id === "header" ? "header" : popup.id))}
                />
              )}
              {popup.id === "header" ? (
                popup.kind === "customize" ? (
                  <HeaderContent header={design.header} onChange={(next) => change({ ...design, header: next }, "header-content")} />
                ) : (
                  <HeaderDesign
                    header={forDevice(design, device).header}
                    onChange={(next) =>
                      change(
                        device === "phone" ? applyPhoneView(design, { ...forDevice(design, "phone"), header: next }) : { ...design, header: next },
                        `${device}:header-design`,
                      )
                    }
                  />
                )
              ) : popupBlock ? (
                popup.kind === "customize" ? (
                  <BlockContent block={popupBlock} currency={currency} onChange={setPopupBlock} />
                ) : (
                  <BlockDesign
                    block={device === "phone" ? mergeOver(popupBlock, design.phone?.blocks?.[popupBlock.id]) : popupBlock}
                    onChange={(next) =>
                      device === "phone" ? change(applyPhoneBlock(design, popupBlock, next), `phone:design:${popup.id}`) : setPopupBlock(next)
                    }
                  />
                )
              ) : (
                <s-paragraph>This block was removed.</s-paragraph>
              )}
            </Workspace>
          )}
          {popup && popup.id !== "header" && popupBlock && !NO_DESIGN.has(popupBlock.type) && (
            <s-button
              slot="secondary-actions"
              onClick={() => setPopup({ kind: popup.kind === "customize" ? "design" : "customize", id: popup.id })}
            >
              {popup.kind === "customize" ? "Design" : "Customize"}
            </s-button>
          )}
          <s-button slot="primary-action" variant="primary" commandFor="cart-block-popup" command="--hide">
            Done
          </s-button>
        </s-modal>
      </HighlightContext.Provider>
      </FilesContext.Provider>

      <s-modal id="cart-discard" heading="Discard all unsaved changes?">
        <s-paragraph>The drawer goes back to the version you last saved. Your store is not affected.</s-paragraph>
        <s-button slot="primary-action" variant="primary" tone="critical" commandFor="cart-discard" command="--hide" onClick={() => history.reset(savedDesign)}>
          Discard changes
        </s-button>
        <s-button slot="secondary-actions" commandFor="cart-discard" command="--hide">
          Keep editing
        </s-button>
      </s-modal>

      <s-modal id="cart-rename" heading="Rename drawer" ref={renameModal}>
        <PolarisField label="Name (only you see it)" value={nameDraft} maxLength={80} onValue={setNameDraft} />
        <s-button
          slot="primary-action"
          variant="primary"
          disabled={!nameDraft.trim() || undefined}
          onClick={() => {
            renameModal.current?.hideOverlay();
            if (nameDraft.trim() && nameDraft.trim() !== name) submit("rename", { name: nameDraft });
          }}
        >
          Save
        </s-button>
        <s-button slot="secondary-actions" commandFor="cart-rename" command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <s-modal id="cart-replace" heading="Replace the live drawer?" ref={replaceModal}>
        <s-paragraph>“{data.liveOther}” is live now. Publishing “{name}” replaces it on your store.</s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          onClick={() => {
            replaceModal.current?.hideOverlay();
            submit("publish");
          }}
        >
          Publish and replace
        </s-button>
        <s-button slot="secondary-actions" commandFor="cart-replace" command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <ui-modal id="cart-canvas" variant="max">
        <ui-title-bar title="Canvas editor"></ui-title-bar>
      </ui-modal>
      <ui-modal id="cart-css" variant="max">
        <ui-title-bar title="Custom CSS"></ui-title-bar>
      </ui-modal>
    </s-page>
  );
}

/** Save / publish keep the editor's own state: nothing to reload. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ json, defaultShouldRevalidate }) => {
  const intent = (json as { intent?: string } | undefined)?.intent;
  if (intent === "save" || intent === "publish" || intent === "rename" || intent === "unpublish") return false;
  return defaultShouldRevalidate;
};
