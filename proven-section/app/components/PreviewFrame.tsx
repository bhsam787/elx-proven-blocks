import { useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Shows a rendered storefront block in an iframe. The page is laid out at
 * `width` (a real desktop or phone width) and scaled down to fit, and the
 * frame grows with its content.
 *
 * `live` (the editor's preview) loads new HTML into a second, hidden frame and
 * swaps it in once it has loaded: no blank flash, and every update is a fresh
 * page, so section scripts (which only run once per page) mount again.
 */
export function PreviewFrame({
  html,
  width = 1200,
  fit = true,
  minHeight = 120,
  maxHeight,
  contain,
  live = false,
  title = "Preview",
  className = "",
  onDocument,
}: {
  html: string;
  width?: number;
  fit?: boolean;
  minHeight?: number;
  maxHeight?: number;
  /** Thumbnails: shrink further so the whole page fits this height, centered. */
  contain?: number;
  live?: boolean;
  title?: string;
  className?: string;
  /** Called with the preview's document each time a new one is shown. */
  onDocument?: (doc: Document) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const frames = [useRef<HTMLIFrameElement>(null), useRef<HTMLIFrameElement>(null)];
  const [scale, setScale] = useState(1);
  const [boxWidth, setBoxWidth] = useState(0);
  const [height, setHeight] = useState(minHeight);
  // Two slots: the shown page and the one loading behind it.
  const [docs, setDocs] = useState<[string, string | null]>([html, null]);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;
  const latest = useRef(html);
  const observers = useRef<ResizeObserver[]>([]);
  const onDocumentRef = useRef(onDocument);
  onDocumentRef.current = onDocument;

  useIsoLayoutEffect(() => {
    if (!fit || !wrap.current) return;
    const element = wrap.current;
    const update = () => {
      setScale(Math.min(1, element.clientWidth / width));
      setBoxWidth(element.clientWidth);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit, width]);

  const measure = (index: number) => {
    if (index !== activeRef.current) return;
    const doc = frames[index].current?.contentDocument;
    if (!doc?.documentElement) return;
    // contain: the body's own height (the page's can't shrink below the frame's).
    const content = contain ? doc.body.scrollHeight : doc.documentElement.scrollHeight;
    setHeight(Math.max(contain ? 40 : minHeight, Math.ceil(content)));
  };

  /** A frame finished loading: make it the shown one and follow its height. */
  const shown = (index: number) => {
    const frame = frames[index].current;
    const win = frame?.contentWindow as (Window & typeof globalThis) | null;
    const doc = frame?.contentDocument;
    if (!win || !doc?.body || !doc.body.childElementCount) return;
    // The frame grows with its content: never a scrollbar inside it.
    doc.documentElement.style.overflow = "hidden";
    activeRef.current = index;
    setActive(index);
    observers.current.forEach((observer) => observer.disconnect());
    const observer = new win.ResizeObserver(() => measure(index));
    observer.observe(doc.body);
    observers.current = [observer];
    measure(index);
    // Images and fonts change the height after load.
    win.setTimeout(() => measure(index), 300);
    win.setTimeout(() => measure(index), 1200);
    onDocumentRef.current?.(doc);
  };

  // A server-rendered iframe can finish loading before React hydrates, so
  // its load event is missed: catch up on mount.
  useEffect(() => {
    const doc = frames[0].current?.contentDocument;
    if (doc?.readyState === "complete" && doc.body?.childElementCount) shown(0);
    return () => observers.current.forEach((observer) => observer.disconnect());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live mode: load the new HTML behind the shown page.
  const lastHtml = useRef(html);
  const loads = useRef(0);
  useEffect(() => {
    if (!live || html === lastHtml.current) return;
    lastHtml.current = html;
    // Each render gets its own document: going back to an earlier HTML (undo) would
    // otherwise leave the hidden slot's srcDoc unchanged, so it never loads or swaps in.
    const doc = `${html}<!--pv-${++loads.current}-->`;
    latest.current = doc;
    const back = activeRef.current === 0 ? 1 : 0;
    setDocs((current) => {
      const next: [string, string | null] = [current[0], current[1]];
      next[back] = doc;
      return next;
    });
  }, [html, live]);

  const onLoad = (index: number) => {
    // Only the newest page is shown (an older one finishing late is ignored).
    if (live && docs[index] !== latest.current) return;
    shown(index);
  };

  // contain: the smaller of "fit the width" and "fit the whole page in the box".
  const fitScale = contain ? Math.min(scale, contain / height) : scale;
  const offset = contain && boxWidth ? Math.max(0, (boxWidth - width * fitScale) / 2) : 0;
  const visibleHeight = maxHeight ? Math.min(height * fitScale, maxHeight) : height * fitScale;
  const style = (index: number): React.CSSProperties => ({
    width,
    height,
    transform: fitScale === 1 && !offset ? undefined : `translateX(${offset}px) scale(${fitScale})`,
    ...(index === active ? {} : { position: "absolute", inset: "0 auto auto 0", visibility: "hidden", pointerEvents: "none" }),
  });
  return (
    <div ref={wrap} className={`pv-frame ${className}`} style={{ height: visibleHeight, position: "relative" }}>
      <iframe
        ref={frames[0]}
        title={title}
        srcDoc={live ? docs[0] : html}
        onLoad={() => onLoad(0)}
        scrolling="no"
        data-active={active === 0 ? "" : undefined}
        aria-hidden={active !== 0}
        style={style(0)}
      />
      {live && docs[1] !== null && (
        <iframe
          ref={frames[1]}
          title={title}
          srcDoc={docs[1]}
          onLoad={() => onLoad(1)}
          scrolling="no"
          data-active={active === 1 ? "" : undefined}
          aria-hidden={active !== 1}
          tabIndex={active === 1 ? undefined : -1}
          style={style(1)}
        />
      )}
    </div>
  );
}
