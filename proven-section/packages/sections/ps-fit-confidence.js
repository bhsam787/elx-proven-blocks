/* Fit confidence: where the product sits between "runs small" and "runs large", with a share of happy customers and a returns note. */
(window.PSQ = window.PSQ || []).push([
  "fit-confidence",
  {
    cls: ({ s }) => `ps-fit ps-fit--${s.look || "classic"}`,
    html({ s }, PS) {
      const position = Math.min(5, Math.max(1, Number(s.position) || 1));
      const verdict = s[`label_${position}`];
      const icon = PS.or(s.icon, "ruler"), returnsIcon = PS.or(s.returns_icon, "return");
      let steps = "";
      for (let i = 1; i <= 5; i++) steps += `<span class="ps-fit__step${i === position ? " is-active" : ""}"></span>`;
      // Merchants may type HTML in the texts: printed as it is.
      return `<div class="ps-fit__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
        <div class="ps-fit__head">
          ${icon === "none" ? "" : `<span class="ps-icon-badge">${PS.icon(icon)}</span>`}
          <span class="ps-fit__title ps-heading">${s.heading}</span>
          <span class="ps-fit__verdict">${verdict}</span>
        </div>
        <div class="ps-fit__scale" role="img" aria-label="${PS.esc(s.heading)}: ${PS.esc(verdict)}">
          <div class="ps-fit__track">${steps}<span class="ps-fit__marker" style="left: ${(position - 1) * 20 + 10}%"></span></div>
          <div class="ps-fit__labels ps-muted" aria-hidden="true"><span>${s.label_1}</span><span>${s.label_3}</span><span>${s.label_5}</span></div>
        </div>
        ${s.show_stat ? `<p class="ps-fit__stat"><strong>${String(PS.or(s.percent_format, "{percent}%")).split("{percent}").join(s.percent)}</strong> <span>${s.stat_text}</span></p>` : ""}
        ${s.show_returns && PS.has(s.returns_text) ? `<p class="ps-fit__note">${returnsIcon === "none" ? "" : PS.icon(returnsIcon)}<span>${s.returns_text}</span></p>` : ""}${PS.has(s.link_label) && PS.has(s.link_url) ? PS.linked(PS.esc(s.link_label), s.link_url, "ps-fit__link") : ""}
      </div>`;
    },
  },
]);
