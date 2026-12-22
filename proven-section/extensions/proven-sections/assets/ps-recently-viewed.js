/* Recently Viewed: remembers product handles in this browser's localStorage
   (no personal data) on product pages and shows the last ones viewed,
   excluding the current product. Hidden when there is nothing to show. */
(window.PSQ = window.PSQ || []).push([
  "recently-viewed",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);
    el.classList.add("ps-rv", `ps-rv--${s.layout === "grid" ? "grid" : "row"}`, `ps-rv--n-${s.numbering || "lead"}`);
    const KEY = "elx_ps_rv";
    const base = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const current = ctx.product?.handle;
    const limit = Math.min(12, Math.max(1, Number(s.limit) || 4));
    let touched = false;
    const touch = () => {
      if (!touched) PS.track(data, "interact");
      touched = true;
    };

    const read = () => {
      try {
        const list = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(list) ? list.filter((h) => typeof h === "string") : [];
      } catch {
        return [];
      }
    };
    const save = (list) => {
      try {
        if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, 16)));
        else localStorage.removeItem(KEY);
      } catch {}
    };
    // Record this product view (every block of the type does the same thing: harmless).
    const seen = read();
    if (current && !PS.preview && !ctx.design) save([current, ...seen.filter((h) => h !== current)]);

    const cents = (value) => (typeof value === "string" ? Math.round(parseFloat(value) * 100) : Number(value) || 0);
    const sized = (src) => {
      src = src && typeof src === "object" ? src.src || src.url : src;
      if (!src) return "";
      return PS.preview || /^data:/.test(src) ? src : `${src}${src.includes("?") ? "&" : "?"}width=400`;
    };
    const norm = (p, handle) => {
      const variants = (p.variants || []).map((v) => ({ id: v.id, available: v.available !== false, price: cents(v.price) }));
      if (!variants.length && p.variant_id) variants.push({ id: p.variant_id, available: true, price: p.price });
      return {
        handle,
        title: p.title,
        url: p.url || `${base}products/${handle}`,
        price: p.price_min ?? cents(p.price),
        compare: cents(p.compare_at_price ?? p.compare_at_price_min),
        image: sized(p.featured_image || p.image),
        available: p.available !== false,
        variants,
      };
    };

    async function product(handle) {
      try {
        const response = await fetch(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } });
        return response.ok ? norm(await response.json(), handle) : null;
      } catch {
        return null;
      }
    }

    function card(item) {
      const single = item.variants.length === 1 && item.variants[0].available;
      const add =
        s.show_add !== false && single
          ? `<button type="button" class="ps-rv__add" data-id="${item.variants[0].id}" aria-label="${PS.esc(s.add_label || "Add")}: ${PS.esc(item.title)}">${PS.esc(s.add_label || "Add")}</button>`
          : "";
      const was = item.compare > item.price ? `<s class="ps-muted">${PS.esc(PS.money(item.compare, ctx))}</s>` : "";
      return `<li class="ps-rv__item" data-handle="${PS.esc(item.handle)}"><a class="ps-rv__media" href="${PS.esc(item.url)}" tabindex="-1" aria-hidden="true">${
        item.image ? `<img src="${PS.esc(item.image)}" alt="" width="300" height="300" loading="lazy">` : ""
      }</a><a class="ps-rv__title" href="${PS.esc(item.url)}">${PS.esc(item.title)}</a><span class="ps-rv__price"><strong>${PS.esc(
        PS.money(item.price, ctx),
      )}</strong>${was}</span>${add}</li>`;
    }

    async function draw() {
      let items;
      if (PS.preview) {
        items = (window.PS_PREVIEW_DATA?.recommendations || []).map((p, i) => norm(p, `sample-${i}`));
      } else {
        // A few spare handles, in case some products were deleted or unpublished.
        const handles = read().filter((h) => h !== current).slice(0, limit + 2);
        items = (await Promise.all(handles.map(product))).filter(Boolean);
        // Forget products that no longer exist.
        const gone = handles.filter((h) => !items.some((item) => item.handle === h));
        if (gone.length) save(read().filter((h) => !gone.includes(h)));
      }
      items = items.slice(0, limit);
      if (!items.length) {
        el.innerHTML = ctx.design
          ? `<p class="ps-rv__empty ps-muted">${PS.esc("Recently viewed: shoppers see the products they looked at here. Hidden until they have viewed another product.")}</p>`
          : "";
        el.hidden = !ctx.design;
        return;
      }
      el.hidden = false;
      const clear = s.show_clear !== false ? `<button type="button" class="ps-rv__clear">${PS.esc(s.clear_label || "Clear")}</button>` : "";
      el.innerHTML = `<div class="ps-rv__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}"><div class="ps-rv__head"><h2 class="ps-rv__heading ps-heading">${PS.esc(
        s.heading,
      )}</h2>${clear}</div><ul class="ps-rv__list" role="list">${items.map(card).join("")}</ul><p class="ps-visually-hidden" aria-live="polite"></p></div>`;
    }

    el.addEventListener("click", async (event) => {
      const target = event.target.closest("a, button");
      if (!target) return;
      touch();
      if (target.matches(".ps-rv__clear")) {
        save(current ? [current] : []);
        el.hidden = true;
        el.innerHTML = "";
        return;
      }
      if (!target.matches(".ps-rv__add") || target.disabled) return;
      target.disabled = true;
      try {
        await PS.addToCart({ id: Number(target.dataset.id), quantity: 1 });
        PS.track(data, "add_to_cart");
        target.textContent = s.added_label || "Added";
        target.classList.add("is-added");
        el.querySelector("[aria-live]").textContent = s.added_label || "Added";
      } catch {
        target.disabled = false;
      }
    });

    draw();
  },
]);
