/**
 * Live preview of a cart drawer with the storefront renderer
 * (packages/cart-renderer `mountPreview`: same renderer and behavior as the
 * store, in a shadow root, with an in-memory cart), in a phone or desktop frame.
 *
 * - Highlight: a hovered setting / list row outlines `[data-elx-block="<id>"]`.
 * - Selected: the block whose settings are open (`handle.select`).
 * - Select mode: a click on the drawer reports the block (`onSelect`).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Cart, CartDesign } from "../../packages/cart-core/src/types";
import { mountPreview, type PreviewHandle, type PreviewSelection } from "../../packages/cart-renderer/src/preview";
import { sampleCart as demoCart } from "../../packages/cart-renderer/src/sample";
import { sampleCards, sampleCart, type PreviewProduct } from "./sample";

export type PreviewDevice = "desktop" | "phone";

/** Drawer only (no store page): phone = a 390 px screen; desktop = the drawer at its own width. */
const sizeOf = (device: PreviewDevice, design: CartDesign) =>
  device === "phone"
    ? { width: 390, height: 780 }
    : { width: Math.max(340, Math.min(600, Number(design.behavior.width) || 420)), height: 760 };

/** A money format for a currency when the shop's isn't known. */
export function moneyFormatFor(currency: string, shopFormat?: string) {
  if (shopFormat) return shopFormat;
  try {
    const parts = new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).formatToParts(1);
    const symbol = parts.find((part) => part.type === "currency")?.value ?? "$";
    return `${symbol}{{amount}}`;
  } catch {
    return "${{amount}}";
  }
}

const HL_ID = "pvc-hl";
const blockSelector = (id: string) =>
  id === "footer" ? ".elx-footer" : id === "drawer" ? ".elx-drawer" : `[data-elx-block="${id.replace(/["\\]/g, "")}"]`;

// Measure before the first paint in the browser (useLayoutEffect warns on the server).
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function CartPreview({
  design,
  products,
  currency,
  moneyFormat,
  device,
  empty = false,
  cart: cartOverride,
  locale,
  fit = "pane",
  fill = false,
  lazy = false,
  title,
  highlight = null,
  selected = null,
  selecting = false,
  onSelect,
}: {
  design: CartDesign;
  /** The merchant's products ("My store"); null = the Northwind demo store. */
  products: PreviewProduct[] | null;
  currency: string;
  moneyFormat?: string;
  device: PreviewDevice;
  empty?: boolean;
  /** A specific sample cart (e.g. one above the rewards goals); wins over `products` / `empty`. */
  cart?: Cart;
  /** Show the drawer in this language (translations applied). */
  locale?: string;
  /** "pane": as wide as the parent, interactive; "card": a gallery thumbnail. */
  fit?: "pane" | "card";
  /** Take the parent's height too (it must be positioned and have one): the drawer gets shorter, its footer stays in view. */
  fill?: boolean;
  /** Render only once scrolled near. */
  lazy?: boolean;
  title: string;
  highlight?: string | null;
  selected?: string | null;
  selecting?: boolean;
  onSelect?: (selection: PreviewSelection) => void;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<PreviewHandle | null>(null);
  const [width, setWidth] = useState(0);
  const [room, setRoom] = useState(0);
  const [visible, setVisible] = useState(!lazy);
  // Hidden until it's measured and the drawer is mounted, then it fades in:
  // no tiny first frame, no empty frame before the drawer appears.
  const [mounted, setMounted] = useState(false);
  const size = sizeOf(device, design);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const format = moneyFormatFor(currency, moneyFormat);
  const cards = useMemo(() => (products?.length ? sampleCards(products) : undefined), [products]);
  const cart = useMemo(
    () => cartOverride ?? (products?.length ? sampleCart(products, currency || "USD", empty) : demoCart(empty ? "empty" : "full", { currency: currency || undefined })),
    [cartOverride, products, currency, empty],
  );
  const latest = useRef({ design, device, selecting, selected });
  latest.current = { design, device, selecting, selected };
  /** The design and device the mounted preview shows. */
  const drawn = useRef<{ design: CartDesign; device: PreviewDevice } | null>(null);

  useIsoLayoutEffect(() => {
    const element = outer.current;
    if (!element) return;
    const measure = () => {
      setWidth(element.clientWidth);
      setRoom(element.clientHeight);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (visible || !outer.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setVisible(true), { rootMargin: "400px" });
    observer.observe(outer.current);
    return () => observer.disconnect();
  }, [visible]);

  // Mount (again when the sample data or the language changes).
  useEffect(() => {
    const element = host.current;
    if (!element || !visible) return;
    const now = latest.current;
    const mounted = mountPreview(element, now.design, {
      device: now.device,
      interactive: fit === "pane",
      selectMode: now.selecting,
      onSelect: (selection) => onSelectRef.current?.(selection),
      products: cards,
      cart,
      moneyFormat: format,
      locale,
      currency: currency || undefined,
      shell: false,
    });
    handle.current = mounted;
    drawn.current = { design: now.design, device: now.device };
    if (now.selected) mounted.select(now.selected);
    setMounted(true);
    return () => {
      mounted.destroy();
      if (handle.current === mounted) handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, cards, cart, format, locale, currency, fit]);

  // Right after a mount these are already drawn.
  useEffect(() => {
    if (!handle.current || !drawn.current || drawn.current.design === design) return;
    drawn.current.design = design;
    handle.current.update(design);
  }, [design]);
  useEffect(() => {
    if (!handle.current || !drawn.current || drawn.current.device === device) return;
    drawn.current.device = device;
    handle.current.setDevice(device);
  }, [device]);
  useEffect(() => {
    handle.current?.setSelectMode(selecting);
  }, [selecting]);
  useEffect(() => {
    handle.current?.select(selected);
  }, [selected, design]);

  // Hover highlight: our own style tag in the shadow root.
  useEffect(() => {
    const root = host.current?.shadowRoot;
    if (!root) return;
    let tag = root.getElementById(HL_ID);
    if (!tag) {
      tag = document.createElement("style");
      tag.id = HL_ID;
      root.appendChild(tag);
    }
    tag.textContent =
      // Drawer only: no dimmed page behind it.
      `.elx-overlay{background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}` +
      (highlight && highlight !== selected ? `${blockSelector(highlight)}{outline:2px dashed #005bd3!important;outline-offset:-2px}` : "");
    // Bring it into view: inside the drawer's scroll area AND in the pane/modal around the preview
    // (after scrolling down the settings, a change still shows the part it changed).
    const target = highlight ?? selected;
    if (!target || fit !== "pane") return;
    const element = root.querySelector<HTMLElement>(blockSelector(target));
    if (!element) return;
    const frame = requestAnimationFrame(() => {
      // 1. Inside the drawer's own scroll area.
      const scroller = element.closest<HTMLElement>(".elx-body");
      if (scroller) {
        const top = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        if (top < scroller.scrollTop || top + element.offsetHeight > scroller.scrollTop + scroller.clientHeight)
          scroller.scrollTo({ top: Math.max(0, top - 24), behavior: "smooth" });
      }
      // 2. The pane or modal column that scrolls the whole preview (never the admin page itself).
      let pane = outer.current?.parentElement ?? null;
      while (pane && pane !== document.body) {
        const overflow = getComputedStyle(pane).overflowY;
        if ((overflow === "auto" || overflow === "scroll") && pane.scrollHeight > pane.clientHeight) break;
        pane = pane.parentElement;
      }
      if (!pane || pane === document.body) return;
      window.setTimeout(() => {
        const box = pane!.getBoundingClientRect();
        const rect = element.getBoundingClientRect();
        if (rect.top < box.top + 12 || rect.bottom > box.bottom - 12) {
          const shift = rect.top < box.top + 12 ? rect.top - box.top - 24 : Math.min(rect.bottom - box.bottom + 24, rect.top - box.top - 24);
          pane!.scrollBy({ top: shift, behavior: "smooth" });
        }
      }, scroller ? 260 : 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [highlight, selected, design, fit]);

  const s = width ? Math.min(1, width / size.width) : 0.3;
  const height = fill && room ? room / s : size.height;
  const ready = width > 0 && mounted;
  return (
    <div
      ref={outer}
      className={`pvc-frame pvc-frame--${device} pvc-frame--${fit}`}
      // Before it's measured (server render, first paint) the frame already has its final height.
      style={fill ? { position: "absolute", inset: 0, width: "auto" } : width ? { height: Math.round(size.height * s) } : { aspectRatio: `${size.width} / ${size.height}`, maxHeight: size.height }}
    >
      <div
        className="pvc-frame__screen"
        style={{
          width: size.width,
          height,
          left: Math.max(0, (width - size.width * s) / 2),
          transform: `scale(${s})`,
          opacity: ready ? 1 : 0,
          transition: "opacity 0.2s ease",
        }}
        role={fit === "card" ? "img" : "region"}
        aria-label={title}
      >
        <div ref={host} className="pvc-frame__host" />
      </div>
    </div>
  );
}
