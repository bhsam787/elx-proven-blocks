/* Sold-Out Alternatives: when the selected variant is sold out, offers the
   same product's in-stock options and up to 12 similar products that are in stock
   (in the shopper's size when they have it). Hidden while the variant is
   available. Products: Shopify recommendations or a collection. */
(() => {
  const ICONS = { return: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5", check: "m5 12.5 4.2 4.2L19 7", star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z", heart: "M12 19s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 8.2a3.7 3.7 0 0 1 6.5 2.2C18.5 15 12 19 12 19Z" };

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const product = ctx.product;
    if (!product) return;
    const demo = PS.preview || ctx.design;
    const limit = Math.min(12, Math.max(1, Number(s.limit) || 2));
    const base = ctx.routes.root.replace(/\/?$/, "/");
    let touched = false;
    const touch = () => {
      if (!touched) PS.track(data, "interact");
      touched = true;
    };

    // products.json (collection source) has "29.00" strings in the shop's own
    // currency: convert them to the shopper's with Shopify's rate.
    const rate = Number(window.Shopify?.currency?.rate) || 1;
    const cents = (value) => (typeof value === "string" ? Math.round(parseFloat(value) * 100 * rate) : Number(value) || 0);
    const sized = (src, width) => {
      src = src && typeof src === "object" ? src.src || src.url : src;
      if (!src) return "";
      return PS.preview || /^data:/.test(src) ? src : `${src}${src.includes("?") ? "&" : "?"}width=${width}`;
    };
    /** One shape for /products/x.js, recommendations, collection products.json and preview data. */
    const norm = (p) => {
      const variants = (p.variants || []).map((v) => ({
        id: v.id,
        title: v.title,
        available: v.available !== false,
        price: cents(v.price),
        o: [v.option1, v.option2, v.option3].filter((x) => x != null),
      }));
      if (!variants.length && p.variant_id) variants.push({ id: p.variant_id, title: "", available: true, price: p.price, o: [] });
      return {
        id: p.id,
        title: p.title,
        url: p.url || `${base}products/${p.handle}`,
        price: p.variants?.length ? Math.min(...variants.map((v) => v.price)) : cents(p.price),
        compare: cents(p.compare_at_price ?? p.variants?.[0]?.compare_at_price),
        image: sized(p.featured_image || p.image || p.images?.[0], 240),
        variants,
      };
    };

    let pool = null;
    async function load() {
      if (pool) return pool;
      const samples = () => (pool = (window.PS_PREVIEW_DATA?.recommendations || []).map(norm));
      // Previews: the picked collection (the preview knows its products), else samples.
      if (PS.preview && !(s.source === "collection" && s.collection)) return samples();
      try {
        const url =
          s.source === "collection" && s.collection
            ? `${base}collections/${encodeURIComponent(s.collection)}/products.json?limit=32`
            : `${ctx.routes.recommendations || `${base}recommendations/products`}.json?product_id=${product.id}&limit=10&intent=related`;
        const response = await fetch(url, { headers: { Accept: "application/json" } });
        pool = response.ok ? ((await response.json()).products || []).map(norm) : [];
      } catch {
        pool = [];
      }
      if (PS.preview && !pool.length) return samples();
      return pool;
    }

    /** The variant to offer: in stock and in the shopper's size/colour when the product has it. */
    function pick(item, wanted) {
      const values = new Set(item.variants.flatMap((v) => v.o));
      const need = wanted.filter((value) => values.has(value));
      const fits = item.variants.filter((v) => v.available && need.every((value) => v.o.includes(value)));
      if (!fits.length) return null;
      return { variant: fits.length === 1 ? fits[0] : null };
    }

    function card(item, choice) {
      const add =
        s.show_add !== false && choice.variant
          ? `<button type="button" class="ps-alt__add" data-id="${choice.variant.id}" aria-label="${PS.esc(s.add_label || "Add")}: ${PS.esc(item.title)}">${PS.esc(s.add_label || "Add")}</button>`
          : `<a class="ps-alt__add ps-alt__add--link" href="${PS.esc(item.url)}">${PS.esc(s.view_label || "View")}</a>`;
      const was = item.compare > item.price ? `<s class="ps-muted">${PS.esc(PS.money(item.compare, ctx))}</s>` : "";
      return `<li class="ps-alt__item"><a class="ps-alt__media" href="${PS.esc(item.url)}" tabindex="-1" aria-hidden="true">${
        item.image ? `<img src="${PS.esc(item.image)}" alt="" width="120" height="120" loading="lazy">` : ""
      }</a><span class="ps-alt__info"><a class="ps-alt__title" href="${PS.esc(item.url)}">${PS.esc(item.title)}</a>${s.show_price === false ? "" : `<span class="ps-alt__price"><strong>${PS.esc(PS.money(item.price, ctx))}</strong>${was}</span>`}${
        s.show_stock === false ? "" : `<span class="ps-alt__stock">${PS.esc(s.stock_label || "In stock")}</span>`
      }</span>${add}</li>`;
    }

    let run = 0;
    async function draw(id) {
      const ticket = ++run;
      const variant = PS.variant(ctx, id);
      const soldOut = variant ? !variant.available : !product.available;
      if (!soldOut && !demo) {
        el.hidden = true;
        el.innerHTML = "";
        return;
      }
      const current = variant || product.variants?.[0] || {};
      const wanted = [current.option1, current.option2, current.option3].filter((x) => x != null);
      // Same product, other options in stock: share a value with the sold-out one first.
      const others = (product.variants || []).filter((v) => v.id !== current.id && v.available);
      const shares = (v) => [v.option1, v.option2, v.option3].some((x) => x != null && wanted.includes(x));
      const options =
        s.show_options !== false ? [...others.filter(shares), ...others.filter((v) => !shares(v))].slice(0, 6) : [];
      const items = [];
      for (const item of await load()) {
        if (items.length >= limit) break;
        if (Number(item.id) === Number(product.id)) continue;
        const choice = pick(item, wanted);
        if (choice) items.push(card(item, choice));
      }
      if (ticket !== run) return;
      if (!items.length && !options.length) {
        el.hidden = true;
        return;
      }
      const url = (v) => `${product.url || location.pathname}${(product.url || "").includes("?") ? "&" : "?"}variant=${v.id}`;
      const chips = options.length
        ? `<div class="ps-alt__options"><p class="ps-alt__label">${PS.esc(s.options_label || "")}</p><ul class="ps-alt__chips">${options
            .map((v) => `<li><a class="ps-alt__chip" href="${PS.esc(url(v))}" data-variant="${v.id}">${PS.esc(v.title)}</a></li>`)
            .join("")}</ul></div>`
        : "";
      const note =
        ctx.design && !soldOut ? `<p class="ps-alt__note">${PS.esc("Preview: shoppers see this only when the option they picked is sold out.")}</p>` : "";
      const icon =
        s.icon === "none"
          ? ""
          : `<span class="ps-alt__icon" aria-hidden="true">${
              PS.iconImg(s.icon) ||
              `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[s.icon] || ICONS.return}"/></svg>`
            }</span>`;
      el.hidden = false;
      el.innerHTML = `<div class="ps-alt__box ps-surface${s.show_border === false ? "" : " ps-surface--bordered"}">${note}<div class="ps-alt__head">${icon}<div><p class="ps-alt__heading ps-heading">${PS.esc(
        s.heading,
      )}</p>${s.text ? `<p class="ps-alt__text ps-muted">${PS.esc(s.text)}</p>` : ""}</div></div>${chips}${
        items.length ? `<ul class="ps-alt__list" role="list">${items.join("")}</ul>` : ""
      }${s.more_label && s.more_link ? `<a class="ps-alt__more" href="${PS.esc(s.more_link)}">${PS.esc(s.more_label)}</a>` : ""}<p class="ps-visually-hidden" aria-live="polite"></p></div>`;
    }

    el.addEventListener("click", async (event) => {
      const target = event.target.closest("a, button");
      if (!target) return;
      touch();
      if (!target.matches("button.ps-alt__add") || target.disabled) return;
      target.disabled = true;
      try {
        await PS.addToCart({ id: Number(target.dataset.id), quantity: 1 });
        PS.track(data, "add_to_cart");
        target.textContent = s.added_label || "Added";
        target.classList.add("is-added");
        const live = el.querySelector("[aria-live]");
        if (live) live.textContent = s.added_label || "Added";
      } catch {
        target.disabled = false;
      }
    });

    draw(PS.variantId() || product.variant);
    PS.onVariantChange((id) => el.isConnected && draw(id));
  }

  // Hidden until mount() finds the selected variant sold out.
  (window.PSQ = window.PSQ || []).push([
    "sold-out-alternatives",
    { interact: false, cls: () => "ps-alt", attrs: () => ({ hidden: true }), html: () => "", mount },
  ]);
})();
