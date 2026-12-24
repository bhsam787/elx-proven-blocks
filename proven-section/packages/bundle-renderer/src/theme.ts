/**
 * Storefront only: the theme's product form (quantity, hidden line
 * properties, variant changes, submit interception) and the cart refresh
 * after the widget adds lines itself. Mirrors ps-core.js (`PS.productForm`,
 * `PS.onVariant`, `PS.addToCart`) so every theme the sections work on works here.
 */
import type { Product } from "./model";
import { fromAjax } from "./normalize";
import type { AddResult, CartItem, ThemeLink } from "./widget";

type ShopifyWindow = Window & {
  Shopify?: { designMode?: boolean; routes?: { root?: string }; currency?: { rate?: string; active?: string }; analytics?: { publish?: (name: string, data: unknown) => void } };
  ElxCart?: { open(): void; refresh(): void };
};
export const win = () => window as ShopifyWindow;

const PROP = "data-elx-bd-prop";

/**
 * The theme's real buy form: the /cart/add form with an Add to cart button (not Shop Pay's). Forms of another
 * product (a featured product, quick add) don't count when a form of the page's product exists.
 */
export function productForm(page?: Product): HTMLFormElement | null {
  const forms = [...document.querySelectorAll<HTMLFormElement>('form[action*="/cart/add"]')].filter((f) => f.querySelector('[name="id"]') && !f.closest(".elx-bd,.ps"));
  const hasButton = (f: HTMLFormElement) => {
    const id = f.getAttribute("id");
    return Boolean(
      f.querySelector('[type="submit"], button:not([type]), [name="add"]') ||
        (id && document.querySelector(`[type="submit"][form="${CSS.escape(id)}"], button[form="${CSS.escape(id)}"]`)),
    );
  };
  const ofPage = (f: HTMLFormElement) => Boolean(page?.variants.some((v) => v.id === String(fieldsOf(f, "id")[0]?.value || "")));
  return forms.find((f) => hasButton(f) && ofPage(f)) || forms.find(hasButton) || forms[0] || null;
}

/** The Add to cart button of a form. */
function submitOf(form: HTMLFormElement | null): HTMLElement | null {
  const id = form?.getAttribute("id");
  return (
    form?.querySelector<HTMLElement>('[name="add"], [type="submit"]') ||
    (id ? document.querySelector<HTMLElement>(`[type="submit"][form="${CSS.escape(id)}"], button[form="${CSS.escape(id)}"]`) : null) ||
    null
  );
}

/** The look of the theme's main button, for the widget's own button (custom properties). Empty when the page has none. */
export function themeButtonVars(ownColors: boolean): Record<string, string> {
  const any = [
    ...document.querySelectorAll<HTMLElement>('form[action*="/cart/add"] [name="add"], .button--primary, .btn--primary, .button:not(.button--secondary), .btn'),
  ].find((x) => !x.closest(".elx-bd,.ps,header,footer,[role=dialog],dialog") && x.getClientRects().length);
  const button = submitOf(productForm()) || any;
  if (!button) return {};
  const css = getComputedStyle(button);
  const out: Record<string, string> = {
    "--elx-b-r": css.borderTopLeftRadius,
    "--elx-b-font": css.fontFamily,
    "--elx-b-w": css.fontWeight,
    "--elx-b-fs": css.fontSize,
    "--elx-b-ls": css.letterSpacing,
    "--elx-b-tt": css.textTransform,
    "--elx-b-sh": "none",
  };
  const height = button.getBoundingClientRect().height;
  if (height >= 36 && height <= 72) out["--elx-b-h"] = `${Math.round(height)}px`;
  // Colours the merchant set for the bundle win.
  if (!ownColors) {
    const clear = /^(transparent|rgba\(.*,\s*0\))$/.test(css.backgroundColor);
    const gradient = /gradient\(/.test(css.backgroundImage) && !/url\(/.test(css.backgroundImage) ? css.backgroundImage : "";
    out["--elx-b-bg"] = gradient || (clear ? "transparent" : css.backgroundColor);
    out["--elx-b-fg"] = css.color;
    const line = parseFloat(css.borderTopWidth) > 0 && css.borderTopStyle !== "none" ? `${css.borderTopWidth} solid ${css.borderTopColor}` : "";
    // Outline buttons often draw their line with a shadow or pseudo element: give ours a plain one.
    out["--elx-b-bd"] = line || (clear && !gradient ? "1px solid currentColor" : "0");
  }
  return out;
}

const fieldsOf = (form: HTMLFormElement, name: string) => {
  const id = form.getAttribute("id");
  return [
    ...form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`),
    ...(id ? document.querySelectorAll<HTMLInputElement>(`[name="${name}"][form="${CSS.escape(id)}"]`) : []),
  ].filter((el) => !el.closest(".elx-bd"));
};

export const formQty = (form: HTMLFormElement | null) => Math.max(1, Number(form ? fieldsOf(form, "quantity")[0]?.value : 1) || 1);

export const formVariant = (form: HTMLFormElement | null) =>
  String(form ? fieldsOf(form, "id")[0]?.value || "" : "") || new URLSearchParams(location.search).get("variant") || "";

/**
 * Is the widget next to the buy button, so that button can add the chosen pack?
 * Above it: within a phone screen. Below it: only directly under it, because shoppers
 * would have to scroll back up to buy (themes put new blocks under the description).
 */
export function nearButton(el: Element, form: HTMLFormElement | null): boolean {
  const button = submitOf(form);
  if (!button) return false;
  const a = el.getBoundingClientRect();
  const b = button.getBoundingClientRect();
  if (Math.abs(a.left - b.left) >= 700) return false;
  return a.top <= b.top ? b.top - a.bottom < 500 : a.top - b.bottom < 120;
}

/** Theme form link: writes the tier quantity + hidden properties; follows the theme's variant and quantity. */
export function linkThemeForm(
  form: HTMLFormElement,
  on: { variant(id: string): void; qty(n: number): void; submit(): boolean; add(): void; added(): void },
): ThemeLink {
  let writing = false;
  const sync = (qty: number, properties: Record<string, string>) => {
    writing = true;
    const fields = fieldsOf(form, "quantity");
    if (fields.length) {
      for (const field of fields) {
        if (field.value !== String(qty)) {
          field.value = String(qty);
          field.dispatchEvent(new Event("input", { bubbles: true }));
          field.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    } else {
      let own = form.querySelector<HTMLInputElement>(`input[${PROP}="quantity"]`);
      if (!own) {
        own = Object.assign(document.createElement("input"), { type: "hidden", name: "quantity" });
        own.setAttribute(PROP, "quantity");
        form.appendChild(own);
      }
      own.value = String(qty);
    }
    for (const [key, value] of Object.entries(properties)) {
      let input = form.querySelector<HTMLInputElement>(`input[${PROP}="${key}"]`);
      if (!input) {
        input = Object.assign(document.createElement("input"), { type: "hidden", name: `properties[${key}]` });
        input.setAttribute(PROP, key);
        form.appendChild(input);
      }
      input.value = value;
    }
    writing = false;
  };

  // Variant changes (any theme): change events, theme events, ?variant= in the URL.
  let last = formVariant(form);
  const check = () =>
    setTimeout(() => {
      const id = formVariant(form);
      if (id && id !== last) {
        last = id;
        on.variant(id);
      }
    }, 60);
  document.addEventListener("change", (event) => {
    const target = event.target as Element;
    if (target.closest?.(".elx-bd")) return;
    if (!writing && (target as HTMLInputElement).name === "quantity") on.qty(Number((target as HTMLInputElement).value) || 1);
    if (target.closest?.('form[action*="/cart/add"], variant-selects, variant-radios, variant-picker, [data-variant-picker]')) check();
  });
  ["variant:change", "variant:update", "variant:changed"].forEach((name) => document.addEventListener(name, check));
  window.addEventListener("popstate", check);
  (["pushState", "replaceState"] as const).forEach((method) => {
    const original = history[method];
    history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
      const result = original.apply(this, args);
      check();
      return result;
    };
  });

  // The theme button: when the choice needs more than one line (mixed variants, gift, add-ons), the widget adds it.
  window.addEventListener(
    "submit",
    (event) => {
      if (event.target !== form) return;
      if (!on.submit()) return on.added();
      event.preventDefault();
      event.stopImmediatePropagation();
      on.add();
    },
    true,
  );
  const express = (show: boolean) => {
    const id = form.getAttribute("id");
    [...form.querySelectorAll<HTMLElement>(".shopify-payment-button"), ...(id ? document.querySelectorAll<HTMLElement>(`form[id="${CSS.escape(id)}"] ~ .shopify-payment-button`) : [])].forEach((x) => {
      const want = show ? "" : "none";
      if (x.style.display !== want) x.style.display = want;
    });
  };
  const go = () => {
    const button = submitOf(form);
    button?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    button?.focus({ preventScroll: true });
  };
  return { sync, express, go };
}

const root = () => {
  const r = win().Shopify?.routes?.root || "/";
  return r.endsWith("/") ? r : `${r}/`;
};

type DawnCart = HTMLElement & { renderContents?(state: unknown): void; getSectionsToRender?(): { id: string }[] };

/**
 * Adds lines with /cart/add.js and tells the theme: our ELX cart drawer opens
 * itself (it watches cart requests); Dawn-family drawers are re-rendered and
 * opened; other themes get the standard cart events (like PS.addToCart).
 */
export async function addToCart(items: CartItem[]): Promise<AddResult> {
  const elxCart = Boolean(win().ElxCart);
  const dawn = elxCart ? null : (document.querySelector("cart-drawer") as DawnCart | null);
  const dawnSections = dawn?.renderContents && dawn.getSectionsToRender ? dawn.getSectionsToRender().map((s) => s.id) : [];
  const sections = new Set<string>(dawnSections);
  document.querySelectorAll<HTMLElement>("cart-items-component[data-section-id]").forEach((x) => x.dataset.sectionId && sections.add(x.dataset.sectionId));
  const bubble = document.getElementById("cart-icon-bubble");
  if (bubble) sections.add("cart-icon-bubble");
  const response = await fetch(`${root()}cart/add.js`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ items, ...(sections.size && { sections: [...sections].join(","), sections_url: location.pathname }) }),
  });
  const added = await response.json().catch(() => ({}));
  if (!response.ok) return { ok: false, message: added?.description || added?.message || undefined };
  let opened = elxCart;
  if (dawn?.renderContents && added.sections) {
    try {
      dawn.classList.remove("is-empty");
      dawn.querySelector(".drawer__inner")?.classList.remove("is-empty");
      dawn.renderContents({ ...added, id: items[0]?.id, sections: added.sections });
      opened = true;
    } catch {
      /* fall back to the events below */
    }
  } else if (bubble && added.sections?.["cart-icon-bubble"]) {
    const fresh = new DOMParser().parseFromString(added.sections["cart-icon-bubble"], "text/html").querySelector(".shopify-section");
    if (fresh) bubble.innerHTML = fresh.innerHTML;
  }
  const cart = await fetch(`${root()}cart.js`, { headers: { Accept: "application/json" } })
    .then((r) => r.json())
    .catch(() => null);
  const detail = { resource: cart, sourceId: "elx-bundles", data: { source: "elx-bundles", itemCount: cart?.item_count } };
  ["cart:refresh", "cart:update", "cart:updated"].forEach((name) => document.documentElement.dispatchEvent(new CustomEvent(name, { bubbles: true, detail })));
  const std = Object.assign(new Event("shopify:cart:lines-update", { bubbles: true, cancelable: true }), {
    action: "update",
    lines: [],
    promise: Promise.resolve({ cart: cart && { totalQuantity: cart.item_count }, detail: { source: "elx-bundles", sourceId: "elx-bundles", itemCount: cart?.item_count, items: cart?.items, sections: added.sections } }),
  });
  document.documentElement.dispatchEvent(std);
  return { ok: true, link: opened ? undefined : `${root()}cart` };
}

/** Units of a bxgy offer in the cart: buy units (lines tagged with the code, not gifts) and free gift units. */
export async function cartUnits(code: string, buyIds: string[]): Promise<{ buy: number; free: number } | null> {
  const cart = await fetch(`${root()}cart.js`, { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null));
  if (!cart?.items) return null;
  let buy = 0;
  let free = 0;
  for (const line of cart.items as { product_id: number; quantity: number; properties?: Record<string, string> | null }[]) {
    if (line.properties?._elx_b !== code) continue;
    if (line.properties?._elx_gift === "1") free += line.quantity;
    else if (buyIds.includes(String(line.product_id))) buy += line.quantity;
  }
  return { buy, free };
}

/** Loads products by handle from /products/<handle>.js (box steps beyond what the page printed). */
export async function loadProducts(handles: Record<string, string>, ids: string[]) {
  const out: Record<string, Product> = {};
  await Promise.all(
    ids.map(async (id) => {
      const handle = handles[id];
      if (!handle) return;
      const data = await fetch(`${root()}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (data) out[id] = fromAjax(data);
    }),
  );
  return out;
}
