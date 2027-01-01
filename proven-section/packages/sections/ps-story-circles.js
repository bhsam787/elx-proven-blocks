/* Story Circles: a swipe row of round links (collections, pages). Ring:
   gradient / accent / dashed / none; a tapped circle's ring fades (session).
   Mouse drag comes from ps-core (overflow-x rows); arrows on desktop. */
(() => {
  const itemsOf = (s) => {
    const items = [];
    for (let i = 1; i <= 12; i++) {
      const g = (k) => String(s[`${k}_${i}`] ?? "").trim();
      if (g("image") || g("label")) items.push({ img: g("image"), l: g("label"), u: g("link"), n: s[`new_${i}`] === true });
    }
    return items;
  };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  (window.PSQ = window.PSQ || []).push(["story-circles", {
    cls: ({ s }) => `ps-cir ps-cir--${s.size || "medium"} ps-cir--r-${s.ring || "gradient"} ps-cir--a-${s.align === "left" ? "left" : "center"} ps-cir--fit-${s.image_fit === "contain" ? "contain" : "cover"}`,
    style: ({ s }, PS) =>
      `${PS.style(s)}${s.ring_color_1 ? `--ps-cir-c1: ${s.ring_color_1}; ` : ""}${s.ring_color_2 ? `--ps-cir-c2: ${s.ring_color_2}; ` : ""}${s.tile_arrow != null ? `--ps-cir-arrow: ${JSON.stringify(String(s.tile_arrow))}; ` : ""}`,
    html({ s, ctx, id: root }, PS) {
      const esc = PS.esc;
      const items = itemsOf(s);
      if (!items.length) return ctx.design || PS.preview ? `<p class="ps-cir__empty">Add circles with a photo and a label in the ELX: Sections, Cart & Bundles app.</p>` : "";
      const circle = (x) => {
        const tag = x.u ? "a" : "div";
        const face = x.img
          ? `<img class="ps-cir__img" src="${esc(PS.sized(x.img, 300))}" alt="" width="300" height="300" loading="lazy" draggable="false">`
          : `<span class="ps-cir__initial" aria-hidden="true">${esc((x.l[0] || "").toUpperCase())}</span>`;
        return `<li class="ps-cir__item"><${tag} class="ps-cir__link"${x.u ? ` href="${esc(x.u)}"` : ""}><span class="ps-cir__ring"><span class="ps-cir__face">${face}</span>${
          x.n ? `<span class="ps-cir__new"><span class="ps-visually-hidden">${esc(s.new_label || "New")}</span></span>` : ""
        }</span>${s.labels !== false && x.l ? `<span class="ps-cir__label">${esc(x.l)}</span>` : x.l ? `<span class="ps-visually-hidden">${esc(x.l)}</span>` : ""}</${tag}></li>`;
      };
      const id = `${root}-cir`;
      return `<div class="ps-cir__wrap ps-surface">${s.heading ? `<h2 class="ps-cir__heading ps-heading" id="${id}-h">${esc(s.heading)}</h2>` : ""}<div class="ps-cir__viewport"><ul class="ps-cir__row" role="list" style="--ps-cir-n:${PS.fitCols(items.length, 8)}"${
        s.heading ? ` aria-labelledby="${id}-h"` : ""
      }>${items.map(circle).join("")}</ul>${
        s.arrows !== false
          ? `<button type="button" class="ps-cir__arrow ps-cir__arrow--prev" aria-label="Scroll back" hidden>${svg("M14.5 6 8.5 12l6 6")}</button><button type="button" class="ps-cir__arrow ps-cir__arrow--next" aria-label="Scroll forward" hidden>${svg("m9.5 6 6 6-6 6")}</button>`
          : ""
      }</div></div>`;
    },
    mount(el, data, PS) {
      const { s, ctx } = data;
      const row = el.querySelector(".ps-cir__row");
      if (!row) return;
      // Circles already tapped this session (by link).
      const KEY = `ps-cir-seen:${data.code}`;
      const track = s.seen !== false && s.ring !== "none" && !ctx.design;
      let seen = [];
      try {
        seen = JSON.parse(sessionStorage.getItem(KEY) || "[]");
      } catch {}
      if (track && seen.length)
        row.querySelectorAll("a.ps-cir__link").forEach((link) => link.classList.toggle("is-seen", seen.includes(link.getAttribute("href"))));

      const prev = el.querySelector(".ps-cir__arrow--prev");
      const next = el.querySelector(".ps-cir__arrow--next");
      if (prev) {
        const rtl = () => getComputedStyle(row).direction === "rtl";
        const update = () => {
          const x = Math.abs(row.scrollLeft);
          const max = row.scrollWidth - row.clientWidth;
          prev.hidden = x < 4;
          next.hidden = max - x < 4;
        };
        const by = (d) => row.scrollBy({ left: (rtl() ? -d : d) * row.clientWidth * 0.8, behavior: PS.reducedMotion() ? "auto" : "smooth" });
        prev.addEventListener("click", () => by(-1));
        next.addEventListener("click", () => by(1));
        row.addEventListener("scroll", update, { passive: true });
        // Also runs once now, after the browser's own layout.
        if (window.ResizeObserver) new ResizeObserver(update).observe(row);
        else update();
      }
      row.addEventListener("click", (e) => {
        const link = e.target.closest(".ps-cir__link");
        if (!link) return;
        PS.track(data, "interact"); // also circles without a link
        const u = link.getAttribute("href");
        if (!track || !u) return;
        link.classList.add("is-seen");
        if (!seen.includes(u)) seen.push(u);
        try {
          sessionStorage.setItem(KEY, JSON.stringify(seen));
        } catch {}
      });
    },
  }]);
})();
