/* Second-item offer: on the product page "Get 20% off your second one" with
   the live price for two and an "Add 2 to cart" button; in the cart a nudge
   under each product with quantity 1 ("Add 1 more and save €6"). The saving
   itself is applied by the app's discount Function (ELX Bundles discount,
   section offers): pairs of one product line in carts that saw this section. */
(window.PSQ = window.PSQ || []).push([
  "second-item-offer",
  (el, data, PS) => {
    const { s, ctx } = data;
    // Live cart: refreshed from /cart.js after any cart change (shared by the cart types).
    const cart =
      PS.liveCart ||
      (PS.liveCart = (() => {
        const fns = new Set();
        let wait;
        let last = null;
        const pull = (delay = 150) => {
          if (PS.preview) return;
          clearTimeout(wait);
          wait = setTimeout(
            () =>
              fetch(`${(PS.ctx?.routes?.root || "/").replace(/\/?$/, "/")}cart.js`, { headers: { Accept: "application/json" } })
                .then((r) => (r.ok ? r.json() : null))
                .then((c) => {
                  if (!c) return;
                  last = c;
                  fns.forEach((fn) => {
                    try {
                      fn(c);
                    } catch (error) {
                      console.error(error);
                    }
                  });
                })
                .catch(() => {}),
            delay,
          );
        };
        if (!PS.preview) {
          ["cart:updated", "cart:refresh", "cart:change", "cart:update", "cart-drawer:open"].forEach((name) => document.addEventListener(name, () => pull()));
          try {
            new PerformanceObserver((list) => list.getEntries().some((e) => /\/cart\/(add|change|update|clear)/.test(e.name)) && pull()).observe({ type: "resource" });
          } catch {}
        }
        return {
          on(fn, now) {
            fns.add(fn);
            if (last) fn(last);
            else if (now) pull(0);
            return () => fns.delete(fn);
          },
          pull,
        };
      })());
    PS.tokens(el, s);
    el.classList.add("ps-duo");
    el.style.display = "none";
    const live = !PS.preview && !ctx.design;
    const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const rate = Number(window.Shopify?.currency?.rate || 1);
    const type = s.offer_type;
    // Percentages above 100 make no sense (and 100% on both is free): cap them.
    const value = Math.min(Number(s.value) || 0, type === "amount" ? Infinity : type === "percent_both" ? 90 : 100);
    if (value <= 0) return;
    // The app's discount (ELX Bundles Function) prices this offer only in carts that saw it.
    if (live) PS.markOffer?.(data.code);
    const off = Math.round(value * 100 * rate);
    const saving = (price) =>
      type === "amount" ? Math.min(2 * price, off) : Math.round(((type === "percent_both" ? 2 : 1) * price * Math.min(value, 100)) / 100);
    const valueText = type === "amount" ? PS.money(off, ctx) : `${value}%`;
    const tag = String(s.only_tag || "").trim().toLowerCase();
    const tagged = (tags) => !tag || (tags || []).some((t) => String(t).toLowerCase() === tag);
    const fill = (template, values) => PS.esc(template || "").replace(/\{(\w+)\}/g, (all, name) => (name in values ? values[name] : all));
    const money = (cents) => PS.esc(PS.money(cents, ctx));
    const sized = (url) => (url ? `${url}${url.includes("?") ? "&" : "?"}width=120` : "");
    const box = (inner) => `<div class="ps-duo__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${inner}</div>`;
    const badge = `<span class="ps-duo__badge" aria-hidden="true">${PS.esc(s.badge_text || "2×")}</span>`;
    const track = (action = "interact") => live && PS.track(data, action);
    // Editor preview "Show:": "added" (button after adding 2), "cart" (the cart page nudge).
    const state = PS.previewState;
    const onCartPage = ctx.page === "cart" || ctx.template === "cart" || state === "cart";

    if (!onCartPage) {
      // Product page
      // Editor preview: ignore the tag filter so every other option stays visible.
      if (!ctx.product || (!PS.preview && !tagged(ctx.product.tags))) return;
      const draw = (id) => {
        const variant = PS.variant(ctx, id);
        if (!variant || variant.available === false || !(variant.price > 0) || saving(variant.price) >= 2 * variant.price) {
          el.style.display = "none";
          return;
        }
        el.style.display = "";
        const p = variant.price;
        const save = saving(p);
        const vals = {
          pair_price: `<strong class="ps-duo__pair">${money(2 * p - save)}</strong>`,
          regular_price: `<s class="ps-duo__was">${money(2 * p)}</s>`,
          saving: `<strong>${money(save)}</strong>`,
          value: PS.esc(valueText),
        };
        el.innerHTML = box(`${badge}<div class="ps-duo__copy">${s.eyebrow ? `<p class="ps-duo__eyebrow">${PS.esc(s.eyebrow)}</p>` : ""}<p class="ps-duo__title ps-heading">${fill(s.headline, { value: PS.esc(valueText) })}</p>${
          s.price_line ? `<p class="ps-duo__price">${fill(s.price_line, vals)}</p>` : ""
        }${s.note ? `<p class="ps-duo__note">${PS.esc(s.note)}</p>` : ""}</div>${
          s.show_button && s.button_label ? `<button type="button" class="ps-duo__btn">${PS.esc(s.button_label)}</button>` : ""
        }<p class="ps-duo__error" role="alert"></p>`);
        const button = el.querySelector(".ps-duo__btn");
        if (state === "added" && button) {
          button.textContent = s.added_label || "✓";
          button.classList.add("is-added");
        }
        button?.addEventListener("click", async () => {
          if (button.getAttribute("aria-busy")) return;
          button.setAttribute("aria-busy", "true");
          const error = el.querySelector(".ps-duo__error");
          error.textContent = "";
          track();
          try {
            await PS.addToCart({ id: variant.id, quantity: 2 });
            track("add_to_cart");
            button.textContent = s.added_label || "✓";
            button.classList.add("is-added");
            setTimeout(() => {
              button.textContent = s.button_label;
              button.classList.remove("is-added");
            }, 3000);
          } catch (e) {
            error.textContent = e.message;
          }
          button.removeAttribute("aria-busy");
        });
      };
      draw();
      PS.onVariant((id) => el.isConnected && draw(id));
      return;
    }

    // Cart page: a nudge under each eligible product with quantity 1.
    const tags = (PS.duoTags = PS.duoTags || {});
    const loadTags = (handle) =>
      (tags[handle] =
        tags[handle] ||
        fetch(`${root}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
          .then((r) => (r.ok ? r.json() : null))
          .then((p) => p?.tags || [])
          .catch(() => []));
    const update = async (c) => {
      let lines = (c.items || []).filter((item) => item.quantity === 1 && item.final_line_price > 0 && !item.properties?._gift);
      if (tag && !PS.preview) {
        const found = await Promise.all(lines.map((item) => loadTags(item.handle)));
        lines = lines.filter((item, i) => tagged(found[i]));
      }
      lines = lines.slice(0, 3);
      if (!el.isConnected) return;
      if (!lines.length) {
        el.style.display = "none";
        return;
      }
      el.style.display = "";
      el.innerHTML = box(`${badge}<div class="ps-duo__copy">${s.eyebrow ? `<p class="ps-duo__eyebrow">${PS.esc(s.eyebrow)}</p>` : ""}<p class="ps-duo__title ps-heading">${fill(s.headline, { value: PS.esc(valueText) })}</p><ul class="ps-duo__lines">${lines
        .map(
          (item) =>
            `<li class="ps-duo__line">${item.image ? `<img class="ps-duo__img" src="${PS.esc(sized(item.image))}" width="44" height="44" alt="" loading="lazy">` : ""}<p class="ps-duo__msg"><span class="ps-duo__name">${PS.esc(item.product_title || item.title)}</span>${fill(s.cart_text, {
              saving: `<strong>${money(saving(Number(item.original_price) || item.final_price))}</strong>`,
              title: PS.esc(item.product_title || item.title),
            })}</p><button type="button" class="ps-duo__more" data-key="${PS.esc(item.key)}">${PS.esc(s.cart_button || "+1")}</button></li>`,
        )
        .join("")}</ul>${s.note ? `<p class="ps-duo__note">${PS.esc(s.note)}</p>` : ""}<p class="ps-duo__error" role="alert"></p></div>`);
      el.querySelectorAll(".ps-duo__more").forEach((button) =>
        button.addEventListener("click", async () => {
          if (button.getAttribute("aria-busy")) return;
          button.setAttribute("aria-busy", "true");
          track();
          const response = await fetch(`${root}cart/change.js`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ id: button.dataset.key, quantity: 2 }),
          }).catch(() => null);
          if (response?.ok) {
            track("add_to_cart");
            return location.reload();
          }
          button.removeAttribute("aria-busy");
          el.querySelector(".ps-duo__error").textContent = (await response?.json().catch(() => null))?.description || "";
        }),
      );
    };
    if (PS.preview) update(window.PS_PREVIEW_DATA?.cart || {}).catch(() => {});
    else cart.on((c) => update(c).catch(() => {}), Number(ctx.cart?.item_count) > 0);
  },
]);
