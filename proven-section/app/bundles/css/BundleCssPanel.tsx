import { useCallback, useEffect, useRef, useState } from "react";
import type { Bundle } from "../../../packages/bundle-core/src/types";
import { scopeCss } from "../../../packages/bundle-renderer/src/dom";
import { Icon } from "../../components/Icon";
import { CssCodeEditor, type CssEditorHandle, type CssVocabulary, type EditorTheme } from "../../css/CssCodeEditor";
import type { CssProblem } from "../../css/cssTools";
import type { CatalogProduct } from "../lib";
import { StorePagePreview } from "../StorePagePreview";
import { usePreviewLanguageClicks } from "../../components/PreviewLanguage";
import { countMatches, layersOf, type Layer } from "./selectors";

const THEME_KEY = "elx-proven:css-theme";
/** Same limit as the storefront (cleanDesign keeps 20,000 characters). */
export const BUNDLE_CSS_MAX = 20000;

const STARTER = `/* Custom CSS for this bundle. It only styles this bundle, never the rest of your theme.
   Type "." to see the bundle's parts, or "var(--elx-" for its colours.
   Tip: switch the preview to Select and click any part.
   Example:
   .elx-bd__name { letter-spacing: .02em; }
*/
`;

const PICK_STYLE = `
[data-pv-hover]{outline:2px solid #005bd3!important;outline-offset:2px;cursor:crosshair!important}
[data-pv-match]{outline:2px dashed rgba(0,91,211,.6)!important;outline-offset:2px}
.elx-bd[data-pv-picking],.elx-bd[data-pv-picking] *{cursor:crosshair!important}
`;

/**
 * Custom CSS for one bundle, like the section CSS studio: a code editor on the
 * left, the merchant's own product page with the bundle on the right. In Select
 * mode a click on the bundle adds a rule for that part; its layers can then be
 * stepped through (↑ ↓) and narrowed to one pack or item.
 */
export function BundleCssPanel({
  value,
  bundle,
  code,
  catalog,
  productId,
  device,
  moneyFormat,
  currency,
  vocabulary,
  onChange,
}: {
  value: string;
  bundle: Bundle;
  code: string;
  catalog: CatalogProduct[];
  productId: string;
  device: "desktop" | "phone";
  moneyFormat: string;
  currency: string;
  vocabulary: CssVocabulary;
  onChange: (css: string) => void;
}) {
  const [draft, setDraft] = useState(value || STARTER);
  const [problems, setProblems] = useState<CssProblem[]>([]);
  // The language switcher in the preview's store header (an unknown or main language = the main texts).
  const [locale, setLocale] = useState("");
  usePreviewLanguageClicks(setLocale);
  const [theme, setTheme] = useState<EditorTheme>("light");
  const [mode, setMode] = useState<"preview" | "select">("select");
  const [picked, setPicked] = useState<{ layers: Layer[]; index: number; scope: "all" | "one" } | null>(null);
  const [copied, setCopied] = useState(false);
  const [, setTick] = useState(0);
  const editor = useRef<CssEditorHandle | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const live = useRef({ css: value, mode, selector: null as string | null });

  useEffect(() => {
    try {
      if (localStorage.getItem(THEME_KEY) === "dark") setTheme("dark");
    } catch {
      // Private mode: light theme.
    }
  }, []);
  const changeTheme = (next: EditorTheme) => {
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Only the choice isn't remembered.
    }
  };

  const layer = picked ? picked.layers[picked.index] : null;
  const selector = picked && layer ? (picked.scope === "one" && layer.one ? layer.one : layer.all) : null;
  live.current = { css: value, mode, selector };

  /** The store page documents that hold the bundle (desktop and phone frames). */
  const docs = useCallback(
    () =>
      [...(stage.current?.querySelectorAll<HTMLIFrameElement>("iframe") ?? [])]
        .map((frame) => frame.contentDocument)
        .filter((doc): doc is Document => !!doc?.querySelector(".elx-bd")),
    [],
  );
  const activeDoc = () => stage.current?.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]")?.contentDocument ?? docs()[0] ?? null;

  /** Live CSS, outlines and pick listeners in one page. */
  const prepare = useCallback((doc: Document) => {
    const { css, mode: current, selector: chosen } = live.current;
    const marked = doc as Document & { __pvCss?: boolean };
    if (!marked.__pvCss) {
      marked.__pvCss = true;
      const style = doc.createElement("style");
      style.setAttribute("data-pv-live-css", "");
      doc.head.appendChild(style);
      let hovered: Element | null = null;
      doc.addEventListener("mouseover", (event) => {
        if (live.current.mode !== "select") return;
        hovered?.removeAttribute("data-pv-hover");
        hovered = (event.target as Element | null)?.closest?.(".elx-bd *") ?? null;
        hovered?.setAttribute("data-pv-hover", "");
      });
      doc.addEventListener(
        "click",
        (event) => {
          if (live.current.mode !== "select") return;
          const element = (event.target as Element | null)?.closest?.(".elx-bd *, .elx-bd");
          if (!element && !(event.target as Element | null)?.closest?.("a, button, form")) return;
          event.preventDefault();
          event.stopPropagation();
          if (!element) return;
          const layers = layersOf(element);
          if (!layers.length) return;
          const next = { layers, index: layers.length - 1, scope: "all" as const };
          setPicked(next);
          editor.current?.addRule(layers[next.index].all);
        },
        true,
      );
    }
    const style = doc.head.querySelector<HTMLStyleElement>("style[data-pv-live-css]");
    const text = scopeCss(css, `[data-elx-bundle="${code}"]`) + PICK_STYLE;
    if (style && style.textContent !== text) style.textContent = text;
    // Last in <head>, so it wins like on the store.
    if (style?.nextElementSibling) doc.head.appendChild(style);
    doc.querySelectorAll(".elx-bd").forEach((element) => element.toggleAttribute("data-pv-picking", current === "select"));
    doc.querySelectorAll("[data-pv-match]").forEach((element) => element.removeAttribute("data-pv-match"));
    if (chosen && current === "select") {
      try {
        doc.querySelectorAll(`.elx-bd ${chosen}`).forEach((element) => element.setAttribute("data-pv-match", ""));
      } catch {
        // An unfinished selector.
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  // Pages load and re-render at their own pace: keep them all prepared.
  useEffect(() => {
    const run = () => docs().forEach(prepare);
    run();
    const tick = window.setInterval(run, 400);
    return () => window.clearInterval(tick);
  }, [docs, prepare, value, mode, selector]);

  // Counts for "All alike" need the rendered page.
  useEffect(() => {
    const id = window.setTimeout(() => setTick((tick) => tick + 1), 300);
    return () => window.clearTimeout(id);
  }, [picked]);

  /** Another layer or scope: the rule just added follows. */
  const repick = (patch: Partial<{ index: number; scope: "all" | "one" }>) => {
    if (!picked) return;
    const next = { ...picked, ...patch };
    setPicked(next);
    const nextLayer = next.layers[next.index];
    editor.current?.changeRule(next.scope === "one" && nextLayer.one ? nextLayer.one : nextLayer.all);
  };

  // ↑ / ↓ step through the layers while selecting (not while typing).
  useEffect(() => {
    if (mode !== "select" || !picked) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest?.(".cm-editor, input, textarea, select, s-select");
      if (typing || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(picked.layers.length - 1, picked.index + (event.key === "ArrowUp" ? -1 : 1)));
      if (index !== picked.index) repick({ index });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      shopify.toast.show("Couldn't copy: select the text instead");
    }
  };

  const errors = problems.filter((problem) => problem.severity === "error");
  const warnings = problems.length - errors.length;
  const doc = activeDoc();
  // The page preview gets the bundle without the custom CSS (painted live above).
  const shown: Bundle = { ...bundle, design: { ...bundle.design, customCss: undefined } };

  return (
    <div className={`pv-css pv-css--${theme}`}>
      <div className="pv-css__left">
        <div className={`pv-css__window pv-css__window--${theme}`}>
          <div className="pv-css__tabbar">
            <span className="pv-css__dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="pv-css__file">
              <span className="pv-css__file-icon" aria-hidden="true">
                #
              </span>
              {code.toLowerCase()}.css
            </span>
            <span className="pv-css__actions">
              <button type="button" className="pv-css__ghost" onClick={() => editor.current?.format()} title="Format the code">
                Format <kbd>⇧⌥F</kbd>
              </button>
              <span className="pv-css__theme" role="radiogroup" aria-label="Editor theme">
                <button type="button" role="radio" aria-checked={theme === "light"} onClick={() => changeTheme("light")}>
                  Light
                </button>
                <button type="button" role="radio" aria-checked={theme === "dark"} onClick={() => changeTheme("dark")}>
                  Dark
                </button>
              </span>
            </span>
          </div>
          <CssCodeEditor
            value={draft}
            theme={theme}
            vocabulary={vocabulary}
            onChange={(css) => {
              setDraft(css);
              onChange(css === STARTER ? "" : css);
            }}
            onProblems={setProblems}
            handleRef={(handle) => {
              editor.current = handle;
            }}
          />
          <div className="pv-css__status">
            <span className={errors.length ? "is-error" : ""}>⊗ {errors.length}</span>
            <span className={warnings ? "is-warning" : ""}>⚠ {warnings}</span>
            <span className="pv-css__status-fill">{errors[0]?.message ?? (warnings ? "Hover the marks for details" : "No problems")}</span>
            <span className={draft.length > BUNDLE_CSS_MAX ? "is-error" : ""}>
              {draft.length.toLocaleString("en")} / {BUNDLE_CSS_MAX.toLocaleString("en")}
            </span>
            <span>CSS</span>
          </div>
        </div>
        <p className="pv-css__note">
          Styles only this bundle: your theme is never touched. Your rules come after the Design tab&apos;s styles. Save keeps them in the draft;
          publish the bundle to put them on your store. ⌘S saves.
        </p>
      </div>

      <aside className="pv-css__phone pv-css__stage pvb-css" aria-label="Live preview">
        <div className="pv-css__side">
          <div className="pv-css__modes" role="radiogroup" aria-label="Preview mode">
            <button type="button" role="radio" aria-checked={mode === "preview"} onClick={() => setMode("preview")}>
              <Icon name="eye" size={14} /> Preview
            </button>
            <button type="button" role="radio" aria-checked={mode === "select"} onClick={() => setMode("select")}>
              <Icon name="wand" size={14} /> Select
            </button>
          </div>
          {mode === "preview" ? (
            <div className="pv-css__card pv-css__card--quiet">
              <strong>Try your bundle</strong>
              <p>Pick a pack, add it to the cart. Switch to Select to style any part.</p>
            </div>
          ) : !picked || !selector ? (
            <div className="pv-css__card pv-css__card--quiet">
              <strong>Pick a part</strong>
              <p>Hover the bundle and click anything. Its selector is added to your CSS, ready to style.</p>
            </div>
          ) : (
            <div className="pv-css__card">
              <div className="pv-css__card-head">
                <span>Layers</span>
                <kbd title="Press ↑ ↓ to move between layers">↑↓</kbd>
              </div>
              <ol className="pv-css__tree" aria-label="Layers">
                {picked.layers.map((item, index) => (
                  <li key={`${item.all}-${index}`}>
                    <button
                      type="button"
                      aria-pressed={index === picked.index}
                      title={item.all}
                      style={{ paddingInlineStart: 8 + Math.min(index, 6) * 10 }}
                      onClick={() => repick({ index })}
                    >
                      <span className="pv-css__node" aria-hidden="true" />
                      {item.label}
                    </button>
                  </li>
                ))}
              </ol>
              <div className="pv-css__card-head">
                <span>Applies to</span>
              </div>
              <div className="pv-css__scope" role="radiogroup" aria-label="Which ones">
                <button type="button" role="radio" aria-checked={picked.scope === "all"} onClick={() => repick({ scope: "all" })}>
                  All alike <span>{doc && layer ? countMatches(doc, layer.all) : 0}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={picked.scope === "one"}
                  disabled={!layer?.one}
                  title={layer?.one ? "Only in this pack or item" : "This part can't be told apart from the others like it"}
                  onClick={() => repick({ scope: "one" })}
                >
                  This one only
                </button>
              </div>
              <div className="pv-css__selector-box">
                <code className="pv-css__selector">{selector}</code>
                <button type="button" className={`pv-css__copy${copied ? " is-copied" : ""}`} aria-label={copied ? "Copied" : "Copy selector"} onClick={() => copy(selector)}>
                  <Icon name={copied ? "check" : "copy"} size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
        <div ref={stage} className="pvb-css__screen">
          <StorePagePreview
            bundle={shown}
            code={code}
            catalog={catalog}
            productId={productId}
            device={device}
            moneyFormat={moneyFormat}
            currency={currency}
            locale={locale || undefined}
            highlight={null}
            title="Bundle on your product page"
          />
        </div>
      </aside>
    </div>
  );
}
