/* Sale shortcut tiles: 2-4 big tiles by discount level ("10% off",
   "30% off", "50% off", "All deals") that link straight to the matching
   collection. Optional product counts; hides itself after the end date. */
(() => {
  const text = (value) => String(value ?? "").trim();
  const tilesOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({ label: text(s[`label_${n}`]), sub: text(s[`sub_${n}`]), handle: text(s[`collection_${n}`]), url: text(s[`url_${n}`]), color: text(s[`color_${n}`]), img: text(s[`image_${n}`]), count: s[`count_${n}`] !== false }))
      .filter((tile) => tile.label);
  // Links are printed without the language's root ("/de/"): mount() adds it where there is one.
  const autoLink = (tile) => `collections/${tile.handle ? encodeURIComponent(tile.handle) : "all"}`;
  const rootUrl = (ctx) => (ctx.routes?.root || "/").replace(/\/?$/, "/");
  // End date "2026-12-01 23:59" in the shopper's time zone.
  const endOf = (s) => text(s.end_date).match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  // With an end date it is printed hidden: mount() knows the time. Never hidden in the theme editor.
  const dated = ({ s, ctx }, PS) => !!endOf(s) && !ctx.design && !PS.preview;
  const dark = (hex) => {
    const m = hex.match(/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
    if (!m) return true;
    const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
  };
  const AP = { arrow: "M4.5 12h15M13.5 6l6 6-6 6", cart: "M3 4h2.2l2.2 11h10.2l2-7.6H6.3M9 19h.01M17 19h.01", tag: "M3.5 12.5V4.5h8l8.5 8.5-8 8z M8 8.5h.01" };

  (window.PSQ = window.PSQ || []).push([
    "sale-tiles",
    {
      cls: ({ s }) => (tilesOf(s).length ? `ps-off ps-off--${s.layout === "grid" ? "grid" : "row"}` : ""),
      style(data, PS) {
        const { s } = data;
        const n = tilesOf(s).length;
        if (!n) return "display: none;";
        return `${PS.style(s)}--ps-off-n: ${n}; ${s.watermark != null ? `--ps-off-wm: ${JSON.stringify(String(s.watermark))}; ` : ""}${dated(data, PS) ? "display: none;" : ""}`;
      },
      attrs: (data, PS) => ({ hidden: dated(data, PS) }),
      html({ s }, PS) {
        const esc = PS.esc;
        const tiles = tilesOf(s);
        if (!tiles.length) return "";
        // Automatic colours: a heat scale from soft to full accent.
        const levels = { 1: [100], 2: [22, 100], 3: [14, 40, 100], 4: [12, 30, 82, 100] }[tiles.length] || tiles.map((_, i) => Math.round(12 + (88 * i) / (tiles.length - 1)));
        const ai = s.arrow_icon || "arrow";
        const ARROW = ai === "none" ? "" : PS.iconImg(ai, "ps-off__arrow") || `<svg class="ps-off__arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${AP[ai] || AP.arrow}"/></svg>`;
        return `<div class="ps-off__box">
      ${text(s.heading) ? `<h2 class="ps-off__heading ps-heading">${esc(s.heading)}</h2>` : ""}
      ${text(s.subheading) ? `<p class="ps-off__sub ps-muted">${esc(s.subheading)}</p>` : ""}
      <ul class="ps-off__tiles">${tiles
        .map((tile, i) => {
          const href = tile.url || `/${autoLink(tile)}`;
          const style = tile.color
            ? `--ps-off-bg:${tile.color};--ps-off-ink:${dark(tile.color) ? "#fff" : "#111"}`
            : `--ps-off-mix:${levels[i]}%${tiles.length > 4 ? `;--ps-off-w:${(0.15 + (0.85 * i) / (tiles.length - 1)).toFixed(2)}` : ""}`;
          const solid = tile.color ? dark(tile.color) : levels[i] >= 60;
          return `<li><a class="ps-off__tile${solid ? " is-solid" : ""}${tile.color ? " is-custom" : ""}${tile.img ? " is-photo" : ""}" href="${esc(href)}" style="${esc(style)}">
            ${tile.img ? `<span class="ps-off__photo"><img src="${esc(PS.sized(tile.img, 900))}" alt="" width="600" height="400" loading="lazy"></span>` : ""}<span class="ps-off__label">${esc(tile.label)}</span>
            ${tile.sub ? `<span class="ps-off__note">${esc(tile.sub)}</span>` : ""}
            <span class="ps-off__count" data-handle="${esc(tile.handle)}"${tile.count ? "" : " data-off"}${s.show_counts && tile.handle && tile.count ? ">&nbsp;" : " hidden>"}</span>${ARROW}</a></li>`;
        })
        .join("")}</ul>
    </div>`;
      },
      mount(el, data, PS) {
        const { s, ctx } = data;
        if (dated(data, PS)) {
          const [, y, m, d, h = "23", min = "59"] = endOf(s);
          if (Date.now() > new Date(+y, +m - 1, +d, +h, +min, 59).getTime()) return;
          el.hidden = false;
          el.style.display = "";
        }
        const root = rootUrl(ctx);
        if (root !== "/") {
          const links = el.querySelectorAll(".ps-off__tile");
          tilesOf(s).forEach((tile, i) => tile.url || links[i].setAttribute("href", root + autoLink(tile)));
        }
        // Optional product counts (up to 250 per collection, shown as "250+").
        if (!s.show_counts) return;
        const count = (node) => {
          const handle = node.dataset.handle;
          const show = (count) => {
            node.innerHTML = count ? PS.fill(text(s.count_label) || "{count}", { count: count >= 250 ? "250+" : count }) : "";
            node.hidden = !count;
          };
          if (PS.preview) return show(handle ? 24 : 120);
          if (!handle) return;
          fetch(`${root}collections/${encodeURIComponent(handle)}/products.json?limit=250`, { headers: { Accept: "application/json" } })
            .then((response) => (response.ok ? response.json() : {}))
            .then((json) => show(json.products?.length))
            .catch(() => show(0));
        };
        const all = () => el.querySelectorAll(".ps-off__count:not([data-off])").forEach(count);
        if (PS.preview) all();
        else PS.inView(el, all, { threshold: 0, rootMargin: "300px" });
      },
    },
  ]);
})();
