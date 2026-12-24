/**
 * Storefront loader, bundled as extensions/proven-sections/assets/elx-cart.js.
 * Tiny: reads the embed JSON, takes over the theme cart (icon clicks,
 * add-to-cart, the theme drawer) and loads the full drawer (elx-cart-app.js)
 * when the page is idle, or on the first click.
 */
import { chargedGifts } from "../../bundle-core/src/gifts";
import type { CartAppHandle, CartApp, EmbedData } from "./cart-app";
import { closeThemeDrawers, guardThemeLocks, hideThemeDrawers, interceptForms, triggerSelector, watchCartRequests, type CartEvent } from "./takeover";

declare global {
  interface Window {
    Shopify?: { designMode?: boolean; routes?: { root?: string }; currency?: { rate?: string; active?: string } };
    __elxCartApp?: CartApp;
    ElxCart?: { open(): void; close(): void; refresh(): void };
  }
}

function start() {
  const element = document.getElementById("elx-cart-data");
  let data: EmbedData | null = null;
  try {
    data = element?.textContent ? (JSON.parse(element.textContent) as EmbedData) : null;
  } catch {
    data = null;
  }
  if (!data?.design?.body) return;
  const config = data;
  const behavior = config.design.behavior;
  const root = window.Shopify?.routes?.root || config.routes.root || "/";
  const editor = Boolean(config.designMode || window.Shopify?.designMode);
  const onCartPage = location.pathname.replace(/\/$/, "") === (config.routes.cart || "/cart").replace(/\/$/, "");
  const takeover = !editor && !onCartPage;

  let pending: Promise<CartAppHandle> | null = null;
  let failed = false;
  let showThemeDrawers = () => {};
  const load = (): Promise<CartAppHandle> =>
    (pending ??= new Promise<CartApp>((resolve, reject) => {
      if (window.__elxCartApp) return resolve(window.__elxCartApp);
      const script = document.createElement("script");
      script.src = config.app;
      script.async = true;
      script.onload = () => (window.__elxCartApp ? resolve(window.__elxCartApp) : reject(new Error("ELX cart")));
      script.onerror = () => reject(new Error("ELX cart"));
      document.head.appendChild(script);
    })
      .then((app) => app.mount(config))
      .catch((error) => {
        // The theme's own cart takes over again.
        pending = null;
        failed = true;
        showThemeDrawers();
        throw error;
      }));

  const open = (trigger?: HTMLElement | null, added?: number[]) =>
    load().then(
      (app) => {
        if (added) closeThemeDrawers();
        app.open(trigger ?? null, added);
      },
      // The app couldn't load: the cart page still works.
      () => {
        if (!added) location.href = config.routes.cart || "/cart";
      },
    );

  /** Only when the drawer is on the page (or loading): else it reads the cart when it mounts. */
  const refresh = () => void pending?.then((app) => app.refresh(), () => undefined);

  if (takeover) {
    if (behavior.hideThemeDrawer) {
      showThemeDrawers = hideThemeDrawers();
      guardThemeLocks(() => Boolean(document.querySelector("elx-cart-drawer")?.shadowRoot?.querySelector(".elx.is-open")));
    }
    const onCart = (event: CartEvent) => {
      if (failed) return;
      if (behavior.hideThemeDrawer) {
        closeThemeDrawers();
        setTimeout(closeThemeDrawers, 350);
      }
      if (event.kind === "add" && behavior.openOnAdd && behavior.addMode !== "none") void open(null, event.variants);
      else refresh();
    };
    watchCartRequests(onCart);
    interceptForms(root, onCart, () => !failed);
    if (behavior.takeoverIcon) {
      const selector = triggerSelector([config.selector, behavior.cartSelector]);
      window.addEventListener(
        "click",
        (event) => {
          if (failed || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
          const target = event.target instanceof Element ? event.target : null;
          const button = target?.closest<HTMLElement>(selector);
          if (!button || button.closest("form[action*='/cart'],dialog,cart-drawer,cart-notification")) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          void open(button);
        },
        true,
      );
    }
    // Back/forward cache: the cart may have changed on another page.
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) refresh();
    });
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1500));
    const warm = () => idle(() => load().catch(() => undefined));
    if (document.readyState === "complete") warm();
    else window.addEventListener("load", warm, { once: true });
  } else if (!editor && onCartPage) {
    // The theme's cart page: a bundle gift whose offer isn't complete any more is taken out, not charged.
    const base = root.endsWith("/") ? root : `${root}/`;
    let checking = false;
    const check = async (items: typeof config.cart.items) => {
      if (checking || !chargedGifts(items ?? []).length) return;
      checking = true;
      try {
        let left = items;
        for (let round = 0; round < 6; round++) {
          const [gift] = chargedGifts(left);
          if (!gift) break;
          const response = await window.__elxCartFetch!(`${base}cart/change.js`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ id: gift.line.key, quantity: gift.keep }),
          });
          if (!response.ok) return;
          left = (await response.json()).items;
        }
        if (!chargedGifts(left).length) location.reload();
      } catch {
        // Offline: the next cart change checks again.
      } finally {
        checking = false;
      }
    };
    watchCartRequests(() => {
      void window.__elxCartFetch!(`${base}cart.js`, { headers: { Accept: "application/json" } })
        .then((response) => response.json())
        .then((cart) => check(cart.items))
        .catch(() => undefined);
    });
    void check(config.cart?.items);
  } else if (editor && config.notice) editorNotice(config.notice, () => void open());

  window.ElxCart = {
    open: () => void open(),
    close: () => void pending?.then((app) => app.close(), () => undefined),
    refresh,
  };
}

/** Theme editor: the theme cart stays editable; a note offers a preview of ours. */
function editorNotice(text: string, preview: () => void) {
  const note = document.createElement("div");
  note.setAttribute("role", "status");
  note.style.cssText = "position:fixed;z-index:2147482000;left:12px;bottom:12px;max-width:360px;padding:12px 14px;border-radius:12px;background:#1a1a1a;color:#fff;font:13px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)";
  const body = document.createElement("span");
  body.textContent = new DOMParser().parseFromString(text, "text/html").documentElement.textContent ?? text;
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:8px;margin-top:8px";
  const button = (label: string, onClick: () => void) => {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.style.cssText = "min-height:32px;padding:0 12px;border:1px solid #fff;border-radius:8px;background:none;color:#fff;font:inherit;cursor:pointer";
    el.addEventListener("click", onClick);
    return el;
  };
  actions.append(button("Preview drawer", preview), button("Hide", () => note.remove()));
  note.append(body, actions);
  document.body.appendChild(note);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
