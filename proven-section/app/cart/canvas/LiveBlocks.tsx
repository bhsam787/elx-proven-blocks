import { useEffect, useRef, useState } from "react";
import type { Block, CartDesign } from "../../../packages/cart-core/src/types";
import { mountPreview } from "../../../packages/cart-renderer/src/preview";
import { sampleCart as demoCart } from "../../../packages/cart-renderer/src/sample";
import { BLOCK_META } from "../design";
import { moneyFormatFor } from "../Preview";
import { sampleCards, sampleCart, type PreviewProduct } from "../sample";

/**
 * The drawer's other blocks (cart lines, rewards, footer…) between the canvas
 * sections in the canvas editor: rendered by the storefront renderer as they
 * look in the drawer, read-only (they're edited in the cart editor).
 */
export function LiveBlocks({
  design,
  blocks,
  zone,
  width,
  scale,
  store,
  currency,
}: {
  design: CartDesign;
  blocks: Block[];
  zone: "body" | "footer";
  /** Drawer width, px. */
  width: number;
  /** Screen px per drawer px. */
  scale: number;
  store: { products: PreviewProduct[]; moneyFormat?: string };
  currency: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const key = blocks.map((block) => block.id).join(",");

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const only: CartDesign = { ...design, body: zone === "body" ? blocks : [], footer: zone === "footer" ? blocks : [], empty: [] };
    const products = store.products.length ? store.products : null;
    const handle = mountPreview(element, only, {
      device: width < 600 ? "phone" : "desktop",
      interactive: false,
      shell: false,
      fragment: true,
      products: products ? sampleCards(products) : undefined,
      cart: products ? sampleCart(products, currency) : demoCart("full", { currency }),
      moneyFormat: moneyFormatFor(currency, store.moneyFormat),
      currency,
    });
    const measure = new ResizeObserver(() => setHeight(element.offsetHeight));
    measure.observe(element);
    return () => {
      measure.disconnect();
      handle.destroy();
    };
    // Blocks outside the canvases don't change in this editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, zone, width]);

  const names = blocks.map((block) => block.name || BLOCK_META[block.type]?.label || block.type).join(" · ");
  return (
    <div className="cvx-live" style={{ width: width * scale, height: height ? height * scale : undefined }}>
      <div ref={host} className="cvx-live__host" style={{ width, transform: `scale(${scale})` }} />
      <span className="cvx-live__tag">
        <s-icon type="lock" size="small" />
        {names} · edit in the cart editor
      </span>
    </div>
  );
}
