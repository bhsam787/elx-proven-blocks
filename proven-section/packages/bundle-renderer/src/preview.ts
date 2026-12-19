/**
 * Admin preview of a bundle widget: the storefront renderer mounted in a host
 * element with sample products. CONTRACT (the admin editor uses it): keep
 * this signature.
 *
 * Renders into a shadow root (the widget CSS stays inside, admin styles stay
 * out) with a neutral, theme-like font. Picking works; add to cart is
 * simulated (a note under the button says what would be added). `highlight`
 * outlines a part: a tier / item / add-on / step id, or "heading", "total",
 * "button", "addons", "offer", "tiers" (box ladder). `update()` morphs in
 * place, so there's no flicker and the shopper's picks stay.
 */
import type { CompiledBundle } from "../../bundle-core/src/types";
import { scopeCss } from "./dom";
import { effective, money, type Product } from "./model";
import { CSS } from "./styles";
import { texts } from "./text";
import { BundleWidget, designVars, type Env } from "./widget";

export interface PreviewProduct {
  id: string;
  handle: string;
  title: string;
  image?: string;
  /** Minor units. */
  price: number;
  compareAtPrice?: number;
  variants: { id: string; title: string; price: number; available: boolean; options: string[] }[];
  options: { name: string; values: string[] }[];
}

export interface BundlePreviewOptions {
  /** The product page's product (tiers / bxgy trigger). */
  product: PreviewProduct;
  /** Products the bundle refers to, by id (set items, box steps, gifts, add-ons). */
  products: Record<string, PreviewProduct>;
  device: "desktop" | "phone";
  moneyFormat: string;
  currency: string;
  /** Test variant to show ("main" default). */
  variant?: string;
  /** Interactive (pick tiers, variants, box items); add-to-cart is simulated. */
  interactive?: boolean;
  /** Outline a part (tier id, item id, "heading"…) the editor is changing. */
  highlight?: string | null;
}

export interface BundlePreviewHandle {
  update(bundle: CompiledBundle, options?: Partial<BundlePreviewOptions>): void;
  destroy(): void;
}

const HOST_CSS = `:host{display:block;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:15px;line-height:1.45;color:#1a1a1a;-webkit-font-smoothing:antialiased}
.elx-bd{margin:0}
.elx-bd__holdout{margin:0;padding:14px;border:1px dashed #c9cccf;border-radius:10px;color:#616161;font-size:13px;text-align:center}`;

function toProduct(p: PreviewProduct | undefined): Product | undefined {
  if (!p) return undefined;
  return {
    id: String(p.id),
    handle: p.handle,
    title: p.title,
    image: p.image || null,
    options: p.options,
    selected: p.variants.find((v) => v.available)?.id || p.variants[0]?.id || null,
    variants: (p.variants.length ? p.variants : [{ id: `${p.id}-v`, title: "Default Title", price: p.price, available: true, options: [] }]).map((v) => ({
      id: String(v.id),
      title: v.title,
      price: Number(v.price) || 0,
      compare: p.compareAtPrice && p.compareAtPrice > v.price ? p.compareAtPrice : null,
      available: v.available !== false,
      options: v.options,
      image: p.image || null,
    })),
  };
}

export function mountBundlePreview(host: HTMLElement, bundle: CompiledBundle, options: BundlePreviewOptions): BundlePreviewHandle {
  const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
  shadow.innerHTML = "";
  const base = document.createElement("style");
  base.textContent = CSS + HOST_CSS;
  const custom = document.createElement("style");
  const el = document.createElement("div");
  el.className = "elx-bd";
  const root = document.createElement("div");
  root.className = "elx-bd__root";
  el.appendChild(root);
  shadow.append(base, custom, el);

  let opts = options;
  let current = bundle;
  let widget: BundleWidget | null = null;
  let timer = 0;

  const env = (): Env => ({
    preview: true,
    money: { format: opts.moneyFormat || "${{amount}}", rate: 1 },
    tx: texts(),
    variant: opts.variant || "main",
    preselect: true,
    theme: null,
    highlight: opts.highlight ?? null,
    add: (items, summary) =>
      new Promise((resolve) => {
        clearTimeout(timer);
        const units = items.reduce((n, line) => n + line.quantity, 0);
        timer = window.setTimeout(
          () => resolve({ ok: true, message: `Preview: ${units} ${units === 1 ? "item" : "items"} · ${money(summary.total, opts.moneyFormat)} would be added to the cart.` }),
          350,
        );
      }),
  });

  const products = () => {
    const out: Record<string, Product> = {};
    for (const [id, p] of Object.entries(opts.products || {})) {
      const product = toProduct(p);
      if (product) out[String(id)] = product;
    }
    const page = toProduct(opts.product);
    if (page) out[page.id] ||= page;
    return { out, page };
  };

  const draw = () => {
    const variant = opts.variant || "main";
    el.setAttribute("data-elx-bundle", current.code || "preview");
    el.setAttribute("data-device", opts.device || "desktop");
    el.toggleAttribute("inert", opts.interactive === false);
    custom.textContent = scopeCss(current.design?.customCss, `[data-elx-bundle="${current.code || "preview"}"]`);
    if (variant === "holdout") {
      widget = null;
      root.innerHTML = `<p class="elx-bd__holdout">Holdout: these shoppers see no bundle (they are the comparison group).</p>`;
      return;
    }
    const view = effective(current, variant);
    el.removeAttribute("style");
    for (const [name, value] of Object.entries(designVars(view.design, "#1a1a1a"))) el.style.setProperty(name, value);
    el.classList.toggle("has-bg", Boolean(view.design.background));
    const { out, page } = products();
    if (widget) widget.update(view, page, out, env());
    else {
      root.innerHTML = "";
      widget = new BundleWidget(root, view, page, out, env());
    }
  };

  draw();
  return {
    update(next, more) {
      current = next || current;
      if (more) opts = { ...opts, ...more };
      draw();
    },
    destroy() {
      clearTimeout(timer);
      widget = null;
      shadow.innerHTML = "";
    },
  };
}
