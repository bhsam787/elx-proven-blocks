/* Customer Photo Wall: real buyers' photos (merchant-provided) in a strip or
   a grid, with name, stars and quote. A tap opens a lightbox (<dialog>, top
   layer: no theme transform can trap it) with an optional "Shop this" link,
   priced from /products/<handle>.js on open. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const photosOf = (s, PS) => {
    const photos = [];
    for (let i = 1; i <= 12; i++) {
      if (s[`image_${i}`]) {
        photos.push({
          img: s[`image_${i}`],
          name: s[`name_${i}`] || "",
          quote: s[`quote_${i}`] || "",
          stars: Math.min(5, Math.max(0, Math.round(Number(s[`stars_${i}`]) || 0))),
          product: String(s[`product_${i}`] || "").trim(),
        });
      }
    }
    // Admin preview only: sample captions when the merchant hasn't written any (never live).
    if (!photos.some((p) => p.name || p.quote || p.stars) && PS.preview) {
      const SAMPLE = [
        ["Anna K.", "So soft, I wear it almost every day."],
        ["Jonas M.", "Fits true to size and still looks new after many washes."],
        ["Sofia R.", "Warm without being bulky. Ordered a second colour."],
        ["Lukas B.", "Great quality for the price."],
      ];
      photos.forEach((p, i) => {
        const [name, quote] = SAMPLE[i % SAMPLE.length];
        Object.assign(p, { name, quote, stars: 5 });
      });
    }
    return photos;
  };
  const STAR = '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>';
  const stars = (n) =>
    n
      ? `<span class="ps-ugc__stars" role="img" aria-label="${n}/5">${[1, 2, 3, 4, 5]
          .map((k) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="${k <= n ? "is-on" : ""}">${STAR}</svg>`)
          .join("")}</span>`
      : "";
  const who = (p, s, esc) =>
    p.name || s.verified_label
      ? `<span class="ps-ugc__who">${p.name ? `<b>${esc(p.name)}</b>` : ""}${
          s.verified_label ? `<span class="ps-ugc__ok">${esc(s.verified_label)}</span>` : ""
        }</span>`
      : "";
  const alt = (p) => (p.name ? `${p.name}: ${p.quote || ""}`.trim() : p.quote || "");
  const arrow = (d) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const LEFT = arrow("M14.5 6 8.5 12l6 6");
  const RIGHT = arrow("m9.5 6 6 6-6 6");

  function html({ s, ctx, id: root }, PS) {
    const esc = PS.esc;
    const photos = photosOf(s, PS);
    if (!photos.length)
      return ctx.design || PS.preview ? `<p class="ps-ugc__empty">Add your customers' photos ${PS.preview ? "in the Content tab" : "(in the ELX - Proven Section app)"} to show them here.</p>` : "";
    const caption = (p) =>
      s.captions === "hidden" || (!p.quote && !p.name && !p.stars)
        ? ""
        : `<span class="ps-ugc__cap">${stars(p.stars)}${p.quote ? `<q class="ps-ugc__quote">${esc(p.quote)}</q>` : ""}${who(p, s, esc)}</span>`;
    const open = s.lightbox !== false;
    const id = `${root}-ugc`;

    const tiles = photos
      .map((p, i) => {
        const img = `<img class="ps-ugc__img" src="${esc(PS.sized(p.img, 900))}" alt="${esc(alt(p))}" width="600" height="750" loading="lazy">`;
        const inner = `<span class="ps-ugc__media">${img}${s.captions === "overlay" ? caption(p) : ""}</span>${
          s.captions === "below" ? caption(p) : ""
        }`;
        return `<li class="ps-ugc__item">${
          open
            ? `<button type="button" class="ps-ugc__tile" data-i="${i}" aria-haspopup="dialog" aria-label="${esc(
                `${p.name || s.heading || ""} ${i + 1}/${photos.length}`.trim(),
              )}">${inner}</button>`
            : `<div class="ps-ugc__tile">${inner}</div>`
        }</li>`;
      })
      .join("");

    const box = () => `<dialog class="ps-ugc__box" aria-label="${esc(s.heading || "Photo")}"><div class="ps-ugc__panel"><button type="button" class="ps-ugc__close" aria-label="Close">${arrow("M6.5 6.5l11 11M17.5 6.5l-11 11")}</button><div class="ps-ugc__big"></div><div class="ps-ugc__info" aria-live="polite"></div>${
      photos.length > 1
        ? `<button type="button" class="ps-ugc__step ps-ugc__step--prev" data-dir="-1" aria-label="Previous">${LEFT}</button><button type="button" class="ps-ugc__step ps-ugc__step--next" data-dir="1" aria-label="Next">${RIGHT}</button>`
        : ""
    }</div></dialog>`;
    return `<div class="ps-ugc__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
${
  s.heading || s.subheading || s.layout !== "grid"
    ? `<div class="ps-ugc__head"><div class="ps-ugc__titles">${s.heading ? `<h3 class="ps-ugc__heading ps-heading">${esc(s.heading)}</h3>` : ""}${
        s.subheading ? `<p class="ps-ugc__sub">${esc(s.subheading)}</p>` : ""
      }</div>${
        s.layout !== "grid" && photos.length > 1
          ? `<div class="ps-ugc__nav"><button type="button" class="ps-ugc__arrow" data-dir="-1" aria-controls="${id}" aria-label="Previous" disabled>${LEFT}</button><button type="button" class="ps-ugc__arrow" data-dir="1" aria-controls="${id}" aria-label="Next">${RIGHT}</button></div>`
          : ""
      }</div>`
    : ""
}
<ul class="ps-ugc__list" id="${id}" role="list">${tiles}</ul>
${open ? box() : ""}</div>`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const esc = PS.esc;
    const photos = photosOf(s, PS);
    if (!photos.length) return;
    const list = el.querySelector(".ps-ugc__list");

    // Strip arrows: scroll by one visible page.
    const arrows = el.querySelectorAll(".ps-ugc__arrow");
    const sync = () => {
      const max = list.scrollWidth - list.clientWidth - 2;
      arrows[0] && (arrows[0].disabled = list.scrollLeft <= 2);
      arrows[1] && (arrows[1].disabled = list.scrollLeft >= max);
      el.classList.toggle("is-static", max <= 0);
    };
    arrows.forEach((button) =>
      button.addEventListener("click", () => list.scrollBy({ left: Number(button.dataset.dir) * list.clientWidth * 0.9, behavior: PS.reducedMotion() ? "auto" : "smooth" })),
    );
    if (arrows.length) {
      list.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
      // Also runs once now, after the browser's own layout.
      if (window.ResizeObserver) new ResizeObserver(sync).observe(list);
      else sync();
    }

    // Lightbox.
    const box = el.querySelector(".ps-ugc__box");
    if (!box) return;
    const big = box.querySelector(".ps-ugc__big");
    const info = box.querySelector(".ps-ugc__info");
    const cache = {};
    let at = 0;

    const product = (handle) =>
      (cache[handle] =
        cache[handle] ||
        fetch(`${ctx.routes.products}/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null));

    const show = (i) => {
      at = (i + photos.length) % photos.length;
      const p = photos[at];
      big.innerHTML = `<img src="${esc(PS.sized(p.img, 1600))}" alt="${esc(alt(p))}" width="900" height="1125">`;
      const link = p.product
        ? `<a class="ps-ugc__shop" href="${esc(`${ctx.routes.products}/${p.product}`)}"><span class="ps-ugc__shop-name">${esc(s.shop_label || "Shop this")}</span><span class="ps-ugc__shop-price"></span>${RIGHT}</a>`
        : "";
      info.innerHTML = `${stars(p.stars)}${p.quote ? `<q class="ps-ugc__quote">${esc(p.quote)}</q>` : ""}${who(p, s, esc)}${link}<span class="ps-ugc__count">${at + 1} / ${photos.length}</span>`;
      if (p.product && !PS.preview) {
        product(p.product).then((item) => {
          const a = info.querySelector(".ps-ugc__shop");
          if (!item || !a || photos[at] !== p) return;
          a.querySelector(".ps-ugc__shop-name").textContent = `${s.shop_label || "Shop this"}: ${item.title}`;
          a.querySelector(".ps-ugc__shop-price").textContent = PS.money(item.price, ctx);
        });
      }
    };

    list.addEventListener("click", (event) => {
      const tile = event.target.closest(".ps-ugc__tile[data-i]");
      if (!tile) return;
      show(Number(tile.dataset.i));
      if (box.showModal) box.showModal();
      else box.setAttribute("open", "");
      box.querySelector(".ps-ugc__close").focus();
    });
    box.addEventListener("click", (event) => {
      if (event.target === box || event.target.closest(".ps-ugc__close")) box.close ? box.close() : box.removeAttribute("open");
      const step = event.target.closest(".ps-ugc__step");
      if (step) show(at + Number(step.dataset.dir));
    });
    box.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") show(at + 1);
      if (event.key === "ArrowLeft") show(at - 1);
    });
  }

  (window.PSQ = window.PSQ || []).push(["customer-photos", {
    // "is-static" (everything fits, no arrows): a first guess for a wide page, mount() measures.
    cls({ s }, PS) {
      const n = photosOf(s, PS).length;
      return `ps-ugc ps-ugc--${s.layout === "grid" ? "grid" : "strip"} ps-ugc--cap-${s.captions || "below"} ps-qm--${s.quote_marks || "curly"}${s.layout !== "grid" && n > 1 && n < 5 ? " is-static" : ""}`;
    },
    html,
    mount,
  }]);
})();
