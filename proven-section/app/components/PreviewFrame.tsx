import { useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Shows a rendered storefront block in an iframe. The page is laid out at
 * `width` (a real desktop or phone width) and scaled down to fit, and the
 * frame grows with its content. `live` swaps new HTML in place, without the
 * blank flash of a reload (the editor's preview).
 */
export function PreviewFrame({
  html,
  width = 1200,
  fit = true,
  minHeight = 120,
  maxHeight,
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
  live?: boolean;
  title?: string;
  className?: string;
  /** Called with the preview's document each time it's (re)written. */
  onDocument?: (doc: Document) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(minHeight);
  const [initial] = useState(html);
  const loaded = useRef(false);
  /** The HTML the frame shows right now (live mode). */
  const written = useRef(html);

  useIsoLayoutEffect(() => {
    if (!fit || !wrap.current) return;
    const element = wrap.current;
    const update = () => setScale(Math.min(1, element.clientWidth / width));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit, width]);

  const measure = () => {
    const doc = frame.current?.contentDocument;
    if (!doc?.documentElement) return;
    setHeight(Math.max(minHeight, Math.ceil(doc.documentElement.scrollHeight)));
  };

  const watch = () => {
    loaded.current = true;
    const root = frame.current?.contentDocument?.documentElement;
    // The frame grows with its content: never a scrollbar inside it.
    if (root) root.style.overflow = "hidden";
    const win = frame.current?.contentWindow as (Window & typeof globalThis) | null;
    const doc = frame.current?.contentDocument;
    if (!win || !doc?.body) return;
    measure();
    onDocument?.(doc);
    const observer = new win.ResizeObserver(measure);
    observer.observe(doc.body);
    // Images and fonts change the height after load.
    win.setTimeout(measure, 300);
    win.setTimeout(measure, 1200);
  };

  // A server-rendered iframe can finish loading before React hydrates, so
  // its load event is missed: catch up on mount.
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (doc?.readyState === "complete" && doc.body?.childElementCount) watch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live mode: write new HTML into the loaded document.
  useEffect(() => {
    if (!live || !loaded.current || html === written.current) return;
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    written.current = html;
    doc.open();
    doc.write(html);
    doc.close();
    watch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, live]);

  const shown = maxHeight ? Math.min(height * scale, maxHeight) : height * scale;
  return (
    <div
      ref={wrap}
      className={`pv-frame ${className}`}
      style={{ height: shown }}
    >
      <iframe
        ref={frame}
        title={title}
        srcDoc={live ? initial : html}
        onLoad={watch}
        scrolling="no"
        style={{
          width,
          height,
          transform: scale === 1 ? undefined : `scale(${scale})`,
        }}
      />
    </div>
  );
}
