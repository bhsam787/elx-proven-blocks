/**
 * Theme cart takeover (part of the tiny loader): cart icon clicks, add-to-cart
 * requests (fetch, XHR, plain form posts) and the theme's own drawer.
 */

/** Cart buttons of common themes (Dawn family, Horizon family, generic). */
const TRIGGERS = [
  'a[href$="/cart"]',
  "#cart-icon-bubble",
  ".header__icon--cart",
  "[data-cart-toggle]",
  "[data-cart-drawer-toggle]",
  '[data-action="open-cart"]',
  '[aria-controls="CartDrawer"]',
  '[aria-controls="cart-drawer"]',
  // Horizon family: <button aria-controls="cart-drawer"><cart-icon>…
  "cart-icon",
  ".cart-icon-bubble",
  ".js-cart-toggle",
];

/** Theme drawers and add-to-cart pop-ups to hide and keep closed. */
const THEME_DRAWERS = [
  "cart-drawer",
  "#CartDrawer",
  "#CartDrawer-Overlay",
  "cart-notification",
  "#cart-notification",
  ".cart-notification-wrapper",
  "cart-drawer-component dialog",
  "cart-drawer-component .cart-drawer",
  "#cart-drawer",
  ".cart-drawer:not(cart-drawer-component)",
  "#mini-cart",
  ".mini-cart",
  "#sidebar-cart",
];

const CART_URL = /\/cart\/(add|change|update|clear)(\.js|\.json)?(\?|$)/;

export type CartEvent = { kind: "add"; variants: number[] } | { kind: "change" };

/** The theme's cart buttons, plus the merchant's own selectors (embed setting, drawer settings). */
export function triggerSelector(extras: (string | null | undefined)[]): string {
  const custom = extras.filter((value) => {
    if (!value?.trim()) return false;
    try {
      document.querySelector(value);
      return true;
    } catch {
      // An invalid selector would throw on every click: ignored.
      return false;
    }
  });
  return [...TRIGGERS, ...custom].join(",");
}

/** Hides the theme's drawer / notification (our drawer replaces them). Returns the undo. */
export function hideThemeDrawers(): () => void {
  const style = document.createElement("style");
  style.id = "elx-cart-hide";
  style.textContent = `${THEME_DRAWERS.join(",")}{display:none!important;visibility:hidden!important}`;
  document.head.appendChild(style);
  return () => style.remove();
}

/**
 * Closes a theme drawer that opened anyway (its add handler still runs):
 * a hidden modal <dialog> would make the whole page inert, and Dawn locks
 * the body scroll.
 */
export function closeThemeDrawers() {
  for (const el of document.querySelectorAll<HTMLElement & { close?: () => void; closeDialog?: () => void }>(THEME_DRAWERS.join(","))) {
    try {
      if (el instanceof HTMLDialogElement) {
        if (el.open && !el.closest("cart-drawer-component")) el.close();
      } else if (el.classList.contains("active") || el.classList.contains("is-open") || el.hasAttribute("open")) {
        if (typeof el.close === "function") el.close();
        else el.classList.remove("active", "is-open");
      }
    } catch {
      // A theme method failed: the CSS still hides it.
    }
  }
  // Horizon family: the component's own close also unlocks the page scroll.
  document.querySelectorAll<HTMLElement & { closeDialog?: () => void }>("cart-drawer-component").forEach((el) => {
    const dialog = el.querySelector("dialog");
    if (!dialog?.open) return;
    if (typeof el.closeDialog === "function") void el.closeDialog();
    else dialog.close();
  });
  document.body.classList.remove("overflow-hidden");
  // Horizon's lock (html[scroll-lock]) can outlive a hidden dialog whose close animation never runs.
  setTimeout(releaseThemeLocks, 700);
}

/** Page scroll locks a hidden theme drawer left behind (Dawn body class, Horizon html[scroll-lock]). */
function releaseThemeLocks() {
  if (themeDialogShown()) return;
  document.documentElement.removeAttribute("scroll-lock");
  document.body.classList.remove("overflow-hidden");
}

/** An open theme dialog the shopper can see (menu, search…): its lock is real. */
function themeDialogShown() {
  return [...document.querySelectorAll("dialog[open]")].some((el) => el.getClientRects().length > 0);
}

/**
 * Horizon can set html[scroll-lock] for its (hidden) cart drawer after ours
 * already took over, e.g. on its own cart events. Release it when no theme
 * dialog is visible and our drawer is closed (ours locks scroll by itself).
 */
export function guardThemeLocks(ourDrawerOpen: () => boolean) {
  let timer = 0;
  const check = () => {
    if (!ourDrawerOpen()) releaseThemeLocks();
  };
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = window.setTimeout(check, 120);
    window.setTimeout(check, 900);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["scroll-lock"] });
}

/**
 * Calls `on` after the page (theme or apps, not the drawer itself) changes
 * the cart. The drawer uses window.__elxCartFetch, saved here first.
 */
export function watchCartRequests(on: (event: CartEvent) => void) {
  const original = window.fetch;
  window.__elxCartFetch = original.bind(window);
  const report = (url: string, body: unknown) => {
    const kind = CART_URL.exec(url)?.[1];
    if (!kind) return;
    if (kind !== "add") return on({ kind: "change" });
    const data = body as { id?: number; variant_id?: number; items?: { variant_id?: number; id?: number }[] } | null;
    const items = data?.items ?? (data ? [data] : []);
    on({ kind: "add", variants: items.map((item) => Number(item.variant_id ?? item.id)).filter(Boolean) });
  };
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const result = original.call(window, input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (CART_URL.test(url))
      result.then(
        (response) => {
          if (response.ok)
            response
              .clone()
              .json()
              .catch(() => null)
              .then((body) => report(url, body));
        },
        () => undefined,
      );
    return result;
  } as typeof fetch;
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    const href = String(url);
    if (CART_URL.test(href))
      this.addEventListener("load", () => {
        if (this.status < 200 || this.status >= 300) return;
        let body: unknown = null;
        try {
          body = this.responseType === "json" ? this.response : JSON.parse(this.responseText);
        } catch {
          body = null;
        }
        report(href, body);
      });
    return (open as (...args: unknown[]) => void).call(this, method, url, ...rest);
  } as typeof XMLHttpRequest.prototype.open;
}

/**
 * Plain (non-AJAX) add-to-cart forms: posted with AJAX instead, so the shopper
 * stays on the page and sees the drawer. Themes that handle the submit
 * themselves call preventDefault first; those are left alone.
 */
export function interceptForms(root: string, on: (event: CartEvent) => void, active: () => boolean) {
  const sending = new WeakSet<HTMLFormElement>();
  window.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    if (!active() || event.defaultPrevented || !form?.matches?.('form[action*="/cart/add"]')) return;
    event.preventDefault();
    // A double click: one add.
    if (sending.has(form)) return;
    sending.add(form);
    const data = new FormData(form);
    window.__elxCartFetch!(`${root.endsWith("/") ? root : `${root}/`}cart/add.js`, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error("add failed");
        return response.json().catch(() => null);
      })
      .then(
        (body) => on({ kind: "add", variants: body?.items ? body.items.map((item: { variant_id: number }) => item.variant_id) : [body?.variant_id].filter(Boolean) }),
        // Sold out or similar: let the theme's normal post show its error.
        () => HTMLFormElement.prototype.submit.call(form),
      )
      .finally(() => sending.delete(form));
  });
}
