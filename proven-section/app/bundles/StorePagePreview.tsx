/**
 * The bundle editor's "On a page" preview: the merchant's own store page (theme look,
 * header, footer, this product) with the real storefront widget under the buy button,
 * like the section editor. Renders on the server (/app/api/bundle-page) a moment after
 * each change; the outline of the part being edited is painted into the page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { Bundle } from "../../packages/bundle-core/src/types";
import { DevicePreview } from "../components/DevicePreview";
import { compileForPreview, fillForPreview, referencedIds, type CatalogProduct } from "./lib";

const asPage = (product: CatalogProduct) => ({
  id: product.id,
  title: product.title,
  image: product.image ?? null,
  price: product.price,
  compareAt: product.compareAt ?? null,
  variants: product.variants.map((variant) => ({ id: variant.id, title: variant.title, price: variant.price, compareAt: variant.compareAt ?? null, available: variant.available })),
});

export function StorePagePreview({
  bundle,
  code,
  catalog,
  productId,
  device,
  moneyFormat,
  currency,
  locale,
  highlight,
  title,
  onFrame,
}: {
  bundle: Bundle;
  code: string;
  catalog: CatalogProduct[];
  productId: string;
  device: "desktop" | "phone";
  moneyFormat: string;
  currency: string;
  locale?: string;
  highlight: string | null;
  title: string;
  /** Tells the editor the page changed (ELX moves along). */
  onFrame?: () => void;
}) {
  const render = useFetcher<{ html: string | null }>();
  const [html, setHtml] = useState("");
  const pool = useMemo(() => catalog.filter((product) => product.variants.length || product.price), [catalog]);
  const request = useMemo(() => {
    const filled = fillForPreview(bundle, pool);
    const page = pool.find((product) => product.id === productId) ?? pool[0];
    const wanted = new Set(referencedIds(filled));
    // Box and set previews fill sample products from the pool: send what the bundle now uses.
    const products = pool.filter((product) => wanted.has(product.id) && product.id !== page?.id).slice(0, 60);
    return page
      ? JSON.stringify({ bundle: compileForPreview(filled, code, locale), product: asPage(page), products: products.map(asPage), moneyFormat, currency, locale })
      : "";
  }, [bundle, pool, productId, code, locale, moneyFormat, currency]);

  useEffect(() => {
    if (!request) return;
    const timer = window.setTimeout(() => render.submit(request, { method: "post", action: "/app/api/bundle-page", encType: "application/json" }), html ? 260 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
  useEffect(() => {
    if (render.data?.html) setHtml(render.data.html);
  }, [render.data]);

  // Outline the part being edited inside the store page (the widget marks its parts with data-part).
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const paint = () => {
      wrap.current?.querySelectorAll<HTMLIFrameElement>("iframe").forEach((frame) => {
        const doc = frame.contentDocument;
        if (!doc) return;
        doc.querySelectorAll(".elx-bd .is-hl").forEach((element) => element.classList.remove("is-hl"));
        if (highlight) doc.querySelectorAll(`.elx-bd [data-part="${CSS.escape(highlight)}"]`).forEach((element) => element.classList.add("is-hl"));
      });
      onFrame?.();
    };
    const timers = [60, 400, 1000].map((ms) => window.setTimeout(paint, ms));
    return () => timers.forEach(clearTimeout);
  }, [highlight, html, device, onFrame]);

  return (
    <div ref={wrap} className="pvb-page">
      {html ? (
        <DevicePreview html={html} device={device === "phone" ? "mobile" : "desktop"} title={title} live />
      ) : (
        <div className="pvb-page__load">
          <s-spinner accessibilityLabel="Loading your store page" />
          <s-text color="subdued">Loading your store page…</s-text>
        </div>
      )}
      {render.state !== "idle" && html && (
        <span className="pvb-page__busy">
          <s-spinner size="base" accessibilityLabel="Updating preview" />
        </span>
      )}
    </div>
  );
}
