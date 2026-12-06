import { useEffect, useMemo, useRef, useState } from "react";
import type { ShouldRevalidateFunction, ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, stageFor, storeContext, type Stage } from "../services/preview.server";
import { customCssOf, getWidget, publishWidgets, updateWidget } from "../services/widgets.server";
import { addToThemeUrl, findSection } from "../sections/catalog";
import { pct, proofFor } from "../sections/proof";
import { researchFor } from "../sections/research";
import { LevelChip } from "../sections/ui";
import { cleanSettings, defaultSettings, translatableIds, WIDGET_DEFS, type Settings } from "../widgets/registry";
import { STYLE_PRESETS, activePreset, applyPreset } from "../widgets/presets";
import { FieldGrid, SettingsForm, styleDefs } from "../widgets/SettingsForm";
import { DevicePreview } from "../components/DevicePreview";
import { ElxGuide, GuideRestore, spotBeside, type GuideLine, type GuideSpot } from "../components/ElxGuide";
import { lineFor, lineForSetting } from "../components/guideLine";
import { Icon } from "../components/Icon";
import { AddToThemeLink, CopyCode } from "../components/WidgetId";
import { scopeCss } from "../css/scope";
import { DESIGN_KEY, designCss, partKind, partLabel, type Design, type StyleKey } from "../widgets/design";
import { DesignPanel, type DesignPart } from "../widgets/DesignPanel";

/** A section part's class (BEM element), the only selectors the Design tab styles. */
const PART_CLASS = /^ps-[a-z0-9-]+__[a-z0-9-]+$/;
const partClassOf = (element: Element) => [...element.classList].find((name) => PART_CLASS.test(name));
const DZ_STYLE = `[data-pv-dz-hover]{outline:2px solid #fc4c02!important;outline-offset:2px!important}
[data-pv-dz-sel]{outline:2px dashed rgba(252,76,2,.75)!important;outline-offset:2px!important}
html.pv-dz-picking [data-ps-widget],html.pv-dz-picking [data-ps-widget] *{cursor:crosshair!important}`;
/** Settings without the Design tab's styles (those are painted live, not rendered). */
const withoutDesign = (settings: Settings) => {
  const rest = { ...settings };
  delete rest[DESIGN_KEY];
  return rest;
};

const LOCALES_QUERY = `#graphql
  query Locales { shopLocales { locale name primary published } }
`;

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const widget = await getWidget(shop.id, params.id ?? "");
  if (!widget) throw new Response("Not found", { status: 404 });
  const section = findSection(widget.type);
  const settings = cleanSettings(widget.type, widget.settings as Settings);
  const customCss = (await customCssOf([widget.id]))[widget.id] ?? "";
  // The first preview uses the merchant's own products (the demo store is one click away).
  const context = await storeContext(admin, session.shop);
  let locales: { locale: string; name: string }[] = [];
  try {
    const response = await admin.graphql(LOCALES_QUERY);
    const { data } = await response.json();
    locales = (data?.shopLocales ?? [])
      .filter((item: { primary: boolean }) => !item.primary)
      .map((item: { locale: string; name: string }) => ({ locale: item.locale, name: item.name }));
  } catch {
    // No locales scope yet (needs the app's updated access): no translations tab.
  }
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
      ? { name: section.name, tagline: section.tagline, placement: section.placement, inBuyBox: section.target === "mainSection" }
      : null,
    proof: (({ wins, medianLift }) => ({ wins, medianLift }))(proofFor(widget.type)),
    level: researchFor(widget.type)?.level ?? null,
    defs: WIDGET_DEFS[widget.type]?.settings ?? [],
    translatable: translatableIds(widget.type),
    locales,
    stage: stageFor(widget.type),
    preview: await sectionPreview(widget.type, context, { settings: withoutDesign(settings), css: scopeCss(customCss, "PREVIEW"), interactive: true }),
    addUrl: section ? addToThemeUrl(session.shop, process.env.SHOPIFY_API_KEY || "", section) : null,
    storeUrl: `https://${session.shop}${section?.template === "cart" ? "/cart" : section?.template === "product" ? "/collections/all" : "/"}`,
    otherOfType: shop.widgets.filter((item) => item.type === widget.type && item.id !== widget.id).length,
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
  };
  const updated = await updateWidget(shop.id, params.id ?? "", {
    name: body.name,
    settings: body.settings,
    translations: body.translations,
    customCss: typeof body.customCss === "string" ? body.customCss : undefined,
  });
  if (!updated) return { ok: false as const, error: "This section no longer exists." };
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    return { ok: false as const, error: "Saved, but your store couldn't be updated yet. Save again in a moment." };
  }
  return { ok: true as const, intent: body.intent };
};

const SPLIT_KEY = "elx:editor-split";
const SPLIT_DEFAULT = 46;
const clampSplit = (value: number) => Math.max(30, Math.min(66, value));

export default function WidgetEditor() {
  const data = useLoaderData<typeof loader>();
  const { widget, section, defs, preview, addUrl, locales, translatable, proof, level, storeUrl } = data;
  const revalidator = useRevalidator();
  const [params] = useSearchParams();
  const save = useFetcher<typeof action>();
  const render = useFetcher<{ html: string | null }>();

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
  const setSettings = (update: (current: Settings) => Settings, key: string | null = null) => {
    setSettingsState((current) => {
      const next = update(current);
      const h = history.current;
      const sameField = key !== null && key === h.lastKey && Date.now() - h.at < 1200;
      if (!sameField) h.past = [...h.past.slice(-49), current];
      h.future = [];
      h.lastKey = key;
      h.at = Date.now();
      return next;
    });
  };
  const undo = () => {
    const h = history.current;
    const previous = h.past.pop();
    if (!previous) return;
    setSettingsState((current) => {
      h.future.push(current);
      h.lastKey = null;
      return previous;
    });
    setGuideLine(lineFor("Undone", "History", "think"));
  };
  const redo = () => {
    const h = history.current;
    const next = h.future.pop();
    if (!next) return;
    setSettingsState((current) => {
      h.past.push(current);
      h.lastKey = null;
      return next;
    });
    setGuideLine(lineFor("Redone", "History", "point"));
  };
  const [translations, setTranslations] = useState<Record<string, Settings>>(widget.translations);
  const [tab, setTab] = useState<"content" | "design" | "translate">("content");
  // Edited in the CSS studio (its own page in a max modal), saved there.
  const customCss = widget.customCss;
  const [locale, setLocale] = useState(locales[0]?.locale ?? "");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [stage, setStage] = useState<Stage>(data.stage);
  const [source, setSource] = useState<string>("store");
  const [html, setHtml] = useState(preview ?? "");
  const [saved, setSaved] = useState(() =>
    JSON.stringify({ name: widget.name, settings: widget.settings, translations: widget.translations }),
  );

  const snapshot = JSON.stringify({ name, settings, translations });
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

  // The Design tab's styles are painted into the preview live (no re-render).
  const content = useMemo(() => withoutDesign(settings), [settings]);
  const contentKey = JSON.stringify(content);
  const design = (settings[DESIGN_KEY] ?? {}) as Design;

  // Re-render the preview shortly after the merchant stops typing.
  const first = useRef(true);
  useEffect(() => {
    if (first.current && stage === data.stage && source === "store") {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => {
      render.submit(JSON.stringify({ type: widget.type, settings: content, stage, source, css: customCss }), {
        method: "post",
        action: "/app/api/preview",
        encType: "application/json",
      });
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey, stage, source, customCss]);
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
    const target = doc?.querySelector<HTMLElement>("[data-ps-widget]") ?? doc?.querySelector<HTMLElement>(".ps");
    const box = target?.getBoundingClientRect();
    if (!frame || !box || box.width < 2 || box.height < 2) {
      setSpot(null);
      return;
    }
    const outer = frame.getBoundingClientRect();
    const scale = outer.width / (frame.offsetWidth || outer.width);
    const base = wrap.getBoundingClientRect();
    const rect = {
      left: outer.left - base.left + box.left * scale,
      top: outer.top - base.top + box.top * scale,
      right: outer.left - base.left + box.right * scale,
      bottom: outer.top - base.top + box.bottom * scale,
    };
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
    let node = (target as Node | null)?.nodeType === 1 ? (target as Element) : null;
    while (node && !node.hasAttribute("data-ps-widget")) {
      const name = partClassOf(node);
      if (name) return { node, selector: `.${name}` };
      node = node.parentElement;
    }
    return null;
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
  /** The section's parts, in page order, from the shown preview. */
  const readParts = () => {
    const frame = stageBox.current?.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]");
    const root = frame?.contentDocument?.querySelector("[data-ps-widget]");
    if (!root) return;
    const found = new Map<string, number>();
    root.querySelectorAll("*").forEach((element) => {
      const name = partClassOf(element);
      if (name) found.set(name, (found.get(name) ?? 0) + 1);
    });
    const next = [...found].map(([name, count]) => {
      const selector = `.${name}`;
      return { selector, label: partLabel(selector), kind: partKind(selector), count };
    });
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
    return map.filter(([id]) => ids.has(id)).map(([, key]) => key);
  }, [ownStyle]);
  const changeDesign = (next: Design, label: string, key: string) => {
    setSettings((current) => ({ ...current, [DESIGN_KEY]: next }), `dz:${key}`);
    setGuideLine((last) =>
      last && last.text === label && last.caption === "Design" ? { ...last } : lineFor(label, "Design", "point"),
    );
  };

  useEffect(() => {
    if (save.state !== "idle" || !save.data) return;
    if (save.data.ok) {
      if (save.data.intent === "save") setSaved(snapshot);
      if (pendingCss.current) {
        pendingCss.current = false;
        showCss();
      } else shopify.toast.show("Saved. Your store is up to date.");
    } else {
      pendingCss.current = false;
      shopify.toast.show(save.data.error, { isError: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.state, save.data]);

  useEffect(() => {
    if (params.get("new")) shopify.toast.show("Section created with the defaults that won");
  }, [params]);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const doSave = () =>
    save.submit(JSON.stringify({ intent: "save", name, settings, translations }), {
      method: "post",
      encType: "application/json",
    });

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
    const onHide = () => revalidator.revalidate();
    window.addEventListener("message", onDone);
    modal?.addEventListener("hide", onHide);
    return () => {
      window.removeEventListener("message", onDone);
      modal?.removeEventListener("hide", onHide);
    };
  }, [revalidator]);
  // After the studio saved, show its CSS in the preview.
  const firstCss = useRef(true);
  useEffect(() => {
    if (firstCss.current) {
      firstCss.current = false;
      return;
    }
    render.submit(JSON.stringify({ type: widget.type, settings: content, stage, source, css: widget.customCss }), {
      method: "post",
      action: "/app/api/preview",
      encType: "application/json",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widget.customCss]);

  // ⌘Z / ⇧⌘Z undo and redo (not while typing in a field: the field undoes itself), ⌘S saves.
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

  return (
    <s-page heading={name || "Section"} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/widgets">
        My sections
      </s-link>
      <div
        className={`pv-editor pv-ed${dragging ? " is-dragging" : ""}`}
        style={{ ["--pv-split" as string]: `${split}%`, ["--pv-ed-top" as string]: `${headerHeight + 12}px` }}
      >
        <header className="pv-toolbar pv-ed__head" ref={header}>
          <div className="pv-toolbar__main">
            <input
              className="pv-toolbar__name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label="Section name (only you see it)"
              maxLength={80}
            />
            <div className="pv-toolbar__meta">
              <span className="pv-chip">{section?.name}</span>
              {proof.wins > 0 && (
                <Link to={`/app/library/${widget.type}`} className="pv-chip pv-chip--winner" style={{ textDecoration: "none" }}>
                  <Icon name="trophy" /> Won {proof.wins} tests · {pct(proof.medianLift)}
                </Link>
              )}
              {proof.wins === 0 && level && (
                <Link to={`/app/popular/${widget.type}`} style={{ textDecoration: "none" }}>
                  <LevelChip level={level} />
                </Link>
              )}
              <span className="pv-ed__id">
                <span className="pv-ed__id-label">ID</span>
                <CopyCode code={widget.code} />
              </span>
            </div>
          </div>
          <div className="pv-toolbar__actions">
            {dirty && <span className="pv-toolbar__dirty">Unsaved changes</span>}
            <a href={storeUrl} target="_blank" rel="noreferrer" className="pv-link" title="Open your store in a new tab">
              View store <Icon name="external" size={13} />
            </a>
            {addUrl && <AddToThemeLink code={widget.code} href={addUrl} />}
            <s-button variant="primary" disabled={!dirty || saving || undefined} loading={saving || undefined} onClick={doSave} accessibilityLabel="Save (⌘S)">
              Save
            </s-button>
          </div>
        </header>

        <div className="pv-ed__body" ref={body}>
          <div className="pv-ed__settings">
            <div className="pv-ed__tools">
              <div className="pv-seg" role="tablist" aria-label="Editor">
                <button type="button" role="tab" aria-selected={tab === "content"} className={tab === "content" ? "is-on" : ""} onClick={() => setTab("content")}>
                  <Icon name="sparkle" size={14} /> Content
                </button>
                <button type="button" role="tab" aria-selected={tab === "design"} className={tab === "design" ? "is-on" : ""} onClick={() => setTab("design")}>
                  <Icon name="wand" size={14} /> Design
                </button>
                <button type="button" role="tab" aria-selected={tab === "translate"} className={tab === "translate" ? "is-on" : ""} onClick={() => setTab("translate")}>
                  <Icon name="globe" size={14} /> Translations
                </button>
              </div>
              <span className="pv-ed__tools-fill" />
              <button type="button" className="pv-icon-btn" onClick={undo} disabled={!history.current.past.length} title="Undo (⌘Z)" aria-label="Undo">
                ↶
              </button>
              <button type="button" className="pv-icon-btn" onClick={redo} disabled={!history.current.future.length} title="Redo (⇧⌘Z)" aria-label="Redo">
                ↷
              </button>
              <span className="pv-ed__cssbtn">
                <s-button icon="code" onClick={openCss} accessibilityLabel="Custom CSS: opens the CSS studio">
                  Custom CSS
                </s-button>
                {customCss.trim() && <span className="pv-editor__tabdot" aria-label="has custom CSS" />}
              </span>
            </div>

            {tab === "design" ? (
              <DesignPanel
                design={design}
                parts={parts}
                selected={part}
                onSelect={setPart}
                onHover={setHoverPart}
                sectionFields={
                  ownStyle.length ? (
                    <FieldGrid
                      defs={ownStyle}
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
            ) : tab === "content" ? (
              <>
                <div className="pv-presets">
                  <div className="pv-presets__top">
                    <span className="pv-field__label">Quick styles</span>
                    <button
                      type="button"
                      className="pv-link"
                      onClick={() => {
                        setSettings((current) => ({ ...defaultSettings(widget.type), ...(current[DESIGN_KEY] ? { [DESIGN_KEY]: current[DESIGN_KEY] } : {}) }));
                        setGuideLine(lineFor("Back to the settings that won the tests", "Proven defaults", "celebrate"));
                      }}
                      title="Back to the settings that won the tests"
                    >
                      Reset to proven defaults
                    </button>
                  </div>
                  <div className="pv-presets__row">
                    {STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`pv-preset${activePreset(settings) === preset.id ? " is-on" : ""}`}
                        onClick={() => {
                          setSettings((current) => applyPreset(current, preset.values));
                          setGuideLine(lineFor(`${preset.label} look`, "Quick style", "dance"));
                        }}
                        title={`${preset.label} look`}
                      >
                        <span className="pv-preset__swatch" style={{ background: preset.swatch[0] }}>
                          <i style={{ background: preset.swatch[1] }} />
                        </span>
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SettingsForm
                  defs={defs}
                  values={settings}
                  hideStyle
                  onChangeMany={(patch, label) => {
                    setSettings((current) => ({ ...current, ...patch }));
                    setGuideLine(lineFor(label, "Content", "point"));
                  }}
                  onChange={(id, value) => {
                    setGuideLine((last) => lineForSetting(defs, id, settings[id], value, last));
                    setSettings((current) => ({ ...current, [id]: value }), id);
                  }}
                />
              </>
            ) : locales.length === 0 ? (
              <div className="pv-empty pv-ed__card" style={{ padding: 24 }}>
                <Icon name="globe" size={24} />
                <strong>Your store has one language</strong>
                <span>Add languages in Settings → Languages, and you can translate this section here.</span>
              </div>
            ) : (
              <div className="pv-groups pv-ed__card">
                <div className="pv-field">
                  <span className="pv-field__label">Language</span>
                  <div className="pv-seg pv-seg--full">
                    {locales.map((item) => (
                      <button key={item.locale} type="button" className={locale === item.locale ? "is-on" : ""} onClick={() => setLocale(item.locale)}>
                        {item.name}
                      </button>
                    ))}
                  </div>
                  <p className="pv-field__info">Blank fields show your main-language text.</p>
                </div>
                {translatableDefs.map((def) => (
                  <div key={def.id} className="pv-field">
                    <span className="pv-field__label">{def.label}</span>
                    <p className="pv-field__orig">{String(settings[def.id!]).replace(/<[^>]+>/g, " ")}</p>
                    <textarea
                      className="pv-input"
                      rows={def.type === "text" ? 1 : 3}
                      value={String(translations[locale]?.[def.id!] ?? "")}
                      onChange={(event) =>
                        setTranslations((current) => ({
                          ...current,
                          [locale]: { ...(current[locale] ?? {}), [def.id!]: event.target.value },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* A focusable separator is an interactive ARIA widget (keyboard resize); the a11y lint rules treat every separator as static. */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <div
            className="pv-ed__split"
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

          <section className="pv-stage pv-ed__preview" aria-label="Live preview">
            <div className="pv-stage__bar">
              <div className="pv-seg" role="group" aria-label="Preview size">
                <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")} title="Desktop">
                  <Icon name="desktop" size={15} />
                  <span className="pv-ed__lbl">Desktop</span>
                </button>
                <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")} title="Mobile">
                  <Icon name="phone" size={15} />
                  <span className="pv-ed__lbl">Mobile</span>
                </button>
              </div>
              <div className="pv-seg" role="group" aria-label="Preview context">
                <button type="button" className={stage !== "bare" ? "is-on" : ""} onClick={() => setStage(data.stage)}>
                  On a page
                </button>
                <button type="button" className={stage === "bare" ? "is-on" : ""} onClick={() => setStage("bare")}>
                  Section only
                </button>
              </div>
              <div className="pv-seg pv-ed__mode" role="radiogroup" aria-label="Preview mode">
                <button type="button" role="radio" aria-checked={!picking} className={!picking ? "is-on" : ""} onClick={() => setPicking(false)} title="Use the preview like a shopper">
                  <Icon name="eye" size={15} />
                  <span className="pv-ed__lbl">Preview</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={picking}
                  className={picking ? "is-on is-select" : ""}
                  onClick={() => {
                    setPicking(true);
                    setTab("design");
                  }}
                  title="Click any part of the section to style it"
                >
                  <Icon name="cursor" size={15} />
                  <span className="pv-ed__lbl">Select</span>
                </button>
              </div>
              <select className="pv-select" value={source} onChange={(event) => setSource(event.target.value)} aria-label="Preview with">
                <option value="store">My store</option>
                <option value="demo">Demo store</option>
              </select>
              {render.state !== "idle" && <s-spinner size="base" accessibilityLabel="Updating preview" />}
            </div>
            <div className="pv-ed__view" ref={view}>
              <div className="pv-eguide-wrap" ref={stageBox}>
                <DevicePreview html={html} device={device} title={name || "Preview"} live />
                <ElxGuide line={guideLine} spot={spot} />
              </div>
            </div>
            <div className="pv-ed__foot">
              <GuideRestore />
              {section && (
                <p className="pv-stage__hint">
                  <Icon name="layers" size={14} /> Best placement: {section.placement}
                  {section.inBuyBox && <> · On Horizon, drag the block into <strong>Details</strong> to put it in the buy box.</>}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
      <ui-modal id="css-studio" variant="max">
        <ui-title-bar title="Custom CSS"></ui-title-bar>
      </ui-modal>
    </s-page>
  );
}

/** Live preview renders (the preview API) don't change this page's data. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ formAction, json, defaultShouldRevalidate }) => {
  if (formAction?.startsWith("/app/api/preview")) return false;
  // A save keeps the editor's own state: nothing to reload.
  if ((json as { intent?: string } | undefined)?.intent === "save") return false;
  return defaultShouldRevalidate;
};
