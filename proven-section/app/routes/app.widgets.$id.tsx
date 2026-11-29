import { useEffect, useMemo, useRef, useState } from "react";
import type { ShouldRevalidateFunction, ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext, stageFor, type Stage } from "../services/preview.server";
import { customCssOf, getWidget, makeDefault, publishWidgets, updateWidget } from "../services/widgets.server";
import { addToThemeUrl, findSection } from "../sections/catalog";
import { pct, proofFor } from "../sections/proof";
import { cleanSettings, defaultSettings, translatableIds, WIDGET_DEFS, type Settings } from "../widgets/registry";
import { STYLE_PRESETS, activePreset, applyPreset } from "../widgets/presets";
import { SettingsForm } from "../widgets/SettingsForm";
import { PreviewFrame } from "../components/PreviewFrame";
import { Icon } from "../components/Icon";
import { CopyCode } from "./app.widgets._index";
import { scopeCss } from "../css/scope.server";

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
  const context = showcaseContext();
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
      isDefault: widget.isDefault,
      settings,
      translations: (widget.translations ?? {}) as Record<string, Settings>,
      customCss,
    },
    section: section
      ? { name: section.name, tagline: section.tagline, placement: section.placement, inBuyBox: section.target === "mainSection" }
      : null,
    proof: (({ wins, medianLift }) => ({ wins, medianLift }))(proofFor(widget.type)),
    defs: WIDGET_DEFS[widget.type]?.settings ?? [],
    translatable: translatableIds(widget.type),
    locales,
    stage: stageFor(widget.type),
    preview: await sectionPreview(widget.type, context, { settings, css: scopeCss(customCss, "PREVIEW") }),
    addUrl: section ? addToThemeUrl(session.shop, process.env.SHOPIFY_API_KEY || "", section) : null,
    storeUrl: `https://${session.shop}${section?.template === "cart" ? "/cart" : section?.template === "product" ? "/collections/all" : "/"}`,
    otherOfType: shop.widgets.filter((item) => item.type === widget.type && item.id !== widget.id).length,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const body = (await request.json()) as {
    intent: "save" | "default";
    name?: string;
    settings?: Settings;
    translations?: Record<string, Settings>;
    customCss?: string;
  };
  if (body.intent === "default") await makeDefault(shop.id, params.id ?? "");
  else {
    const updated = await updateWidget(shop.id, params.id ?? "", {
      name: body.name,
      settings: body.settings,
      translations: body.translations,
      customCss: typeof body.customCss === "string" ? body.customCss : undefined,
    });
    if (!updated) return { ok: false as const, error: "This section no longer exists." };
  }
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    return { ok: false as const, error: "Saved, but your store couldn't be updated yet. Save again in a moment." };
  }
  return { ok: true as const, intent: body.intent };
};

export default function WidgetEditor() {
  const data = useLoaderData<typeof loader>();
  const { widget, section, defs, preview, addUrl, locales, translatable, proof, storeUrl } = data;
  const revalidator = useRevalidator();
  const [params] = useSearchParams();
  const save = useFetcher<typeof action>();
  const render = useFetcher<{ html: string | null }>();

  const [name, setName] = useState(widget.name);
  const [settings, setSettingsState] = useState<Settings>(widget.settings);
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
  };
  const [translations, setTranslations] = useState<Record<string, Settings>>(widget.translations);
  const [tab, setTab] = useState<"design" | "translate">("design");
  // Edited in the CSS studio (its own page in a max modal), saved there.
  const customCss = widget.customCss;
  const [locale, setLocale] = useState(locales[0]?.locale ?? "");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [stage, setStage] = useState<Stage>(data.stage);
  const [source, setSource] = useState<string>("fashion");
  // Start on the kind of store picked on Home.
  useEffect(() => {
    try {
      const remembered = localStorage.getItem("elx-proven:store");
      if (remembered === "beauty" || remembered === "home") setSource(remembered);
    } catch {
      // No storage.
    }
  }, []);
  const [html, setHtml] = useState(preview ?? "");
  const [saved, setSaved] = useState(() =>
    JSON.stringify({ name: widget.name, settings: widget.settings, translations: widget.translations }),
  );

  const snapshot = JSON.stringify({ name, settings, translations });
  const dirty = snapshot !== saved;
  const saving = save.state !== "idle";

  // Re-render the preview shortly after the merchant stops typing.
  const first = useRef(true);
  useEffect(() => {
    if (first.current && stage === data.stage && source === "fashion") {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => {
      render.submit(JSON.stringify({ type: widget.type, settings, stage, source, css: customCss }), {
        method: "post",
        action: "/app/api/preview",
        encType: "application/json",
      });
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, stage, source, customCss]);
  useEffect(() => {
    if (render.data?.html) setHtml(render.data.html);
  }, [render.data]);

  useEffect(() => {
    if (save.state !== "idle" || !save.data) return;
    if (save.data.ok) {
      if (save.data.intent === "save") setSaved(snapshot);
      shopify.toast.show(save.data.intent === "default" ? "This is now your default" : "Saved. Your store is up to date.");
    } else shopify.toast.show(save.data.error, { isError: true });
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

  /** Chopi's way: the CSS studio is its own page in an App Bridge max modal. */
  const openCss = () => {
    if (dirty) {
      shopify.toast.show("Save your changes first, then open Custom CSS");
      return;
    }
    const modal = document.getElementById("css-studio") as (HTMLElement & { src?: string; show?: () => Promise<void> }) | null;
    if (!modal) return;
    modal.src = `/app/css/${widget.id}?v=${Date.now()}`;
    if (modal.show) void modal.show();
    else void shopify.modal.show("css-studio");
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
  useEffect(() => {
    render.submit(JSON.stringify({ type: widget.type, settings, stage, source, css: widget.customCss }), {
      method: "post",
      action: "/app/api/preview",
      encType: "application/json",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widget.customCss]);

  // ⌘Z / ⇧⌘Z undo and redo (not while typing in a field: the field undoes itself).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      const typing = (event.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]");
      if (typing) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const doSave = () =>
    save.submit(JSON.stringify({ intent: "save", name, settings, translations }), {
      method: "post",
      encType: "application/json",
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
      <div className="pv-editor">
        <header className="pv-toolbar">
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
              <CopyCode code={widget.code} />
              {widget.isDefault ? (
                <span className="pv-chip pv-chip--growth" title="Theme blocks without a widget ID show this one">
                  Default
                </span>
              ) : (
                <button
                  type="button"
                  className="pv-link"
                  onClick={() => save.submit(JSON.stringify({ intent: "default" }), { method: "post", encType: "application/json" })}
                >
                  Make default
                </button>
              )}
              {proof.wins > 0 && (
                <Link to={`/app/library/${widget.type}`} className="pv-chip pv-chip--winner" style={{ textDecoration: "none" }}>
                  <Icon name="trophy" /> Won {proof.wins} tests · {pct(proof.medianLift)}
                </Link>
              )}
            </div>
          </div>
          <div className="pv-toolbar__actions">
            {dirty && <span className="pv-toolbar__dirty">Unsaved changes</span>}
            <a href={storeUrl} target="_blank" rel="noreferrer" className="pv-link" title="Open your store in a new tab">
              View store <Icon name="external" size={13} />
            </a>
            {addUrl && (
              <a
                href={addUrl}
                target="_blank"
                rel="noreferrer"
                className="pv-btn"
                onClick={() => {
                  if (widget.isDefault) return;
                  // Not the default: the block needs this ID, so it's ready to paste.
                  navigator.clipboard?.writeText(widget.code).catch(() => {});
                  shopify.toast.show(`ID ${widget.code} copied: paste it into the block's Widget ID field`, { duration: 8000 });
                }}
              >
                Add to theme <Icon name="external" size={14} />
              </a>
            )}
            <button type="button" className="pv-btn pv-btn--primary" disabled={!dirty || saving} onClick={doSave}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </header>

        <div className="pv-editor__tabs" role="tablist" aria-label="Editor">
          {(
            [
              ["design", "sparkle", "Content & design"],
              ["translate", "globe", "Translations"],
            ] as const
          ).map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? "is-on" : ""}
              onClick={() => setTab(key)}
            >
              <Icon name={icon} size={15} /> {label}
            </button>
          ))}
          <button type="button" onClick={openCss} title="Opens the CSS studio">
            <Icon name="layers" size={15} /> Custom CSS
            {customCss.trim() && <span className="pv-editor__tabdot" aria-label="has custom CSS" />}
            <Icon name="external" size={13} />
          </button>
          <span className="pv-editor__tabs-fill" />
          <div className="pv-seg" role="group" aria-label="Preview size">
            <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>
              <Icon name="desktop" size={15} /> Desktop
            </button>
            <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}>
              <Icon name="phone" size={15} /> Mobile
            </button>
          </div>
        </div>

        <div className="pv-editor__body">
          <aside className="pv-editor__panel">
            {tab === "design" ? (
              <>
                <div className="pv-presets">
                  <span className="pv-field__label">Quick styles</span>
                  <div className="pv-presets__row">
                    {STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`pv-preset${activePreset(settings) === preset.id ? " is-on" : ""}`}
                        onClick={() => setSettings((current) => applyPreset(current, preset.values))}
                        title={`${preset.label} look`}
                      >
                        <span className="pv-preset__swatch" style={{ background: preset.swatch[0] }}>
                          <i style={{ background: preset.swatch[1] }} />
                        </span>
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="pv-presets__tools">
                    <button type="button" className="pv-link" onClick={undo} disabled={!history.current.past.length} title="Undo (⌘Z)">
                      ↶ Undo
                    </button>
                    <button type="button" className="pv-link" onClick={redo} disabled={!history.current.future.length} title="Redo (⇧⌘Z)">
                      ↷ Redo
                    </button>
                    <button
                      type="button"
                      className="pv-link"
                      onClick={() => setSettings(() => defaultSettings(widget.type))}
                      title="Back to the settings that won the tests"
                    >
                      Reset to proven defaults
                    </button>
                  </div>
                </div>
                <SettingsForm
                  defs={defs}
                  values={settings}
                  onChange={(id, value) => setSettings((current) => ({ ...current, [id]: value }), id)}
                />
              </>
            ) : locales.length === 0 ? (
              <div className="pv-empty" style={{ padding: 24 }}>
                <Icon name="globe" size={24} />
                <strong>Your store has one language</strong>
                <span>Add languages in Settings → Languages, and you can translate this section here.</span>
              </div>
            ) : (
              <div className="pv-groups">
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
          </aside>

          <section className="pv-stage pv-editor__stage" aria-label="Live preview">
            <div className="pv-stage__bar">
              <div className="pv-seg" role="group" aria-label="Preview context">
                <button type="button" className={stage !== "bare" ? "is-on" : ""} onClick={() => setStage(data.stage)}>
                  On a page
                </button>
                <button type="button" className={stage === "bare" ? "is-on" : ""} onClick={() => setStage("bare")}>
                  Section only
                </button>
              </div>
              <select
                className="pv-select"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                aria-label="Preview with"
              >
                <option value="fashion">Sample: Fashion store</option>
                <option value="beauty">Sample: Beauty store</option>
                <option value="home">Sample: Home store</option>
                <option value="store">Your store&apos;s products</option>
              </select>
              {render.state !== "idle" && <s-spinner size="base" accessibilityLabel="Updating preview" />}
            </div>
            {device === "desktop" ? (
              <div className="pv-browser">
                <div className="pv-browser__bar">
                  <span className="pv-browser__dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="pv-browser__url">your-store.com</span>
                </div>
                <PreviewFrame html={html} width={1180} live title="Desktop preview" />
              </div>
            ) : (
              <div className="pv-phone">
                <div className="pv-phone__screen">
                  <PreviewFrame html={html} width={366} fit={false} live title="Mobile preview" />
                </div>
              </div>
            )}
            {section && (
              <p className="pv-stage__hint" style={{ justifyContent: "center" }}>
                <Icon name="layers" size={14} /> Best placement: {section.placement}
              </p>
            )}
            {section?.inBuyBox && (
              <p className="pv-stage__hint" style={{ justifyContent: "center", textAlign: "center" }}>
                Using Horizon? After “Add to theme”, drag the block into <strong>&nbsp;Details&nbsp;</strong> to place it in
                the buy box.
              </p>
            )}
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
