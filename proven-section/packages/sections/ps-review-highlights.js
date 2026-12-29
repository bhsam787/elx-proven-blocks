/* Review highlights: up to 12 customer quotes with stars, under a heading with the average rating. */
(() => {
  const STAR = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 1.6l2.5 5.2 5.7.8-4.1 4 1 5.7L10 14.6l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>'.repeat(5);

  (window.PSQ = window.PSQ || []).push([
    "review-highlights",
    {
      cls: ({ s }) => `ps-reviews ps-reviews--${s.look || "classic"}`,
      html({ s }, PS) {
        const icon = (name) => (name === "none" ? "" : PS.icon(name));
        const stars = (value, size = "") =>
          `<span class="ps-stars${size}" style="--ps-fill: ${(parseFloat(String(value).replace(",", ".")) || 0) * 20}%;" role="img" aria-label="${PS.esc(value)} out of 5 stars"><span class="ps-stars__base">${STAR}</span><span class="ps-stars__fill">${STAR}</span></span>`;
        const marks = PS.or(s.quote_marks, "“”");
        const [open = "", close = ""] = marks === "none" ? "" : marks;

        // Merchants may type HTML in the texts: printed as it is.
        let cards = "";
        for (let i = 1; i <= 12; i++) {
          const quote = s[`quote_${i}`], name = s[`name_${i}`] ?? "", meta = s[`meta_${i}`], photo = s[`avatar_${i}`], link = s[`link_${i}`], shot = s[`image_${i}`];
          if (!PS.has(quote)) continue;
          const picture = PS.has(shot) ? `<img class="ps-reviews__photo" src="${PS.esc(PS.sized(shot, 900))}" width="600" height="450" alt="${PS.esc(name)}" loading="lazy">` : "";
          // The link is on the name (without one, on the review); the photo opens the same page.
          cards += `<li class="ps-reviews__card ps-surface${s.show_border ? " ps-surface--bordered" : ""}" data-q="${open}">
            ${stars(s[`stars_${i}`])}
            <blockquote class="ps-reviews__quote">${PS.linked(`${open}${quote}${close}`, PS.has(name) ? "" : link)}${picture && PS.has(link) ? `<a href="${PS.esc(link)}" tabindex="-1" aria-hidden="true">${picture}</a>` : picture}</blockquote>
            <div class="ps-reviews__author">
              ${PS.has(photo)
                ? `<img class="ps-reviews__avatar ps-reviews__avatar--img" src="${PS.esc(PS.sized(photo, 200))}" width="68" height="68" alt="" loading="lazy">`
                : `<span class="ps-reviews__avatar" aria-hidden="true">${PS.esc([...name][0])}</span>`}
              <span class="ps-reviews__who"><strong>${PS.linked(name, PS.has(name) && link)}</strong>${PS.has(meta) ? `<span class="ps-muted">${meta}</span>` : ""}</span>
              ${s.show_verified && s[`verified_${i}`] !== false ? `<span class="ps-reviews__verified">${icon(PS.or(s.verified_icon, "badge-check"))}${s.verified_label}</span>` : ""}
            </div>
          </li>`;
        }
        const source = PS.has(s.source_label) ? ` ${PS.or(s.source_sep, "·")} <strong>${s.source_label}</strong>` : "";
        return `<div class="ps-reviews__inner">
          <div class="ps-reviews__head">
            <div class="ps-reviews__titles">
              ${PS.has(s.eyebrow) ? `<p class="ps-reviews__eyebrow">${s.eyebrow}</p>` : ""}
              ${PS.has(s.heading) ? `<h2 class="ps-reviews__heading ps-heading">${s.heading}</h2>` : ""}
            </div>
            ${PS.has(s.rating)
              ? `<div class="ps-reviews__summary">
                  <span class="ps-reviews__score">${s.rating}</span>
                  <span class="ps-reviews__summary-meta">${stars(s.rating, " ps-stars--lg")}<span class="ps-reviews__count ps-muted">${s.rating_text}${source}</span></span>
                </div>`
              : ""}
          </div>
          <ul class="ps-reviews__list" role="list">${cards}</ul>
          ${PS.has(s.link_label) && PS.has(s.link_url) ? `<a class="ps-reviews__link" href="${PS.esc(s.link_url)}">${s.link_label} ${icon(PS.or(s.link_icon, "arrow-right"))}</a>` : ""}
        </div>`;
      },
    },
  ]);
})();
