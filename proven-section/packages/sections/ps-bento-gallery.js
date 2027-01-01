/* Bento Gallery: 3-12 photo tiles in a mixed-size grid. Each pattern has a
   gap-free template (grid-template-areas) per tile count; phones get two
   columns (first tile wide, odd last tile wide) or a swipe row. */
(() => {
  const tilesOf = (s) => {
    const tiles = [];
    for (let i = 1; i <= 12; i++) {
      const g = (k) => String(s[`${k}_${i}`] ?? "").trim();
      if (g("image")) tiles.push({ img: g("image"), c: g("caption"), u: g("link"), l: g("label"), alt: g("alt"), m: g("marker"), f: g("focus") });
    }
    return tiles;
  };
  // Rows of tile letters (a = tile 1), 4 columns, for 3..8 tiles. "big-right" mirrors "big-left".
  const T = {
    "big-left": ["aabb aacc", "aabb aacd", "aabc aade", "aabc aade aaff", "aabc aade ffgg", "aabc aade fghh"],
    mosaic: ["aabc aabc", "aabc aadc", "baac daae", "aabc aabd eeff", "aabc aabd efgg", "aabc aabd efgh"],
    magazine: ["baaa bccc", "baaa bcdd", "abbc adec", "bbcc daae daaf", "abbc adec ffgg", "abbc adec fghh"],
  };
  const letter = (i) => String.fromCharCode(97 + i);
  const rowsOf = (s, n) => {
    const pat = s.pattern || "big-left";
    const list = T[pat === "big-right" ? "big-left" : pat] || T["big-left"];
    const rows = n < 3 ? [n === 1 ? "aaaa" : "aabb"] : list[Math.min(n, 8) - 3].split(" ");
    // 9-12 tiles: extra rows of up to 4 under the 8-tile pattern.
    for (let i = 8; i < n; i += 4) {
      const k = Math.min(4, n - i);
      rows.push([0, 1, 2, 3].map((c) => letter(i + Math.min(k - 1, Math.floor((c * k) / 4)))).join(""));
    }
    return pat === "big-right" ? rows.map((r) => [...r].reverse().join("")) : rows;
  };
  const areas = (rows) => rows.map((x) => `"${[...x].join(" ")}"`).join(" ");
  const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // No mount(): the page needs no script for it. Links count as "interact" by themselves.
  (window.PSQ = window.PSQ || []).push(["bento-gallery", {
    cls: ({ s }) =>
      `ps-bn ps-bn--${s.pattern || "big-left"} ps-bn--rh-${s.row_height || "medium"} ps-bn--gap-${s.gap || "medium"} ps-bn--cap-${s.captions || "overlay"} ps-bn--m-${s.phone_layout === "row" ? "row" : "grid"} ps-bn--a-${s.header_align === "center" ? "center" : "left"}${s.hover_zoom !== false ? " ps-bn--zoom" : ""}`,
    style({ s }, PS) {
      const n = tilesOf(s).length;
      if (!n) return PS.style(s);
      const rows = rowsOf(s, n);
      // Phones: two columns, the first tile big, an odd last tile full width.
      const m = ["aa", "aa"];
      for (let i = 1; i < n; i += 2) m.push(letter(i) + letter(i + 1 < n ? i + 1 : i));
      return `${PS.style(s)}--ps-bn-per: ${Math.ceil((n - 1) / Math.ceil((n - 1) / 6))}; --ps-bn-areas: ${areas(rows)}; --ps-bn-rows: ${rows.length}; --ps-bn-m: ${areas(m)};`;
    },
    html({ s, ctx }, PS) {
      const esc = PS.esc;
      const tiles = tilesOf(s);
      if (!tiles.length) return ctx.design || PS.preview ? `<p class="ps-bn__empty">Add 3 to 12 photos in the ${PS.preview ? "Content tab" : "ELX: Sections, Cart & Bundles app"}.</p>` : "";
      const caps = s.captions || "overlay";
      const letters = rowsOf(s, tiles.length).join("");
      const cdn = (u) => /cdn\.shopify|\/cdn\/shop\//.test(u);
      const src = (u, w) => esc(PS.sized(u, w));
      const tile = (t, i) => {
        const tag = t.u ? "a" : "div";
        const big = letters.split(letter(i)).length > 3;
        const cap = t.c && caps !== "hidden" ? `<span class="ps-bn__caption">${esc(t.c)}${t.u && s.link_arrow !== false ? `<span class="ps-bn__arrow">${ARROW}</span>` : ""}</span>` : "";
        return `<li class="ps-bn__item" style="grid-area:${letter(i)}"><${tag} class="ps-bn__tile${big ? " ps-bn__tile--big" : ""}"${t.u ? ` href="${esc(t.u)}"` : ""}><span class="ps-bn__media"${t.m ? ` data-m="${esc(t.m)}"` : ""}><img class="ps-bn__img" src="${src(t.img, big ? 1400 : 800)}"${
          cdn(t.img) ? ` srcset="${src(t.img, 500)} 500w, ${src(t.img, 900)} 900w, ${src(t.img, 1400)} 1400w" sizes="(max-width: 749px) 90vw, ${big ? 50 : 25}vw"` : ""
        } alt="${esc(t.alt || t.c)}" width="900" height="900" loading="lazy"${["top", "bottom"].includes(t.f) ? ` style="object-position:50% ${t.f}"` : ""}>${t.l ? `<span class="ps-bn__label">${esc(t.l)}</span>` : ""}${caps === "overlay" ? cap : ""}</span>${caps === "below" ? cap : ""}</${tag}></li>`;
      };
      const head = s.heading || s.text || s.button_label
        ? `<div class="ps-bn__head"><div class="ps-bn__intro">${s.heading ? `<h2 class="ps-bn__heading ps-heading">${esc(s.heading)}</h2>` : ""}${s.text ? `<p class="ps-bn__text">${esc(s.text)}</p>` : ""}</div>${
            s.button_label ? `<a class="ps-bn__btn" href="${esc(s.button_url || "#")}">${esc(s.button_label)}</a>` : ""
          }</div>`
        : "";
      return `<div class="ps-bn__wrap ps-surface">${head}<ul class="ps-bn__grid" role="list">${tiles.map(tile).join("")}</ul></div>`;
    },
  }]);
})();
