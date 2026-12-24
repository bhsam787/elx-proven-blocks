/* Limited edition label: only on products the merchant tagged (e.g.
   "limited", or "last-chance" for a retiring piece), so the scarcity is real.
   Optional row of other limited pieces from a chosen collection. */
(window.PSQ = window.PSQ || []).push([
  "limited-edition",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const text = (value) => String(value ?? "").trim();
    const list = (value) => text(value).toLowerCase().split(/\s*,\s*/).filter(Boolean);
    const tags = (ctx.product?.tags || []).map((t) => t.toLowerCase());
    const has = (wanted) => wanted.some((tag) => tags.includes(tag));
    const last = has(list(s.last_tags));
    const limited = last || has(list(s.tags)) || PS.preview;
    if (!limited) {
      if (ctx.design && ctx.product) {
        el.innerHTML = `<p class="ps-ltd__note">Limited edition label: shows only on products tagged ${esc(text(s.tags) || "limited")}.</p>`;
      } else el.style.display = "none";
      return;
    }
    PS.tokens(el, s);
    const layout = ["ribbon", "pill", "banner"].includes(s.layout) ? s.layout : "ribbon";
    el.classList.add("ps-ltd", `ps-ltd--${layout}`);
    if (last) el.classList.add("ps-ltd--last");
    if (s.background_color) el.classList.add("ps-ltd--bg");
    const ICONS = {
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
      fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z"/>',
    };
    const ico = last ? s.last_icon || "clock" : s.icon;
    const icon = PS.iconImg(ico) || `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[ico] || ICONS.sparkle}</svg>`;
    const label = text(last ? s.last_label : s.label);
    const line = text(last ? s.last_line : s.line);
    el.innerHTML = `<div class="ps-ltd__box">
        <p class="ps-ltd__label">${icon}<span>${esc(label)}</span></p>
        ${line ? `<p class="ps-ltd__line">${esc(line)}</p>` : ""}
      </div><div class="ps-ltd__more" hidden></div>`;

    // Other limited pieces (collection products, or sample products in previews).
    const handle = text(s.collection);
    if (s.show_more === false || (!handle && !PS.preview)) return;
    const more = el.querySelector(".ps-ltd__more");
    const count = Math.min(12, Math.max(1, Number(s.more_count) || 3));
    const root = (ctx.routes?.root || "/").replace(/\/?$/, "/");
    const draw = (items) => {
      items = items.filter((item) => item.id !== ctx.product?.id).slice(0, count);
      if (!items.length) return;
      more.innerHTML = `${text(s.more_heading) ? `<p class="ps-ltd__more-title">${esc(s.more_heading)}</p>` : ""}<ul class="ps-ltd__cards">${items
        .map(
          (item) => `<li><a class="ps-ltd__card" href="${esc(item.url)}">${item.image ? `<img src="${esc(item.image)}" alt="" width="56" height="56" loading="lazy">` : '<span class="ps-ltd__ph"></span>'}<span class="ps-ltd__meta"><span class="ps-ltd__title">${esc(item.title)}</span><span class="ps-ltd__price">${esc(PS.money(item.price, ctx))}</span></span></a></li>`,
        )
        .join("")}</ul>`;
      // Columns: 3 or 4, whichever leaves no lone card on the last row.
      const n = items.length;
      more.style.setProperty("--ps-ltd-n", n <= 4 ? Math.max(3, n) : n % 4 === 0 || n % 4 === 3 || n % 3 === 1 ? 4 : 3);
      more.hidden = false;
      more.addEventListener("click", (event) => event.target.closest("a") && PS.track(data, "interact"));
    };
    const samples = () => draw((window.PS_PREVIEW_DATA?.recommendations || []).map((item) => ({ ...item, url: item.url || "#" })));
    // Previews: the picked collection (the preview knows its products), else samples.
    if (PS.preview && !handle) return samples();
    const sized = (src) => (src ? `${src}${src.includes("?") ? "&" : "?"}width=160` : "");
    fetch(`${root}collections/${encodeURIComponent(handle)}/products.json?limit=${count + 4}`, { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : { products: [] }))
      .then(({ products = [] }) =>
        PS.preview && !products.length ? samples() : draw(
          products
            .filter((product) => product.variants?.some((variant) => variant.available))
            .map((product) => ({
              id: product.id,
              title: product.title,
              url: `${root}products/${product.handle}`,
              image: sized(product.images?.[0]?.src),
              price: Math.round(parseFloat(product.variants?.[0]?.price || 0) * 100),
            })),
        ),
      )
      .catch(() => PS.preview && samples());
  },
]);
