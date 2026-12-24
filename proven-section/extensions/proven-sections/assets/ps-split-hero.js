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
        hm: s[`heading_mobile_${n}`],
        text: s[`text_${n}`],
        tm: s[`text_mobile_${n}`],
        mk: s[`marker_${n}`],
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
    if (s.numbering) el.classList.add(`ps-hro--n-${s.numbering}`);
    // Word between the Versus panels ("or" when never set).
    const or = String(s.or_label ?? "or").trim();
    if (or) el.style.setProperty("--ps-hro-or", JSON.stringify(or));
    else el.classList.add("ps-hro--no-or");
    // Button icon: arrow (default), cart, an uploaded icon, or none.
    const bi = s.button_icon || "arrow-right";
    const arrow = bi === "none" ? "" : PS.iconImg(bi) ||
      `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${bi === "cart" ? '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>' : '<path d="M5 12h14M13 6l6 6-6 6"/>'}</svg>`;
    // Optional phone-only copy: both spans are printed, CSS shows one per screen size.
    const ph = (d, m) => (m ? `<span class="ps-pd">${PS.esc(d)}</span><span class="ps-pm">${PS.esc(m)}</span>` : PS.esc(d));
    const mk = (panel) => (panel.mk ? ` data-m="${PS.esc(panel.mk)}"` : "");
    const href = (panel) => panel.link || (panel.product ? `${base}products/${panel.product}` : `${base}collections/all`);

    el.innerHTML = `<div class="ps-hro__grid" data-count="${panels.length}">${panels
      .map(
        (panel) =>
          `<a class="ps-hro__panel" href="${PS.esc(href(panel))}" data-n="${panel.n}"${mk(panel)}><span class="ps-hro__media">${
            panel.image
              ? `<img src="${PS.esc(panel.image)}" alt="" width="1200" height="1200"${panel.n > 1 ? ' loading="lazy"' : ""}>`
              : ""
          }</span><span class="ps-hro__copy"${mk(panel)}><span class="ps-hro__heading ps-heading">${ph(panel.heading, panel.hm)}</span>${
            panel.text ? `<span class="ps-hro__text">${ph(panel.text, panel.tm)}</span>` : ""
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
      // Previews know the picked products too; panels without one show a sample price.
      if (panel.product) {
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
