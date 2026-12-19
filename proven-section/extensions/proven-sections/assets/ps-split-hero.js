/* Split Product Hero: 2-3 side-by-side panels (image, headline, "best for"
   line, live "from" price, button), each going straight to a product or
   collection. Stacks or swipes on phones. */
(window.PSQ = window.PSQ || []).push([
  "split-hero",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);
    const base = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const panels = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({
        n,
        image: s[`image_${n}`],
        heading: s[`heading_${n}`],
        text: s[`text_${n}`],
        product: s[`product_${n}`],
        link: s[`link_${n}`],
        button: s[`button_${n}`],
      }))
      .filter((panel) => panel.heading);
    if (!panels.length) return void (el.style.display = "none");
    el.classList.add(
      "ps-hro",
      `ps-hro--${s.text_position === "below" ? "below" : "overlay"}`,
      `ps-hro--${["small", "large"].includes(s.height) ? s.height : "medium"}`,
      `ps-hro--${s.mobile === "swipe" ? "swipe" : "stack"}`,
    );
    if (panels.length > 3) el.classList.add("ps-hro--many");
    const arrow =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    const href = (panel) => panel.link || (panel.product ? `${base}products/${panel.product}` : `${base}collections/all`);

    el.innerHTML = `<div class="ps-hro__grid" data-count="${panels.length}">${panels
      .map(
        (panel) =>
          `<a class="ps-hro__panel" href="${PS.esc(href(panel))}" data-n="${panel.n}"><span class="ps-hro__media">${
            panel.image
              ? `<img src="${PS.esc(panel.image)}" alt="" width="1200" height="1200"${panel.n > 1 ? ' loading="lazy"' : ""}>`
              : ""
          }</span><span class="ps-hro__copy"><span class="ps-hro__heading ps-heading">${PS.esc(panel.heading)}</span>${
            panel.text ? `<span class="ps-hro__text">${PS.esc(panel.text)}</span>` : ""
          }<span class="ps-hro__price" hidden></span>${
            panel.button ? `<span class="ps-hro__button">${PS.esc(panel.button)}${arrow}</span>` : ""
          }</span></a>`,
      )
      .join("")}</div>`;

    let touched = false;
    el.addEventListener("click", (event) => {
      if (!event.target.closest("a") || touched) return;
      touched = true;
      PS.track(data, "interact");
    });

    if (s.show_price === false) return;
    const show = (panel, cents) => {
      const node = el.querySelector(`.ps-hro__panel[data-n="${panel.n}"] .ps-hro__price`);
      if (!node || !(cents > 0)) return;
      node.innerHTML = PS.fill(s.price_label || "From {price}", { price: PS.money(cents, ctx) });
      node.hidden = false;
    };
    panels.forEach((panel, i) => {
      if (panel.product && !PS.preview) {
        fetch(`${base}products/${encodeURIComponent(panel.product)}.js`, { headers: { Accept: "application/json" } })
          .then((r) => (r.ok ? r.json() : null))
          .then((p) => p && show(panel, p.price_min ?? p.price))
          .catch(() => {});
      } else if (PS.preview) {
        // Sample prices in the admin preview.
        show(panel, i ? window.PS_PREVIEW_DATA?.recommendations?.[i]?.price : ctx.product?.price);
      }
    });
  },
]);
