import { useCallback, useEffect, useRef, useState } from "react";
import { PreviewFrame } from "../components/PreviewFrame";
import { Icon } from "../components/Icon";
import { CssCodeEditor, type CssEditorHandle, type CssVocabulary, type EditorTheme } from "./CssCodeEditor";
import { CUSTOM_CSS_MAX, type CssProblem } from "./cssTools";
import { countMatches, layersOf, type Layer } from "./selectors";

const THEME_KEY = "elx-proven:css-theme";

export interface PreviewDevice {
  id: string;
  label: string;
  width: number;
}
export const PREVIEW_DEVICES: PreviewDevice[] = [
  { id: "desktop", label: "Desktop", width: 1280 },
  { id: "laptop", label: "MacBook", width: 1024 },
  { id: "tablet", label: "Tablet", width: 768 },
  { id: "mobile", label: "Mobile", width: 390 },
];

export const starterCss = (root: string) => `/* Custom CSS for this section only. It never touches your theme.
   Type "." to see the section's parts, or "var(--" for its colors.
   Tip: switch the preview to Select and click any part.
   Example:
   ${root} { border-radius: 20px; }
*/
`;

const PICK_STYLE = `
[data-pv-hover]{outline:2px solid #fc4c02!important;outline-offset:2px;cursor:crosshair!important}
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
  updating,
  onChange,
}: {
  value: string;
  vocabulary: CssVocabulary;
  root: string;
  previewHtml: string;
  device: PreviewDevice;
  updating: boolean;
  onChange: (css: string) => void;
}) {
  const starter = starterCss(root);
  const [draft, setDraft] = useState(value || starter);
  const [problems, setProblems] = useState<CssProblem[]>([]);
  const [theme, setTheme] = useState<EditorTheme>("light");
  const [mode, setMode] = useState<"preview" | "select">("select");
  const [picked, setPicked] = useState<{ layers: Layer[]; index: number } | null>(null);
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

  const selector = picked ? picked.layers[picked.index].all : null;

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

  const attach = useCallback(
    (target: Document) => {
      doc.current = target;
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
          const next = { layers, index: layers.length - 1 };
          setPicked(next);
          editor.current?.addRule(layers[next.index].all);
        },
        true,
      );
      markMatches(selector);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [markMatches],
  );

  const repick = (index: number) => {
    if (!picked) return;
    setPicked({ ...picked, index });
    editor.current?.changeRule(picked.layers[index].all);
  };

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
            {updating && <s-spinner size="base" accessibilityLabel="Updating preview" />}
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
              </div>
              <ol className="pv-css__tree" aria-label="Layers">
                {picked.layers.map((item, index) => (
                  <li key={`${item.all}-${index}`}>
                    <button
                      type="button"
                      aria-pressed={index === picked.index}
                      title={item.all}
                      style={{ paddingInlineStart: 8 + Math.min(index, 6) * 10 }}
                      onClick={() => repick(index)}
                    >
                      <span className="pv-css__node" aria-hidden="true" />
                      {item.label}
                    </button>
                  </li>
                ))}
              </ol>
              <div className="pv-css__card-head">
                <span>Applies to {doc.current ? countMatches(doc.current, selector) : 0} element(s)</span>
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
        <div className="pv-css__device">
          {device.width > 500 ? (
            <div className="pv-browser" style={{ width: "100%" }} key={device.id}>
              <div className="pv-browser__bar">
                <span className="pv-browser__dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="pv-browser__url">
                  {device.label} · {device.width}px
                </span>
              </div>
              <PreviewFrame html={previewHtml} width={device.width} live title="Section preview" onDocument={attach} />
            </div>
          ) : (
            <div className="pv-phone" style={{ width: device.width + 24 }} key={device.id}>
              <div className="pv-phone__screen">
                <PreviewFrame html={previewHtml} width={device.width} fit={false} live title="Section preview" onDocument={attach} />
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
