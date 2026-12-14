/**
 * Live preview of a cart drawer with the storefront renderer
 * (packages/cart-renderer `mountPreview`: same renderer and behavior as the
 * store, in a shadow root, with an in-memory cart), in a phone or desktop frame.
 *
 * - Highlight: a hovered setting / list row outlines `[data-elx-block="<id>"]`.
 * - Selected: the block whose settings are open (`handle.select`).
 * - Select mode: a click on the drawer reports the block (`onSelect`).
 */
import { useEffect, useMemo, useRef, useState } from "react";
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
  const [visible, setVisible] = useState(!lazy);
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

  useEffect(() => {
    const element = outer.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    setWidth(element.clientWidth);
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
    if (now.selected) mounted.select(now.selected);
    return () => {
      mounted.destroy();
      if (handle.current === mounted) handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, cards, cart, format, locale, currency, fit]);

  useEffect(() => {
    handle.current?.update(design);
  }, [design]);
  useEffect(() => {
    handle.current?.setDevice(device);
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
    // Bring it into view inside the drawer's scroll area.
    const target = highlight ?? selected;
    if (!target || fit !== "pane") return;
    const element = root.querySelector<HTMLElement>(blockSelector(target));
    const scroller = element?.closest<HTMLElement>(".elx-body");
    if (element && scroller) {
      const top = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      if (top < scroller.scrollTop || top + element.offsetHeight > scroller.scrollTop + scroller.clientHeight)
        scroller.scrollTo({ top: Math.max(0, top - 24), behavior: "smooth" });
    }
  }, [highlight, selected, design, fit]);

  const s = width ? Math.min(1, width / size.width) : 0.3;
  return (
    <div ref={outer} className={`pvc-frame pvc-frame--${device} pvc-frame--${fit}`} style={{ height: Math.round(size.height * s) }}>
      <div
        className="pvc-frame__screen"
        style={{ width: size.width, height: size.height, left: Math.max(0, (width - size.width * s) / 2), transform: `scale(${s})` }}
        role={fit === "card" ? "img" : "region"}
        aria-label={title}
      >
        <div ref={host} className="pvc-frame__host" />
      </div>
    </div>
  );
}
