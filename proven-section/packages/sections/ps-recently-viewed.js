/* Recently Viewed: remembers product handles in this browser's localStorage
   (no personal data) on product pages and shows the last ones viewed,
   excluding the current product. Hidden when there is nothing to show. */
(() => {
  const KEY = "elx_ps_rv";
  /** Placeholder text as wide as an average product name: it wraps where a name would. */
  const NAME = ("\u00a0".repeat(11) + " ").repeat(3);
  const read = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(list) ? list.filter((handle) => typeof handle === "string") : [];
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

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const { esc } = PS;
    const base = ctx.routes.root.replace(/\/?$/, "/");
    const current = ctx.product?.handle;
    const limit = Math.min(12, Math.max(1, Number(s.limit) || 4));
    const list = el.querySelector(".ps-rv__list");
    // Record this product view (every block of the type does the same thing: harmless).
    if (current && !PS.preview && !ctx.design) save([current, ...read().filter((handle) => handle !== current)]);

    const cents = (value) => (typeof value === "string" ? Math.round(parseFloat(value) * 100) : Number(value) || 0);
    const sized = (src) => {
      src = src && typeof src === "object" ? src.src || src.url : src;
      if (!src) return "";
      return PS.preview || /^data:/.test(src) ? src : `${src}${src.includes("?") ? "&" : "?"}width=400`;
    };
    /** The product, null when it no longer exists, undefined when the request failed. */
    const load = async (handle) => {
      try {
        const response = await fetch(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } });
        if (response.ok) return { handle, ...(await response.json()) };
        return response.status === 404 ? null : undefined;
      } catch {}
    };

    const card = (p) => {
      const url = esc(p.url || `${base}products/${p.handle}`), title = esc(p.title), add = esc(s.add_label || "Add"), image = sized(p.featured_image || p.image);
      const price = p.price_min ?? cents(p.price), was = cents(p.compare_at_price ?? p.compare_at_price_min);
      const variants = p.variants?.length ? p.variants : p.variant_id ? [{ id: p.variant_id }] : [];
      const single = variants.length === 1 && variants[0].available !== false;
      return `<li class="ps-rv__item" data-handle="${esc(p.handle)}"><a class="ps-rv__media" href="${url}" tabindex="-1" aria-hidden="true">${
        image ? `<img src="${esc(image)}" alt="" width="300" height="300" loading="lazy">` : ""
      }</a><a class="ps-rv__title" href="${url}">${title}</a>${s.show_price === false ? "" : `<span class="ps-rv__price"><strong>${esc(PS.money(price, ctx))}</strong>${
        was > price ? `<s class="ps-muted">${esc(PS.money(was, ctx))}</s>` : ""
      }</span>`}${s.show_add !== false && single ? `<button type="button" class="ps-rv__add" data-id="${variants[0].id}" aria-label="${add}: ${title}">${add}</button>` : ""}</li>`;
    };
    const show = (items) => {
      if (!items.length && ctx.design)
        el.innerHTML = '<p class="ps-rv__empty ps-muted">Recently viewed: shoppers see the products they looked at here. Hidden until they have viewed another product.</p>';
      else list.innerHTML = items.slice(0, limit).map(card).join("");
      el.hidden = !items.length && !ctx.design;
    };

    let touched = false;
    el.addEventListener("click", async (event) => {
      const target = event.target.closest("a, button");
      if (!target) return;
      if (!touched) PS.track(data, "interact");
      touched = true;
      if (target.matches(".ps-rv__clear")) {
        save(current ? [current] : []);
        el.hidden = true;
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

    if (PS.preview) return show((window.PS_PREVIEW_DATA?.recommendations || []).map((p, i) => ({ ...p, handle: `sample-${i}` })));
    // A few spare handles, in case some products were deleted or unpublished.
    const handles = read().filter((handle) => handle !== current).slice(0, limit + 2);
    if (!handles.length) return show([]);
    // Placeholders in the final size now; the products only when the section comes near the screen.
    list.innerHTML = `<li class="ps-rv__item" aria-hidden="true"><span class="ps-rv__media"></span><span class="ps-rv__title">${NAME}</span>${s.show_price === false ? "" : '<span class="ps-rv__price"><strong>&nbsp;</strong></span>'}${
      s.show_add === false ? "" : `<span class="ps-rv__add" style="visibility:hidden">${esc(s.add_label || "Add")}</span>`
    }</li>`.repeat(Math.min(limit, handles.length));
    el.hidden = false;
    const near = new IntersectionObserver(async (entries) => {
      if (!entries.at(-1).isIntersecting) return;
      near.disconnect();
      const found = await Promise.all(handles.map(load));
      show(found.filter(Boolean));
      // Forget products that no longer exist.
      const gone = handles.filter((handle, i) => found[i] === null);
      if (gone.length) save(read().filter((handle) => !gone.includes(handle)));
    }, { rootMargin: "400px" });
    near.observe(el);
  }

  (window.PSQ = window.PSQ || []).push([
    "recently-viewed",
    {
      interact: false, // the first click on a link or button, see mount()
      cls: ({ s }) => `ps-rv ps-rv--${s.layout === "grid" ? "grid" : "row"} ps-rv--n-${s.numbering || "lead"}`,
      attrs: () => ({ hidden: true }), // until mount() knows what this shopper has viewed
      html: ({ s }, PS) => `<div class="ps-rv__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}"><div class="ps-rv__head"><h2 class="ps-rv__heading ps-heading">${PS.esc(s.heading)}</h2>${
        s.show_clear === false ? "" : `<button type="button" class="ps-rv__clear">${PS.esc(s.clear_label || "Clear")}</button>`
      }</div><ul class="ps-rv__list" role="list"></ul><p class="ps-visually-hidden" aria-live="polite"></p></div>`,
      mount,
    },
  ]);
})();
