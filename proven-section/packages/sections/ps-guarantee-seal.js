/* Guarantee seal: a round seal ("30 days", ring text) next to the promise and a link to the policy. */
(window.PSQ = window.PSQ || []).push([
  "guarantee-seal",
  {
    cls: ({ s }) => `ps-guarantee ps-guarantee--${s.layout} ps-guarantee--${s.look || "classic"}`,
    html({ s, block }, PS) {
      const icon = (name) => (name === "none" ? "" : PS.icon(name));
      const ring = [...String(s.ring_text ?? "").toUpperCase()].slice(0, 30).join("");
      // Merchants may type HTML in the texts: printed as it is.
      const seal = PS.has(s.image)
        ? `<span class="ps-guarantee__seal is-photo"><img class="ps-guarantee__photo" src="${PS.esc(PS.sized(s.image, 360))}" alt="" width="120" height="120" loading="lazy"></span>`
        : `<span class="ps-guarantee__seal" aria-hidden="true">
          <svg viewBox="0 0 100 100" class="ps-guarantee__ring">
            <defs><path id="ps-ring-${block}" d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0"/></defs>
            <circle cx="50" cy="50" r="47" class="ps-guarantee__outer"/>
            <circle cx="50" cy="50" r="29" class="ps-guarantee__inner"/>
            <text class="ps-guarantee__ringtext"><textPath href="#ps-ring-${block}" startOffset="0" textLength="234" lengthAdjust="spacing">${PS.esc(ring)} ${PS.esc(PS.or(s.ring_symbol, "★"))}</textPath></text>
          </svg>
          <span class="ps-guarantee__days"><strong>${s.days}</strong><small>${PS.or(s.days_label, "days")}</small></span>
        </span>`;
      return `<div class="ps-guarantee__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
        ${seal}
        <div class="ps-guarantee__copy">
          <p class="ps-guarantee__title ps-heading">${icon(PS.or(s.title_icon, "badge-check"))}${s.title}</p>
          ${PS.has(s.text) && s.layout !== "compact" ? `<p class="ps-guarantee__text ps-muted">${s.text}</p>` : ""}
          ${PS.has(s.link_label) && PS.has(s.link_url) ? `<a class="ps-guarantee__link" href="${s.link_url}">${s.link_label} ${icon(PS.or(s.link_icon, "arrow-right"))}</a>` : ""}
        </div>
      </div>`;
    },
  },
]);
