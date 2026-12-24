import { useCallback, useEffect, useRef, useState } from "react";
import { PreviewFrame } from "../components/PreviewFrame";
import { Icon } from "../components/Icon";
import { copyText } from "../components/WidgetId";
import { CssCodeEditor, type CssEditorHandle, type CssVocabulary, type EditorTheme } from "./CssCodeEditor";
import { CUSTOM_CSS_MAX, type CssProblem } from "./cssTools";
import { countMatches, layersOf, type Layer } from "./selectors";
import { scopeCss } from "./scope";

const THEME_KEY = "elx-proven:css-theme";

export interface PreviewDevice {
  id: string;
  label: string;
  width: number;
  height: number;
}
/** Chopi's phones (CSS viewport sizes), then bigger screens. */
export const PREVIEW_DEVICES: PreviewDevice[] = [
  { id: "iphone-se", label: "iPhone SE", width: 375, height: 667 },
  { id: "iphone-14", label: "iPhone 13 / 14", width: 390, height: 844 },
  { id: "iphone-16", label: "iPhone 15 / 16", width: 393, height: 852 },
  { id: "iphone-16-pro-max", label: "iPhone 15 / 16 Pro Max", width: 430, height: 932 },
  { id: "pixel-8", label: "Google Pixel 8", width: 412, height: 915 },
  { id: "galaxy-s24", label: "Samsung Galaxy S24", width: 360, height: 780 },
  { id: "android-small", label: "Small Android", width: 360, height: 640 },
  { id: "tablet", label: "iPad", width: 768, height: 1024 },
  { id: "laptop", label: "Laptop", width: 1024, height: 768 },
  { id: "desktop", label: "Desktop", width: 1280, height: 800 },
];
export const DEFAULT_DEVICE = PREVIEW_DEVICES[1];
export const deviceLabel = (device: PreviewDevice) => `${device.label} (${device.width} × ${device.height})`;

const starterCss = (root: string) => `/* Custom CSS for this section only. It never touches your theme.
   Type "." to see the section's parts, or "var(--" for its colors.
   Tip: switch the preview to Select and click any part.
   Example:
   ${root} { border-radius: 20px; }
*/
`;

const PICK_STYLE = `
[data-pv-hover]{outline:2px solid #005bd3!important;outline-offset:2px;cursor:crosshair!important}
[data-pv-match]{outline:2px dashed rgba(252,76,2,.7)!important;outline-offset:2px}
`;

/**
 * Custom CSS for one section, like Chopi's: a VS Code-like editor on the left,
 * the live section on the right. In Select mode a click on the preview adds a
 * rule for that part; its layers can then be stepped through.
 */
export function CustomCssPanel({
  value,
  vocabulary,
  root,
  previewHtml,
  device,
  onChange,
}: {
  value: string;
  vocabulary: CssVocabulary;
  root: string;
  previewHtml: string;
  device: PreviewDevice;
  onChange: (css: string) => void;
}) {
  const starter = starterCss(root);
  const [draft, setDraft] = useState(value || starter);
  const [problems, setProblems] = useState<CssProblem[]>([]);
  const [theme, setTheme] = useState<EditorTheme>("light");
  const [mode, setMode] = useState<"preview" | "select">("select");
  const [picked, setPicked] = useState<{ layers: Layer[]; index: number; scope: "all" | "one" } | null>(null);
  const [copied, setCopied] = useState(false);
  const editor = useRef<CssEditorHandle | null>(null);
  const doc = useRef<Document | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;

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
  const selectorRef = useRef(selector);
  selectorRef.current = selector;

  // Outline every element the current selector matches.
  const markMatches = useCallback((current: string | null) => {
    const target = doc.current;
    if (!target) return;
    target.querySelectorAll("[data-pv-match]").forEach((el) => el.removeAttribute("data-pv-match"));
    if (!current || modeRef.current !== "select") return;
    try {
      target.querySelectorAll(current).forEach((el) => el.setAttribute("data-pv-match", ""));
    } catch {
      // An unfinished selector.
    }
  }, []);
  useEffect(() => markMatches(selector), [selector, mode, markMatches]);

  // The CSS goes straight into the preview (scoped like on the store): no
  // reload, so the section keeps its state and the picked part stays marked.
  const liveCss = useRef("");
  liveCss.current = scopeCss(value, "PREVIEW");
  const paint = useCallback((target: Document | null) => {
    if (!target?.body) return;
    let style = target.getElementById("pv-live-css");
    if (!style) {
      style = target.createElement("style");
      style.id = "pv-live-css";
      target.body.appendChild(style);
    }
    if (style.textContent !== liveCss.current) style.textContent = liveCss.current;
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => {
      paint(doc.current);
      markMatches(selectorRef.current);
    }, 60);
    return () => window.clearTimeout(id);
  }, [value, paint]); // eslint-disable-line react-hooks/exhaustive-deps

  const attach = useCallback(
    (target: Document) => {
      doc.current = target;
      paint(target);
      // The same page can be reported twice (load + hydration catch-up): wire it once.
      const marked = target as Document & { __pvPick?: boolean };
      if (marked.__pvPick) return;
      marked.__pvPick = true;
      // The preview is a whole page: start the screen at the section.
      const screen = (target.defaultView?.frameElement as HTMLElement | null)?.closest<HTMLElement>(".pv-css__screen");
      const section = target.querySelector<HTMLElement>("[data-ps-widget]");
      if (screen && section && screen.scrollTop === 0) {
        const top = section.getBoundingClientRect().top;
        if (top > screen.clientHeight * 0.5) screen.scrollTop = Math.max(0, top - 80);
      }
      const style = target.createElement("style");
      style.textContent = PICK_STYLE;
      target.head.appendChild(style);
      let hovered: Element | null = null;
      target.addEventListener("mouseover", (event) => {
        if (modeRef.current !== "select") return;
        hovered?.removeAttribute("data-pv-hover");
        hovered = (event.target as Element).closest(".ps *, .ps");
        hovered?.setAttribute("data-pv-hover", "");
      });
      target.addEventListener("mouseleave", () => hovered?.removeAttribute("data-pv-hover"));
      target.addEventListener(
        "click",
        (event) => {
          if (modeRef.current !== "select") return;
          const element = (event.target as Element).closest(".ps *, .ps");
          if (!element) return;
          event.preventDefault();
          event.stopPropagation();
          const layers = layersOf(element);
          if (!layers.length) return;
          const next = { layers, index: layers.length - 1, scope: "all" as const };
          setPicked(next);
          editor.current?.addRule(layers[next.index].all);
        },
        true,
      );
      markMatches(selectorRef.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [markMatches, paint],
  );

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
      const typing = (event.target as HTMLElement).closest?.(".cm-editor, input, textarea, select");
      if (typing || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(picked.layers.length - 1, picked.index + (event.key === "ArrowUp" ? -1 : 1)));
      if (index !== picked.index) repick({ index });
    };
    // Also inside the preview: focus stays there after a pick.
    const frameDoc = doc.current;
    window.addEventListener("keydown", onKey);
    frameDoc?.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      frameDoc?.removeEventListener("keydown", onKey);
    };
  });

  const copy = async (text: string) => {
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else shopify.toast.show("Couldn't copy: select the text instead");
  };

  // The phone fills the stage's height (tools sit beside it), like Chopi.
  const phoneScale = Math.min(0.8, 680 / (device.height + 24));
  const errors = problems.filter((problem) => problem.severity === "error");
  const warnings = problems.length - errors.length;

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
              section.css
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
              onChange(css === starter ? "" : css);
            }}
            onProblems={setProblems}
            handleRef={(handle) => {
              editor.current = handle;
            }}
          />
          <div className="pv-css__status">
            <span className={errors.length ? "is-error" : ""}>⊗ {errors.length}</span>
            <span className={warnings ? "is-warning" : ""}>⚠ {warnings}</span>
            <span className="pv-css__status-fill">
              {errors[0]?.message ?? (warnings ? "Hover the marks for details" : "No problems")}
            </span>
            <span className={draft.length > CUSTOM_CSS_MAX ? "is-error" : ""}>
              {draft.length.toLocaleString()} / {CUSTOM_CSS_MAX.toLocaleString()}
            </span>
            <span>CSS</span>
          </div>
        </div>
        <p className="pv-css__note">
          Only this section is styled, and only this version of it (its ID). Your rules win over the settings in the
          editor. Save puts them on your store; ⌘S works too.
        </p>
      </div>

      <aside className="pv-css__phone pv-css__stage" aria-label="Live preview">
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
              <strong>Try your section</strong>
              <p>Click and hover it like a shopper. Switch to Select to style any part.</p>
            </div>
          ) : !picked || !selector ? (
            <div className="pv-css__card pv-css__card--quiet">
              <strong>Pick a part</strong>
              <p>Hover the section and click anything. Its selector is added to your CSS, ready to style.</p>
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
                  All alike <span>{doc.current && layer ? countMatches(doc.current, layer.all) : 0}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={picked.scope === "one"}
                  disabled={!layer?.one}
                  title={layer?.one ? "Only this one" : "This part can't be told apart from the others like it"}
                  onClick={() => repick({ scope: "one" })}
                >
                  Just this
                </button>
              </div>
              <div className="pv-css__selector-box">
                <code className="pv-css__selector">{selector}</code>
                <button
                  type="button"
                  className={`pv-css__copy${copied ? " is-copied" : ""}`}
                  aria-label={copied ? "Copied" : "Copy selector"}
                  onClick={() => copy(selector)}
                >
                  <Icon name={copied ? "check" : "copy"} size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="pv-css__device" style={{ ["--pv-dev-w" as string]: `${device.width > 500 ? 560 : Math.round((device.width + 24) * phoneScale)}px` }}>
          {device.width > 500 ? (
            <div className="pv-browser" key={device.id}>
              <div className="pv-browser__bar">
                <span className="pv-browser__dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="pv-browser__url">{deviceLabel(device)}</span>
              </div>
              <div className="pv-css__screen" style={{ height: Math.round(device.height * (536 / device.width)) }}>
                <PreviewFrame html={previewHtml} width={device.width} live title="Section preview" onDocument={attach} />
              </div>
            </div>
          ) : (
            // A real phone screen (its own height, scrolls inside), scaled to fit like Chopi's.
            <div className="pv-css__phonebox" style={{ height: Math.round((device.height + 24) * phoneScale) }}>
              <div className="pv-phone" key={device.id} style={{ width: device.width + 24, boxSizing: "border-box", transform: `scale(${phoneScale})` }}>
                <div className="pv-phone__screen pv-css__screen" style={{ height: device.height }}>
                  <PreviewFrame html={previewHtml} width={device.width} fit={false} live minHeight={device.height} title="Section preview" onDocument={attach} />
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
