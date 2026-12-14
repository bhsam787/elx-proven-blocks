import { useEffect, useRef } from "react";
import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import { CANVAS_WIDTH } from "../../../packages/cart-core/src/canvas";
import { CANVAS_CSS, renderCanvas, type CanvasRenderContext } from "../../../packages/cart-renderer/src/canvas";

/**
 * A canvas block rendered by the storefront renderer into its own shadow
 * root, `width` px wide (it scales by itself). Not interactive.
 * `crop` shows only that part (canvas units), e.g. one element in a tile.
 */
export function CanvasPreview({
  block,
  context,
  tokenVars,
  width,
  crop,
  background,
}: {
  block: CanvasBlock;
  context: CanvasRenderContext;
  tokenVars: string;
  width: number;
  crop?: { x: number; y: number; w: number; h: number };
  background?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const scale = crop ? width / crop.w : width / CANVAS_WIDTH;
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CANVAS_CSS} :host{display:block} .elx-root{${tokenVars}} .elx-root *{pointer-events:none}</style><div class="elx-root" style="width:${Math.round(CANVAS_WIDTH * scale)}px">${renderCanvas(block, { ...context, editor: true })}</div>`;
  }, [block, context, tokenVars, scale]);
  return (
    <span
      className="cvx-preview"
      style={{
        width: crop ? width : CANVAS_WIDTH * scale,
        height: (crop ? crop.h : block.height) * scale,
        background,
      }}
    >
      <span ref={host} style={{ display: "block", marginLeft: crop ? -crop.x * scale : 0, marginTop: crop ? -crop.y * scale : 0 }} />
    </span>
  );
}
