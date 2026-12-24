/**
 * Storefront entry, bundled as extensions/proven-sections/assets/elx-bundle.js.
 * Mounts every `[data-elx-bundle]` the theme block printed: reads its JSON,
 * assigns the A/B variant (sticky per bundle), renders the widget, links the
 * theme's buy form ("theme" add button) and publishes analytics.
 */
import { scopeCss } from "./dom";
import { effective, isLive, type Payload, type Product } from "./model";
import { fromBlock } from "./normalize";
import { injectCss } from "./styles";
import { texts } from "./text";
import { addToCart, cartUnits, linkThemeForm, loadProducts, nearButton, formQty, productForm, themeButtonVars, win } from "./theme";
import { BundleWidget, designVars } from "./widget";
import type { CompiledBundle } from "../../bundle-core/src/types";

/**
 * The JSON the block printed. Shopify wraps every snippet an app block renders in
 * `<!-- BEGIN app snippet: … -->` / `<!-- END app snippet -->` comments, also inside this JSON:
 * they are taken out first. (Merchant text can't contain "<": Liquid's `json` filter escapes it.)
 */
export function readPayload(text: string | null | undefined): Payload | null {
  try {
    return JSON.parse((text || "null").replace(/<!--\s*(?:BEGIN|END) app[^>]*-->/g, ""));
  } catch {
    return null;
  }
}

/** The visitor's test variant for a bundle: "main", a variant id or "holdout". Sticky (localStorage + cookie). */
function assign(b: CompiledBundle): string {
  const t = b.t;
  if (!t || (!t.holdout && !t.variants?.length)) return "main";
  const key = `elx_bv_${b.code}`;
  const valid = ["main", "holdout", ...t.variants.map((v) => v.id)];
  let stored = "";
  try {
    stored = localStorage.getItem(key) || "";
  } catch {
    /* storage blocked */
  }
  if (!stored) stored = decodeURIComponent(document.cookie.match(new RegExp(`(?:^|; )${key}=([^;]*)`))?.[1] || "");
  if (valid.includes(stored) && (stored !== "holdout" || t.holdout > 0)) return stored;
  const roll = Math.random() * 100;
  let pick = "main";
  let edge = Math.max(0, Number(t.holdout) || 0);
  if (roll < edge) pick = "holdout";
  else
    for (const v of t.variants) {
      edge += Math.max(0, Number(v.share) || 0);
      if (roll < edge) {
        pick = v.id;
        break;
      }
    }
  try {
    localStorage.setItem(key, pick);
  } catch {
    /* storage blocked */
  }
  document.cookie = `${key}=${encodeURIComponent(pick)}; path=/; max-age=7776000; SameSite=Lax`;
  return pick;
}

/** m = phone, t = tablet, d = computer (the same rule as blocks/proven-section.liquid). */
function device() {
  if (Math.min(screen.width, screen.height) < 600) return "m";
  return matchMedia("(pointer:coarse)").matches ? "t" : "d";
}

function publish(data: Record<string, unknown>) {
  try {
    win().Shopify?.analytics?.publish?.("elx_bundle", { ...data, device: device() });
  } catch {
    /* analytics must never break the page */
  }
}

/** "view": half of it (or, when it's taller than the screen, half a screen of it) visible for 1 continuous second, once per page. */
function watchView(el: HTMLElement, send: () => void) {
  if (!("IntersectionObserver" in window)) return;
  let timer = 0;
  const io = new IntersectionObserver(
    ([entry]) => {
      const screen = entry.rootBounds?.height || window.innerHeight;
      const seen =
        entry.isIntersecting && (entry.intersectionRatio >= 0.5 || entry.boundingClientRect.height === 0 || entry.intersectionRect.height >= screen / 2);
      if (seen && !timer)
        timer = window.setTimeout(() => {
          io.disconnect();
          send();
        }, 1000);
      else if (!seen && timer) {
        clearTimeout(timer);
        timer = 0;
      }
    },
    { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 1] },
  );
  io.observe(el);
}

/** The page colour behind the widget (for the sticky box summary). */
function pageColor(el: Element): string {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color && !/^(transparent|rgba\(\s*0,\s*0,\s*0,\s*0\s*\))$/.test(color) && !/,\s*0\)$/.test(color)) return color;
  }
  return "#fff";
}

/** product id -> handle: the compiled map, else the handles cached on items / add-ons. */
function handlesOf(b: CompiledBundle): Record<string, string> {
  const out: Record<string, string> = {};
  for (const item of [...(b.items || []), ...(b.addons || [])]) if (item.handle) out[String(item.productId)] = item.handle;
  return { ...out, ...(b.handles || {}) };
}

const styled = new Set<string>();

function mount(el: HTMLElement) {
  if (el.hasAttribute("data-elx-on")) return;
  el.setAttribute("data-elx-on", "");
  const data = readPayload(el.querySelector('script[type="application/json"]')?.textContent);
  const b = data?.b;
  const done = () => el.style.removeProperty("min-height");
  if (!data || !b?.code || !isLive(b)) {
    done();
    el.hidden = true;
    return;
  }
  const editor = Boolean(data.dm || win().Shopify?.designMode);
  const variant = editor ? "main" : assign(b);
  const code = b.code;
  let lastSelect = "";
  const track = (type: string, extra: Record<string, unknown> = {}) => {
    if (editor) return;
    const data = { code, variant, type, ...extra };
    // One "select" per distinct choice (variant pickers re-send the same tier).
    if (type === "select") {
      const key = JSON.stringify(data);
      if (key === lastSelect) return;
      lastSelect = key;
    }
    publish(data);
  };
  if (variant === "holdout") {
    done();
    el.hidden = false;
    el.style.display = "block";
    el.style.height = "0";
    el.style.margin = "0";
    watchView(el, () => track("view"));
    return;
  }

  const view = effective(b, variant, data.l);
  const products: Record<string, Product> = {};
  for (const [id, p] of Object.entries(data.ps || {})) {
    const product = fromBlock(p);
    if (product) products[String(id)] = product;
  }
  const page = fromBlock(data.p);
  if (page) products[page.id] ||= page;

  injectCss(document, styled.has(code) ? "" : scopeCss(view.design.customCss, `[data-elx-bundle="${code}"]`));
  styled.add(code);
  const vars = designVars(view.design, getComputedStyle(el).color);
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, value);
  el.style.setProperty("--elx-page", pageColor(el.parentElement || el));
  el.classList.toggle("has-bg", Boolean(view.design.background));

  const host = document.createElement("div");
  host.className = "elx-bd__root";
  el.appendChild(host);

  for (const [name, value] of Object.entries(themeButtonVars(Boolean(view.design.accent)))) el.style.setProperty(name, value);

  // The theme's own button adds the offer wherever the page has one; without it (home, landing pages) the widget shows its own.
  const form = view.kind !== "box" && view.design.addButton === "theme" && page ? productForm(page) : null;
  // Too far from that button: nothing bigger is chosen for the shopper, and a link leads to it.
  const near = nearButton(el, form);
  let widget: BundleWidget | null = null;
  const theme = form
    ? linkThemeForm(form, {
        variant: (id) => widget?.setBase(id),
        qty: (n) => widget?.setQty(n),
        submit: () => Boolean(widget?.needsOwnAdd()),
        add: () => void widget?.add(),
        added: () => widget?.themeAdded(),
      })
    : null;
  const rate = Number(win().Shopify?.currency?.rate) || 1;
  const mounted = new BundleWidget(host, view, page, products, {
    preview: false,
    money: { format: data.mf || "${{amount}}", rate },
    tx: texts(data.tx),
    variant,
    preselect: !form || near,
    theme,
    far: Boolean(form) && !near,
    add: addToCart,
    load: (ids) => loadProducts(handlesOf(b), ids),
    inCart: cartUnits,
    track,
  });
  widget = mounted;
  done();
  const show = () => {
    el.hidden = false;
    if (form && view.kind !== "tiers") mounted.setQty(formQty(form));
    // Theme editor only: the block belongs next to the theme's button.
    if (editor && form && !near && mounted.usesTheme()) {
      const tip = document.createElement("p");
      tip.className = "elx-bd__sub";
      tip.textContent = texts(data.tx).move_block;
      el.appendChild(tip);
    }
    watchView(el, () => track("view"));
  };
  if (host.childElementCount) return show();
  // Nothing to show yet: its products may still be loading.
  el.hidden = true;
  void mounted.ready.then(() => host.childElementCount && show());
}

function start() {
  document.querySelectorAll<HTMLElement>("[data-elx-bundle]").forEach((el) => {
    try {
      mount(el);
    } catch (error) {
      el.style.removeProperty("min-height");
      console.warn("[ELX Bundles]", error);
    }
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
// Theme editor: sections re-render without a page load.
document.addEventListener("shopify:section:load", start);
