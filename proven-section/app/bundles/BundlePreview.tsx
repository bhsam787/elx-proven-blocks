/**
 * The live bundle widget in the admin: the storefront renderer
 * (`mountBundlePreview`) mounted in a host element. Used by the gallery cards
 * (lazy, static), the template preview dialog and the editor (interactive).
 */
import { useEffect, useRef, useState } from "react";
import type { Bundle } from "../../packages/bundle-core/src/types";
import { mountBundlePreview, type BundlePreviewHandle, type BundlePreviewOptions } from "../../packages/bundle-renderer/src/preview";
import { compileForPreview, fillForPreview, toPreviewProduct, type CatalogProduct } from "./lib";

export interface BundlePreviewProps {
  bundle: Bundle;
  code?: string;
  /** Products the preview may use: the page product first, then everything the bundle refers to. */
  catalog: CatalogProduct[];
  /** The product page's product (id); defaults to the bundle's first target product, else the first catalog product. */
  productId?: string | null;
  device: "desktop" | "phone";
  moneyFormat: string;
  currency: string;
  variant?: string;
  locale?: string;
  /** The widget's built-in words in that language (English when left out). */
  words?: Record<string, string>;
  interactive?: boolean;
  highlight?: string | null;
  /** Mount only once scrolled near (gallery cards). */
  lazy?: boolean;
  className?: string;
  label?: string;
}

export function BundlePreview({
  bundle,
  code = "PREVIEW",
  catalog,
  productId,
  device,
  moneyFormat,
  currency,
  variant,
  locale,
  words,
  interactive = false,
  highlight = null,
  lazy = false,
  className = "",
  label = "Bundle preview",
}: BundlePreviewProps) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<BundlePreviewHandle | null>(null);
  const [visible, setVisible] = useState(!lazy);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible) return;
    const element = host.current;
    if (!element || typeof IntersectionObserver === "undefined") return setVisible(true);
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  const pool = catalog.length ? catalog : [];
  const filled = fillForPreview(bundle, pool);
  const compiled = compileForPreview(filled, code, locale);
  const pageId = productId || bundle.target.productIds[0] || pool[0]?.id;
  const page = pool.find((product) => product.id === pageId) ?? pool[0];
  const options: BundlePreviewOptions | null = page
    ? {
        product: toPreviewProduct(page),
        products: Object.fromEntries(pool.map((product) => [product.id, toPreviewProduct(product)])),
        device,
        moneyFormat,
        currency,
        variant: variant ?? "main",
        interactive,
        highlight,
        words,
      }
    : null;

  // One mount per host; later renders only update.
  const hasOptions = Boolean(options);
  const latest = useRef({ compiled, options });
  latest.current = { compiled, options };
  useEffect(() => {
    const element = host.current;
    if (!visible || !element || !latest.current.options) return;
    try {
      handle.current = mountBundlePreview(element, latest.current.compiled, latest.current.options);
      setFailed(false);
    } catch (error) {
      console.error("Bundle preview failed", error);
      setFailed(true);
    }
    return () => {
      try {
        handle.current?.destroy();
      } catch {
        // Already gone.
      }
      handle.current = null;
    };
  }, [visible, hasOptions]);

  const key = JSON.stringify([compiled, options && { ...options, products: Object.keys(options.products) }]);
  useEffect(() => {
    if (!handle.current || !latest.current.options) return;
    try {
      handle.current.update(latest.current.compiled, latest.current.options);
    } catch (error) {
      console.error("Bundle preview update failed", error);
    }
  }, [key]);

  return (
    <div className={`pvb-preview pvb-preview--${device} ${className}`} aria-label={label} role="group">
      <div ref={host} className="pvb-preview__host" />
      {!options && <p className="pvb-preview__empty">Add a product to your store to see the preview.</p>}
      {failed && <p className="pvb-preview__empty">The preview couldn&apos;t load. Your bundle is fine: try reloading the page.</p>}
    </div>
  );
}
