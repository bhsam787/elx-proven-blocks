/* Limited edition label: only on products the merchant tagged (e.g.
   "limited", or "last-chance" for a retiring piece), so the scarcity is real.
   Optional row of other limited pieces from a chosen collection. */
(() => {
  const text = (value) => String(value ?? "").trim();
  /** The first paint has both labels; Liquid puts the other one in an HTML comment (snippets/ps-live.liquid).
      Products without a tag have none: previews show "limited" anyway. */
  const liveOf = (data, PS) => {
    const live = PS.live(data);
    return live.length ? live : PS.preview ? ["", "", "<!--", "-->", ""] : null;
  };
  const note = ({ ctx }) => ctx.design && ctx.product;

  (window.PSQ = window.PSQ || []).push([
    "limited-edition",
    {
      cls: (data, PS) => {
        const { s } = data;
        return `ps-ltd ps-ltd--${["pill", "banner"].includes(s.layout) ? s.layout : "ribbon"} ${liveOf(data, PS)?.[4] ?? ""}${s.background_color ? " ps-ltd--bg" : ""}`;
      },
      style: (data, PS) => (liveOf(data, PS) ? PS.style(data.s) : note(data) ? "" : "display: none;"),
      html(data, PS) {
        const { s } = data;
        const esc = PS.esc;
        const live = liveOf(data, PS);
        if (!live) return note(data) ? `<p class="ps-ltd__note">Limited edition label: shows only on products tagged ${esc(text(s.tags) || "limited")}.</p>` : "";
        const box = (last) => {
          // Core's sparkle and fire without their small second shape.
          const icon = PS.icon(last ? s.last_icon || "clock" : s.icon || "sparkle").replace(/(<path[^>]*>)<path[^>]*>/, "$1");
          const line = text(last ? s.last_line : s.line), label = esc(text(last ? s.last_label : s.label)), link = text(last ? s.last_link : s.link);
          return `<div class="ps-ltd__box">
        <p class="ps-ltd__label">${icon}<span>${line ? label : PS.linked(label, link)}</span></p>
        ${line ? `<p class="ps-ltd__line">${PS.linked(esc(line), link, "ps-ltd__link")}</p>` : ""}
      </div>`;
        };
        return `${live[0]}${box(false)}${live[1]}${live[2]}${box(true)}${live[3]}<div class="ps-ltd__more" hidden></div>`;
      },
      // Other limited pieces (collection products, or sample products in previews).
      mount(el, { s, ctx }, PS) {
        const more = el.querySelector(".ps-ltd__more");
        const handle = text(s.collection);
        if (!more || s.show_more === false || (!handle && !PS.preview)) return;
        const esc = PS.esc;
        const count = Math.min(12, Math.max(1, Number(s.more_count) || 3));
        const root = ctx.routes.root.replace(/\/?$/, "/");
        const draw = (items) => {
          items = items.filter((item) => item.id !== ctx.product?.id).slice(0, count);
          if (!items.length) return;
          more.innerHTML = `${text(s.more_heading) ? `<p class="ps-ltd__more-title">${esc(s.more_heading)}</p>` : ""}<ul class="ps-ltd__cards">${items
            .map(
              (item) => `<li><a class="ps-ltd__card" href="${esc(item.url)}">${item.image ? `<img src="${esc(item.image)}" alt="" width="56" height="56" loading="lazy">` : '<span class="ps-ltd__ph"></span>'}<span class="ps-ltd__meta"><span class="ps-ltd__title">${esc(item.title)}</span>${s.show_price === false ? "" : `<span class="ps-ltd__price">${esc(PS.money(item.price, ctx))}</span>`}</span></a></li>`,
            )
            .join("")}</ul>${text(s.more_label) ? `<a class="ps-ltd__all" href="${esc(text(s.more_link) || (handle ? `${root}collections/${encodeURIComponent(handle)}` : "#"))}">${esc(s.more_label)}</a>` : ""}`;
          // Columns: 3 or 4, whichever leaves no lone card on the last row.
          const n = items.length;
          more.style.setProperty("--ps-ltd-n", n <= 4 ? Math.max(3, n) : n % 4 === 0 || n % 4 === 3 || n % 3 === 1 ? 4 : 3);
          more.hidden = false;
        };
        const samples = () => draw((window.PS_PREVIEW_DATA?.recommendations || []).map((item) => ({ ...item, url: item.url || "#" })));
        // Previews: the picked collection (the preview knows its products), else samples.
        if (PS.preview && !handle) return samples();
        const sized = (src) => (src ? `${src}${src.includes("?") ? "&" : "?"}width=160` : "");
        // products.json prices are in the shop's own currency.
        const rate = Number(window.Shopify?.currency?.rate) || 1;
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
                  price: Math.round(parseFloat(product.variants?.[0]?.price || 0) * 100 * rate),
                })),
            ),
          )
          .catch(() => PS.preview && samples());
      },
    },
  ]);
})();
