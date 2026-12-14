import { useCallback, useEffect, useRef, useState } from "react";
import type { CartDesign } from "../../../packages/cart-core/src/types";
import { CART_CSS_MAX, cleanCartCss } from "../../../packages/cart-core/src/customCss";
import { walkElements, elementLabel, type CanvasElement } from "../../../packages/cart-core/src/canvas";
import { mountPreview, type PreviewHandle } from "../../../packages/cart-renderer/src/preview";
import { Icon } from "../../components/Icon";
import { CssCodeEditor, type CssEditorHandle, type CssVocabulary, type EditorTheme } from "../../css/CssCodeEditor";
import type { CssProblem } from "../../css/cssTools";
import { countMatches, layersOf, type Layer } from "./selectors";

const THEME_KEY = "elx-proven:css-theme";

/** The studio previews the drawer alone (mountPreview's default, no store page): phones at 390px, desktop at the drawer's own width. */
export type CartPreviewDevice = "desktop" | "phone";
const PHONE = { width: 390, height: 844 };
const DESKTOP_HEIGHT = 760;
/** Largest preview the side column shows, px. */
const FIT = { width: 420, height: 680 };

const STARTER = `/* Custom CSS for your cart drawer. It lives inside the drawer only and never touches your theme.
   Type "." to see the drawer's parts, or "var(--elx-" for its colors.
   Tip: switch the preview to Select and click any part.
   Example:
   .elx-card__title { letter-spacing: .02em; }
*/
`;

const PICK_STYLE = `
[data-pv-hover]{outline:2px solid #005bd3!important;outline-offset:2px;cursor:crosshair!important}
[data-pv-match]{outline:2px dashed rgba(0,91,211,.6)!important;outline-offset:2px}
`;

/**
 * Custom CSS for the cart drawer, like the section CSS studio: a VS Code-like
 * editor on the left, the real drawer (shadow root, sample cart) on the
 * right. In Select mode a click on the drawer adds a rule for that part; its
 * layers can then be stepped through (↑ ↓) and scoped to one block.
 */
export function CartCssPanel({
  value,
  design,
  vocabulary,
  device,
  moneyFormat,
  onChange,
}: {
  value: string;
  design: CartDesign;
  vocabulary: CssVocabulary;
  device: CartPreviewDevice;
  moneyFormat?: string;
  onChange: (css: string) => void;
}) {
  const [draft, setDraft] = useState(value || STARTER);
  const [problems, setProblems] = useState<CssProblem[]>([]);
  const [theme, setTheme] = useState<EditorTheme>("light");
  const [mode, setMode] = useState<"preview" | "select">("select");
  const [picked, setPicked] = useState<{ layers: Layer[]; index: number; scope: "all" | "one" } | null>(null);
  const [copied, setCopied] = useState(false);
  const [, setTick] = useState(0);
  const editor = useRef<CssEditorHandle | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<PreviewHandle | null>(null);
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

  /** Canvas layer names, for the layer list. */
  const layerNames = useRef(new Map<string, string>());
  useEffect(() => {
    const names = new Map<string, string>();
    for (const block of [...design.body, ...design.footer, ...design.empty])
      if (block.type === "canvas") walkElements(block.children, (element: CanvasElement) => names.set(element.id, elementLabel(element)));
    layerNames.current = names;
  }, [design]);

  const shadow = () => host.current?.shadowRoot ?? null;

  const markMatches = useCallback((current: string | null) => {
    const root = shadow();
    if (!root) return;
    root.querySelectorAll("[data-pv-match]").forEach((element) => element.removeAttribute("data-pv-match"));
    if (!current || modeRef.current !== "select") return;
    try {
      root.querySelectorAll(current).forEach((element) => element.setAttribute("data-pv-match", ""));
    } catch {
      // An unfinished selector.
    }
  }, []);
  useEffect(() => markMatches(selector), [selector, mode, markMatches]);

  // The merchant's CSS goes straight into the drawer's shadow root (cleaned like on the store).
  const paint = useCallback((css: string) => {
    const root = shadow();
    if (!root) return;
    let style = root.getElementById("elx-live-css") as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = "elx-live-css";
      root.appendChild(style);
    }
    const next = cleanCartCss(css) + PICK_STYLE;
    if (style.textContent !== next) style.textContent = next;
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => {
      paint(value);
      markMatches(selectorRef.current);
    }, 60);
    return () => window.clearTimeout(id);
  }, [value, paint, markMatches]);

  // Mount the real drawer once per device; the CSS is painted on top.
  const phone = device === "phone";
  const size = phone ? PHONE : { width: Math.min(720, Math.max(300, Math.round(design.behavior?.width || 420))), height: DESKTOP_HEIGHT };
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const handle = mountPreview(element, { ...design, customCss: undefined }, {
      device: phone ? "phone" : "desktop",
      interactive: true,
      selectMode: modeRef.current === "select",
      moneyFormat,
    });
    preview.current = handle;
    paint(value);
    return () => {
      handle.destroy();
      preview.current = null;
    };
    // The design doesn't change in the studio; the CSS is painted separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, size.width]);
  useEffect(() => preview.current?.setSelectMode(mode === "select"), [mode]);

  // Hover outline and click-to-pick inside the shadow root.
  useEffect(() => {
    const root = shadow();
    if (!root) return;
    let hovered: Element | null = null;
    const onOver = (event: Event) => {
      if (modeRef.current !== "select") return;
      hovered?.removeAttribute("data-pv-hover");
      hovered = (event.target as Element).closest?.(".elx *") ?? null;
      hovered?.setAttribute("data-pv-hover", "");
    };
    const onOut = () => hovered?.removeAttribute("data-pv-hover");
    const onClick = (event: Event) => {
      if (modeRef.current !== "select") return;
      const element = (event.target as Element).closest?.(".elx *, .elx");
      if (!element) return;
      const layers = layersOf(element, (id) => layerNames.current.get(id));
      if (!layers.length) return;
      const next = { layers, index: layers.length - 1, scope: "all" as const };
      setPicked(next);
      editor.current?.addRule(layers[next.index].all);
    };
    root.addEventListener("mouseover", onOver);
    root.addEventListener("mouseleave", onOut, true);
    root.addEventListener("click", onClick, true);
    return () => {
      root.removeEventListener("mouseover", onOver);
      root.removeEventListener("mouseleave", onOut, true);
      root.removeEventListener("click", onClick, true);
    };
  }, [phone, size.width]);

  // Counts for "All alike" need the rendered drawer.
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

  const scale = Math.min(1, FIT.width / size.width, FIT.height / size.height);
  const errors = problems.filter((problem) => problem.severity === "error");
  const warnings = problems.length - errors.length;
  const root = shadow();

  const screen = (
    <div
      ref={host}
      className="pv-cartcss__host"
      style={{ width: size.width, height: size.height, position: "relative", overflow: "hidden" }}
      data-elx-studio-preview
    />
  );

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
              cart-drawer.css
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
            <span className={draft.length > CART_CSS_MAX ? "is-error" : ""}>
              {draft.length.toLocaleString("en")} / {CART_CSS_MAX.toLocaleString("en")}
            </span>
            <span>CSS</span>
          </div>
        </div>
        <p className="pv-css__note">
          Styles only this cart drawer, inside its own shadow root: your theme is never touched. Your rules win over the editor&apos;s settings. Save
          keeps them in the draft; publish the drawer to put them on your store. ⌘S saves.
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
              <strong>Try your drawer</strong>
              <p>Change quantities, apply WELCOME10, add an upsell. Switch to Select to style any part.</p>
            </div>
          ) : !picked || !selector ? (
            <div className="pv-css__card pv-css__card--quiet">
              <strong>Pick a part</strong>
              <p>Hover the drawer and click anything. Its selector is added to your CSS, ready to style.</p>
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
                  All alike <span>{root && layer ? countMatches(root, layer.all) : 0}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={picked.scope === "one"}
                  disabled={!layer?.one}
                  title={layer?.one ? "Only in this block" : "This part can't be told apart from the others like it"}
                  onClick={() => repick({ scope: "one" })}
                >
                  This block only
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
        <div className="pv-css__device" style={{ ["--pv-dev-w" as string]: `${Math.round(size.width * scale)}px` }}>
          <div className="pv-cartcss__frame" style={{ width: Math.round(size.width * scale), height: Math.round(size.height * scale) }}>
            <div style={{ width: size.width, transform: `scale(${scale})`, transformOrigin: "0 0" }}>{screen}</div>
          </div>
          <p className="pv-cartcss__size">
            {phone ? "Phone" : "Desktop"} · {size.width}px wide{scale < 1 ? ` · shown at ${Math.round(scale * 100)}%` : ""}
          </p>
        </div>
      </aside>
    </div>
  );
}
