import { useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Added to every card preview: content centered in the box, scrolls when taller, no scrollbar. */
const FRAME_CSS =
  "html{scrollbar-width:none}html::-webkit-scrollbar{display:none}" +
  "body,body.is-demo{min-height:100vh!important;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box}" +
  // Full-page (phone) previews: the section stands out from the demo page around it.
  // A thin outline and a soft halo: visible, not loud.
  ".ps-highlight{position:relative;outline:1.5px solid rgba(18,128,92,.5)!important;outline-offset:4px!important;border-radius:8px;box-shadow:0 0 0 5px rgba(18,128,92,.06)}";
/** Whole-page previews (phone/desktop cards): the page starts at the top and the main area fills short pages, so there is no blank band above the header. */
const PAGE_CSS = "body,body.is-demo{justify-content:flex-start!important}body>main.stage{flex:1 0 auto}";

/**
 * A live, clickable section preview inside a library card. The page is laid
 * out at `width` (narrow, so sections use their compact layout) and scaled a
 * little to fill the card, so text stays readable. Shoppers' interactions
 * work: tabs, swatches, Add to cart (demo cart), scrolling.
 */
/** `fit` never draws a section smaller than this share of its normal size (unreadable); taller ones are cut off below. */
const MIN_FIT = 0.65;

export function ThumbFrame({
  html,
  title,
  width = 420,
  height = 300,
  hug = true,
  fit = false,
  lazy = true,
  focus = false,
}: {
  html: string;
  title: string;
  width?: number;
  height?: number;
  /** The white box shrinks to the section's height (cards); off: it fills `height` (full preview). */
  hug?: boolean;
  /** With `hug`: a section taller than `height` is drawn smaller instead of being cut off. */
  fit?: boolean;
  lazy?: boolean;
  /** Scroll the page so the highlighted section (.ps-highlight) sits in the middle. */
  focus?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.75);
  // The section's own height (page px): the white box hugs it, up to `height`.
  const [content, setContent] = useState<number | null>(null);

  useIsoLayoutEffect(() => {
    const element = wrap.current;
    if (!element) return;
    const update = () => element.clientWidth && setScale(Math.min(1, element.clientWidth / width));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);

  const prepare = () => {
    const doc = frame.current?.contentDocument;
    const win = frame.current?.contentWindow as (Window & typeof globalThis) | null;
    if (!doc?.head || !win || doc.getElementById("pv-thumb-css")) return;
    const style = doc.createElement("style");
    style.id = "pv-thumb-css";
    style.textContent = focus ? FRAME_CSS + PAGE_CSS : FRAME_CSS;
    doc.head.appendChild(style);
    if (focus) {
      const center = () => {
        const target = doc.querySelector(".ps-highlight");
        if (!target) return;
        const rect = target.getBoundingClientRect();
        win.scrollTo({ top: Math.max(0, win.scrollY + rect.top + rect.height / 2 - win.innerHeight / 2) });
      };
      center();
      // Images above the section change its position as they load.
      win.setTimeout(center, 400);
    }
    if (!hug) return;
    const stage = doc.querySelector(".stage") ?? doc.body.firstElementChild;
    if (!stage) return;
    const measure = () => {
      const h = Math.ceil(stage.getBoundingClientRect().height);
      // Popups and fixed bars can leave the stage nearly empty: use the full box.
      setContent(h < 60 ? null : h);
    };
    measure();
    new win.ResizeObserver(measure).observe(stage);
  };

  // A srcdoc frame can finish loading before React hydrates: catch up.
  useEffect(() => {
    if (frame.current?.contentDocument?.readyState === "complete") prepare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = fit && hug && content ? Math.min(scale, Math.max(scale * MIN_FIT, height / content)) : scale;
  const box = hug && content ? Math.min(height, Math.ceil(content * shown)) : height;
  return (
    <div className="pv-thumbstage" style={{ height }}>
      <div ref={wrap} className="pv-thumbframe" style={{ height: box }}>
        <iframe
          ref={frame}
          title={title}
          srcDoc={html}
          loading={lazy ? "lazy" : undefined}
          onLoad={prepare}
          style={{ width, height: box / shown, transform: `scale(${shown})`, marginInlineStart: shown < scale ? `${((scale - shown) * width) / 2}px` : undefined }}
        />
      </div>
    </div>
  );
}
