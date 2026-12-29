/* Trust badges: a heading, the store's payment icons and up to 12 short points. */
(window.PSQ = window.PSQ || []).push([
  "trust-badges",
  {
    cls: ({ s }) => `ps-trust ps-trust--${s.layout} ps-trust--${s.look || "classic"}`,
    html(data, PS) {
      const { s } = data;
      const icon = PS.or(s.heading_icon, "lock");
      // Merchants may type HTML in the texts: printed as it is.
      let points = "";
      for (let i = 1; i <= 12; i++) {
        const text = s[`point_${i}`], link = s[`point_link_${i}`];
        if (!PS.has(text)) continue;
        points += `<li class="ps-trust__point">${PS.icon(s[`point_icon_${i}`])}<span>${PS.has(link) ? `<a class="ps-trust__a" href="${PS.esc(link)}">${text}</a>` : text}</span></li>`;
      }
      // The merchant's own badges follow the payment icons.
      let own = "";
      for (let i = 1; i <= 12; i++) {
        const src = s[`badge_image_${i}`];
        if (!PS.has(src)) continue;
        const image = `<img class="ps-trust__img" src="${PS.esc(PS.sized(src, 300))}" alt="${PS.esc(s[`badge_alt_${i}`])}" width="38" height="24" loading="lazy">`;
        own += `<li class="ps-trust__own">${PS.linked(image, s[`badge_link_${i}`])}</li>`;
      }
      // The payment icons come from Liquid. A store without any gets an empty list, which the CSS leaves out.
      return `<div class="ps-trust__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${
        PS.has(s.heading) ? `<p class="ps-trust__heading">${icon === "none" ? "" : PS.icon(icon)}<span>${s.heading}</span></p>` : ""
      }${
        s.show_payment || own ? `<ul class="ps-trust__pay" aria-label="${PS.esc(s.payment_label)}">${s.show_payment ? (PS.live(data)[0] ?? "") : ""}${own}</ul>` : ""
      }${
        points ? `<ul class="ps-trust__points">${points}</ul>` : ""
      }</div>`; // no spaces between them: the CSS hides a box that is :empty
    },
  },
]);
