/* Story Circles: a swipe row of round links (collections, pages). Ring:
   gradient / accent / dashed / none; a tapped circle's ring fades (session).
   Mouse drag comes from ps-core (overflow-x rows); arrows on desktop. */
(window.PSQ = window.PSQ || []).push(["story-circles", (el, data, PS) => {
  const { s, ctx } = data;
  const esc = PS.esc;
  const items = [];
  for (let i = 1; i <= 12; i++) {
    const g = (k) => String(s[`${k}_${i}`] ?? "").trim();
    if (g("image") || g("label")) items.push({ i, img: g("image"), l: g("label"), u: g("link"), n: s[`new_${i}`] === true });
  }
  PS.tokens(el, s);
  const ring = s.ring || "gradient";
  el.classList.add("ps-cir", `ps-cir--${s.size || "medium"}`, `ps-cir--r-${ring}`, `ps-cir--a-${s.align === "left" ? "left" : "center"}`, `ps-cir--fit-${s.image_fit === "contain" ? "contain" : "cover"}`);
  if (s.ring_color_1) el.style.setProperty("--ps-cir-c1", s.ring_color_1);
  if (s.ring_color_2) el.style.setProperty("--ps-cir-c2", s.ring_color_2);
  if (s.tile_arrow != null) el.style.setProperty("--ps-cir-arrow", JSON.stringify(String(s.tile_arrow)));
  if (!items.length) {
    if (ctx.design || PS.preview) el.innerHTML = `<p class="ps-cir__empty">Add circles with a photo and a label in the ELX - Proven Section app.</p>`;
    return;
  }
  // Circles already tapped this session (by link).
  const KEY = `ps-cir-seen:${data.code}`;
  let seen = [];
  try {
    seen = JSON.parse(sessionStorage.getItem(KEY) || "[]");
  } catch {}
  const track = s.seen !== false && ring !== "none" && !ctx.design;
  const cdn = (u) => /cdn\.shopify|\/cdn\/shop\//.test(u);
  const src = (u) => esc(cdn(u) ? `${u}${u.includes("?") ? "&" : "?"}width=300` : u.replace(/ /g, "%20"));
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const circle = (x) => {
    const tag = x.u ? "a" : "div";
    const face = x.img
      ? `<img class="ps-cir__img" src="${src(x.img)}" alt="" width="300" height="300" loading="lazy" draggable="false">`
      : `<span class="ps-cir__initial" aria-hidden="true">${esc((x.l[0] || "").toUpperCase())}</span>`;
    return `<li class="ps-cir__item"><${tag} class="ps-cir__link${track && x.u && seen.includes(x.u) ? " is-seen" : ""}"${x.u ? ` href="${esc(x.u)}"` : ""} data-i="${x.i}"><span class="ps-cir__ring"><span class="ps-cir__face">${face}</span>${
      x.n ? `<span class="ps-cir__new"><span class="ps-visually-hidden">${esc(s.new_label || "New")}</span></span>` : ""
    }</span>${s.labels !== false && x.l ? `<span class="ps-cir__label">${esc(x.l)}</span>` : x.l ? `<span class="ps-visually-hidden">${esc(x.l)}</span>` : ""}</${tag}></li>`;
  };
  const id = `${el.id}-cir`;
  el.innerHTML = `<div class="ps-cir__wrap ps-surface">${s.heading ? `<h2 class="ps-cir__heading ps-heading" id="${id}-h">${esc(s.heading)}</h2>` : ""}<div class="ps-cir__viewport"><ul class="ps-cir__row" role="list"${
    s.heading ? ` aria-labelledby="${id}-h"` : ""
  }>${items.map(circle).join("")}</ul>${
    s.arrows !== false
      ? `<button type="button" class="ps-cir__arrow ps-cir__arrow--prev" aria-label="Scroll back" hidden>${svg("M14.5 6 8.5 12l6 6")}</button><button type="button" class="ps-cir__arrow ps-cir__arrow--next" aria-label="Scroll forward" hidden>${svg("m9.5 6 6 6-6 6")}</button>`
      : ""
  }</div></div>`;

  const row = el.querySelector(".ps-cir__row");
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
    const by = (d) => {
      row.scrollBy({ left: (rtl() ? -d : d) * row.clientWidth * 0.8, behavior: PS.reducedMotion() ? "auto" : "smooth" });
      PS.track(data, "interact");
    };
    prev.addEventListener("click", () => by(-1));
    next.addEventListener("click", () => by(1));
    row.addEventListener("scroll", update, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(update).observe(row);
    update();
  }
  row.addEventListener("click", (e) => {
    const link = e.target.closest(".ps-cir__link");
    if (!link) return;
    PS.track(data, "interact");
    const u = link.getAttribute("href");
    if (!track || !u) return;
    link.classList.add("is-seen");
    if (!seen.includes(u)) seen.push(u);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(seen));
    } catch {}
  });
}]);
