/* Benefit checklist: up to 12 benefits with an icon, a title and a short text. */
(window.PSQ = window.PSQ || []).push([
  "benefit-checklist",
  {
    cls: ({ s }) =>
      `ps-benefits ps-benefits--${s.layout} ps-benefits--icon-${s.icon_style} ps-benefits--${s.look || "classic"} ps-benefits--n-${s.numbering}`,
    html({ s, ctx }, PS) {
      const amount = PS.money(PS.or(s.amount, 50) * 100, ctx);
      // Merchants may type HTML in the texts: printed as it is.
      const fill = (text) => String(text).split("{amount}").join(amount);
      let items = "";
      for (let i = 1; i <= 12; i++) {
        const title = s[`title_${i}`], text = s[`text_${i}`], marker = s[`marker_${i}`];
        if (!PS.has(title)) continue;
        const icon = PS.icon(s[`icon_${i}`]);
        items += `<li class="ps-benefits__item"${PS.has(marker) ? ` data-n="${PS.esc(marker)}"` : ""}>
          ${s.icon_style === "badge" ? `<span class="ps-icon-badge">${icon}</span>` : icon}
          <span class="ps-benefits__copy">
            <strong class="ps-benefits__title">${PS.linked(fill(title), s[`link_${i}`])}</strong>
            ${s.show_text && PS.has(text) ? `<span class="ps-benefits__text ps-muted">${fill(text)}</span>` : ""}
          </span>
        </li>`;
      }
      return `<div class="ps-benefits__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
        ${PS.has(s.heading) ? `<h3 class="ps-benefits__heading ps-heading">${s.heading}</h3>` : ""}
        <ul class="ps-benefits__list">${items}</ul>
      </div>`;
    },
  },
]);
