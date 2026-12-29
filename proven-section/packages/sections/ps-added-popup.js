/* Added-to-Cart Popup: after a successful add to cart, a centred popup (a
   bottom sheet on phones) confirms it with the product, a quantity stepper,
   the cart subtotal and two clear next steps. It opens only after an add,
   never from the cart icon. Optional: 1–3 small add-ons. */
(window.PSQ = window.PSQ || []).push([
  "added-popup",
  {
    interact: false, // the layer's own controls only, see mount()
    cls: () => "ps-addp-mount",
    html: () => "", // a page-level layer; previews draw it in place (mount)
    mount(el, data, PS) {
      const { s, ctx } = data;
      const bus = (window.__psAtc = window.__psAtc || {});
      const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
      const instant = ctx.design || PS.preview;
      // One popup per page, even with two blocks of this type.
      if (!instant) {
        if (bus.owner?.isConnected && bus.owner !== el) return;
        bus.owner = el;
      }

      const ICON = {
        check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        minus: '<path d="M6 12h12"/>',
        plus: '<path d="M12 6v12M6 12h12"/>',
        heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
        cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
      };
      const svg = (name, cls = "ps-icon") =>
        `<svg class="${cls}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
      const tick = s.icon || "check";
      const tickHtml = PS.iconImg(tick, "ps-addp__check") || (ICON[tick] && !["x", "minus", "plus"].includes(tick) ? svg(tick, "ps-addp__check") : "");
      const img = (src, w) => (src ? `${src}${String(src).includes("?") ? "&" : "?"}width=${w}` : "");
      const id = el.id || `ps-addp-${data.code}`;
      const device = s.devices || "both";
      const active = () => {
        if (instant || device === "both") return true;
        const wide = window.matchMedia("(min-width: 750px)").matches;
        return device === "desktop" ? wide : !wide;
      };
      // Shared with the Add-to-Cart Cheer: when this popup is on, the cheer
      // stands down and its message is shown in here instead.
      bus.popup = active;

      let layer = null;
      let line = null;
      let opener = null;
      let selfAdding = false;
      let tracked = false;
      const interact = () => {
        if (!tracked && !instant) PS.track(data, "interact");
        tracked = true;
      };

      const THEME_CART =
        "cart-drawer, cart-notification, cart-drawer-component, #CartDrawer, #cart-notification, .cart-drawer, .drawer--cart";
      // Closes the theme's own cart drawer/notification if it opened behind us.
      function closeThemeCart() {
        document.querySelectorAll(THEME_CART).forEach((node) => {
          if (node.closest(".ps")) return;
          for (const name of ["close", "closeDialog", "hide"]) {
            if (typeof node[name] === "function") {
              try {
                node[name]();
              } catch {}
              break;
            }
          }
          node.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
        });
      }
      const hold = (on) => document.documentElement.classList.toggle("ps-addp-hold", on);

      async function getCart() {
        if (PS.preview) return window.PS_PREVIEW_DATA?.cart || null;
        try {
          return await (await fetch(`${root}cart.js`, { headers: { Accept: "application/json" } })).json();
        } catch {
          return null;
        }
      }

      function itemHtml(item) {
        const variant = item.variant_title && !/default title/i.test(item.variant_title) ? item.variant_title : "";
        const qty = Number(item.quantity) || 1;
        const stepper = s.show_stepper
          ? `<div class="ps-addp__qty" role="group" aria-label="${PS.esc(s.quantity_label || "Quantity")}">
<button type="button" class="ps-addp__step" data-step="-1" aria-label="${PS.esc(s.decrease_label || "Decrease quantity")}" ${qty <= 1 ? "disabled" : ""}>${svg("minus")}</button>
<span class="ps-addp__n" aria-live="polite">${qty}</span>
<button type="button" class="ps-addp__step" data-step="1" aria-label="${PS.esc(s.increase_label || "Increase quantity")}">${svg("plus")}</button></div>`
          : "";
        const src = img(item.image || item.featured_image?.url, 200);
        return `<div class="ps-addp__item">${src ? `<img class="ps-addp__img" src="${PS.esc(src)}" alt="" width="88" height="88">` : ""}
<div class="ps-addp__info"><p class="ps-addp__name">${PS.esc(item.product_title || item.title || "")}</p>${variant ? `<p class="ps-addp__variant ps-muted">${PS.esc(variant)}</p>` : ""}
<p class="ps-addp__price">${PS.esc(PS.money(item.final_line_price ?? (item.price || 0) * qty, ctx))}</p></div>${stepper}</div>`;
      }

      function subtotalHtml(cart) {
        if (!s.show_subtotal || !cart) return "";
        let label = s.subtotal_label || "Cart subtotal ({count} items)";
        if (cart.item_count === 1) label = label.replace(/\{count\} items\b/, "{count} item");
        return `<div class="ps-addp__sub"><span>${PS.fill(label, { count: cart.item_count })}</span><b>${PS.esc(PS.money(cart.total_price, ctx))}</b></div>`;
      }

      function render(item, cart) {
        const cheer = (bus.cheerText && bus.cheerText(item)) || PS.esc(s.cheer || "");
        const primary = s.primary === "cart" ? ctx.routes.cart || `${root}cart` : `${root}checkout`;
        const primaryLabel = s.primary === "cart" ? s.cart_label : s.checkout_label;
        const second =
          s.secondary === "cart" && s.primary !== "cart"
            ? `<a class="ps-addp__btn ps-addp__btn--ghost" href="${PS.esc(ctx.routes.cart || `${root}cart`)}">${PS.esc(s.cart_label || "View cart")}</a>`
            : s.secondary === "none" ? "" : `<button type="button" class="ps-addp__btn ps-addp__btn--ghost" data-close>${PS.esc(s.continue_label || "Continue shopping")}</button>`;
        const timer = Number(s.auto_close) > 0 && !instant ? `<span class="ps-addp__timer" style="--ps-addp-t:${Number(s.auto_close)}s" aria-hidden="true"></span>` : "";
        layer.innerHTML = `<div class="ps-addp__backdrop" data-close></div>
<div class="ps-addp__dialog ps-surface" role="dialog" aria-modal="true" aria-labelledby="${id}-t" tabindex="-1">${timer}
<button type="button" class="ps-addp__close" data-close aria-label="${PS.esc(s.close_label || "Close")}">${svg("x")}</button>
<p class="ps-addp__title ps-heading" id="${id}-t">${tickHtml ? `<span class="ps-addp__tick">${tickHtml}</span>` : ""}${PS.esc(s.heading || "Added to your cart")}</p>
${cheer ? `<p class="ps-addp__cheer">${cheer}</p>` : ""}
${itemHtml(item)}<div data-sub>${subtotalHtml(cart)}</div>
<div class="ps-addp__actions"><a class="ps-addp__btn ps-addp__btn--primary" href="${PS.esc(primary)}">${PS.esc(primaryLabel || "Check out")}</a>${second}</div>
<div class="ps-addp__addons" hidden></div></div>`;
        if (timer) layer.querySelector(".ps-addp__timer").addEventListener("animationend", close);
      }

      async function addons(item) {
        const count = Math.min(3, Number(s.addons) || 0);
        const box = layer.querySelector(".ps-addp__addons");
        if (!count || !box) return;
        let list = [];
        const own = Array.isArray(s.addon_products) && s.addon_products.length ? s.addon_products : null;
        const simple = (p) => {
          const first = (p.variants || []).find((v) => v.available);
          return { id: p.id, title: p.title, url: p.url || `${ctx.routes.products}/${p.handle}`, price: p.price ?? first?.price, image: p.featured_image, variant_id: first?.id };
        };
        try {
          if (own) list = (await Promise.all(own.map((handle) => fetch(`${ctx.routes.products}/${encodeURIComponent(handle)}.js`).then((r) => (r.ok ? r.json() : null)).catch(() => null)))).filter(Boolean).map(simple);
          else if (PS.preview) list = window.PS_PREVIEW_DATA?.recommendations || [];
          else {
            for (const intent of ["complementary", "related"]) {
              const url = `${ctx.routes.recommendations || `${root}recommendations/products`}.json?product_id=${encodeURIComponent(item.product_id)}&limit=${count + 1}&intent=${intent}`;
              const res = await fetch(url, { headers: { Accept: "application/json" } });
              list = res.ok ? ((await res.json()).products || []).map(simple) : [];
              if (list.length) break;
            }
          }
        } catch {
          list = [];
        }
        list = list.filter((p) => p.variant_id && Number(p.id) !== Number(item.product_id)).slice(0, count);
        if (!list.length || !box.isConnected) return;
        box.innerHTML = `<p class="ps-addp__addons-title">${PS.esc(s.addons_heading || "Goes well with")}</p><ul class="ps-addp__list">${list
          .map(
            (p) => `<li class="ps-addp__addon">${p.image ? `<img src="${PS.esc(img(p.image, 120))}" alt="" width="48" height="48" loading="lazy">` : ""}<a class="ps-addp__addon-name" href="${PS.esc(p.url)}">${PS.esc(p.title)}</a><span class="ps-addp__addon-price">${PS.esc(PS.money(p.price, ctx))}</span><button type="button" class="ps-addp__add" data-add="${PS.esc(p.variant_id)}" aria-label="${PS.esc(`${s.add_label || "Add"}: ${p.title}`)}">${svg("plus")}<span>${PS.esc(s.add_label || "Add")}</span></button></li>`,
          )
          .join("")}</ul>`;
        box.hidden = false;
      }

      async function change(step, button) {
        if (!line || PS.preview) {
          if (line && PS.preview) {
            line.quantity = Math.max(1, line.quantity + step);
            layer.querySelector(".ps-addp__item").outerHTML = itemHtml(line);
          }
          return;
        }
        const quantity = Math.max(1, Number(line.quantity) + step);
        button.disabled = true;
        try {
          const res = await fetch(`${root}cart/change.js`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ id: line.key, quantity }),
          });
          const cart = await res.json();
          if (!res.ok) throw new Error(cart.description);
          line = cart.items.find((x) => x.key === line.key) || { ...line, quantity };
          layer.querySelector(".ps-addp__item").outerHTML = itemHtml(line);
          layer.querySelector("[data-sub]").innerHTML = subtotalHtml(cart);
          PS.cartEvents(cart);
        } catch {
          button.disabled = false;
        }
        refocus(`[data-step="${step}"]:not([disabled])`);
      }

      async function add(button) {
        button.disabled = true;
        selfAdding = true;
        try {
          const cart = await PS.addToCart({ id: Number(button.dataset.add), quantity: 1 });
          if (!instant) PS.track(data, "add_to_cart");
          button.classList.add("is-added");
          button.innerHTML = `${svg("check")}<span>${PS.esc(s.added_label || "Added")}</span>`;
          if (cart && !PS.preview) layer.querySelector("[data-sub]").innerHTML = subtotalHtml(cart);
        } catch {
          button.disabled = false;
        }
        selfAdding = false;
        refocus(".ps-addp__dialog");
      }

      // A pressed button that was drawn again or switched off loses the focus: keep it in the dialog.
      function refocus(selector) {
        if (layer.classList.contains("is-open") && !layer.contains(document.activeElement))
          (layer.querySelector(selector) || layer.querySelector(".ps-addp__dialog")).focus({ preventScroll: true });
      }

      function focusables() {
        return [...layer.querySelectorAll("a[href], button:not([disabled])")].filter((node) => node.offsetParent !== null);
      }
      function onKey(event) {
        if (event.key === "Escape") return close();
        if (event.key !== "Tab") return;
        const list = focusables();
        if (!list.length) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }

      function close() {
        if (!layer || !layer.classList.contains("is-open")) return;
        layer.classList.remove("is-open");
        document.removeEventListener("keydown", onKey, true);
        document.documentElement.classList.remove("ps-addp-lock");
        if (s.theme_cart !== "keep") {
          closeThemeCart();
          setTimeout(() => hold(false), 400);
        }
        setTimeout(() => {
          if (!layer.classList.contains("is-open")) layer.hidden = true;
        }, 250);
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      }

      async function open(item) {
        line = item;
        // Added again while open: closing still goes back to the first button.
        if (!layer?.classList.contains("is-open")) opener = document.activeElement;
        if (!layer) {
          layer = PS.portal(el, `ps-addp ps-look--${s.look || "classic"}`);
          // Editor preview "Show:": the preview page grows with its content, so a fixed layer would
          // span the whole page. Keep it to one phone/laptop screen around the section instead.
          if (PS.previewState) {
            const top = Math.max(0, (el.closest(".ps-highlight") || el).getBoundingClientRect().top + scrollY - 160);
            Object.assign(layer.style, { position: "absolute", top: `${top}px`, bottom: "auto", height: `${innerWidth < 750 ? 700 : 780}px` });
          }
          layer.addEventListener("click", (event) => {
            const target = event.target.closest("[data-close], [data-step], [data-add], a");
            if (!target) return;
            if (target.matches("[data-close]")) return close();
            interact();
            if (target.dataset.step) change(Number(target.dataset.step), target);
            else if (target.dataset.add) add(target);
          });
        }
        render(item, await getCart());
        layer.hidden = false;
        document.documentElement.classList.add("ps-addp-lock");
        requestAnimationFrame(() => layer.classList.add("is-open"));
        document.addEventListener("keydown", onKey, true);
        layer.querySelector(".ps-addp__dialog").focus({ preventScroll: true });
        addons(item);
      }

      // "Show: After add to cart": the real popup over the page, as shoppers see it.
      if (PS.previewState === "added") {
        const p = ctx.product || {};
        open({ product_id: p.id, product_title: p.title, variant_title: PS.variant(ctx)?.title, image: p.image, price: p.price, quantity: 1 });
        return;
      }
      // Previews: the popup sits in place, open, with the sample product.
      if (PS.preview) {
        const product = ctx.product || {};
        const sample = window.PS_PREVIEW_DATA?.recommendations?.[0] || {};
        layer = el;
        el.classList.add("ps-addp", "ps-addp--inline", "is-open");
        line = { product_id: product.id, product_title: product.title || sample.title, variant_title: PS.variant(ctx)?.title, image: product.image || sample.image, price: product.price ?? sample.price, quantity: 1 };
        el.addEventListener("click", (event) => {
          const target = event.target.closest("[data-step]");
          if (target) change(Number(target.dataset.step), target);
        });
        getCart().then((cart) => {
          render(line, cart);
          addons(line);
        });
        return;
      }
      if (ctx.design) {
        const product = ctx.product || {};
        if (product.title) open({ product_id: product.id, product_title: product.title, variant_title: PS.variant(ctx)?.title, image: product.image, price: product.price, quantity: 1 });
        return;
      }

      // The ELX cart drawer (app embed) opens on every add to cart itself:
      // step aside so shoppers never get two layers.
      const elxCart = () => !!(window.ElxCart || document.getElementById("elx-cart-data"));
      if (elxCart()) return;
      // "Replace" mode hides the theme's drawer from the click until our popup
      // has taken over (no flash of two cart layers).
      if (s.theme_cart !== "keep") {
        document.addEventListener(
          "click",
          (event) => {
            if (bus.owner === el && active() && event.target.closest?.('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]') && !event.target.closest(".ps")) {
              hold(true);
              setTimeout(() => {
                if (!layer || !layer.classList.contains("is-open")) hold(false);
              }, 4000);
            }
          },
          true,
        );
      }
      PS.onAddToCart(({ source, item }) => {
        // bus.owner: a newer copy of this block (the theme drew its section again) has taken over.
        if (bus.owner !== el || source === "form" || selfAdding || !active() || elxCart()) return;
        // Another of our dialogs (e.g. the exit popup) is open: don't stack.
        const modal = [...document.querySelectorAll('.ps-portal:not(.ps-addp) [aria-modal="true"]')];
        if (modal.some((d) => d.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? d.offsetParent)) return;
        const added = item?.items ? item.items[0] : item;
        if (!added || !(added.product_title || added.title)) return;
        if (s.theme_cart !== "keep") {
          hold(true);
          closeThemeCart();
        }
        open(added);
      });
    },
  },
]);
