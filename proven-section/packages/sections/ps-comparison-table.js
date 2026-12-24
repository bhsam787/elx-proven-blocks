/* Comparison table: the store against "others", feature by feature (yes, partly, no). */
(window.PSQ = window.PSQ || []).push([
  "comparison-table",
  {
    cls: ({ s }) => `ps-compare ps-compare--${s.look || "classic"}`,
    html(data, PS) {
      const { s } = data;
      const text = (tag, cls, value) => (PS.has(value) ? `<${tag} class="${cls}">${value}</${tag}>` : "");
      // No name typed in: the shop's name, which Liquid prints already escaped.
      const shop = PS.or(s.us_label, "") === "" && (PS.live(data)[0] ?? "");
      const us = shop === false ? s.us_label : shop;
      const usAttr = shop === false ? PS.esc(us) : shop;

      const mark = (kind, icon, word) =>
        `<span class="ps-compare__mark ps-compare__mark--${kind}">${icon}<span class="ps-visually-hidden">${word}</span></span>`;
      const partial = PS.or(s.partial_icon, "dash");
      const dash = '<svg class="ps-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
      const marks = {
        yes: mark("yes", PS.icon(PS.or(s.yes_icon, "check")), "Yes"),
        partial: mark("partial", partial === "dash" ? dash : PS.icon(partial), "Partly"),
        no: mark("no", PS.icon(PS.or(s.no_icon, "x")), "No"),
      };
      const cell = (side, label, value) =>
        `<span class="ps-compare__col ps-compare__col--${side}" role="cell" data-l="${label}">${marks[value] || marks.no}</span>`;

      // Merchants may type HTML in the texts: printed as it is.
      let rows = "";
      for (let i = 1; i <= 12; i++) {
        if (!PS.has(s[`feature_${i}`])) continue;
        rows += `<div class="ps-compare__row" role="row">
          <span class="ps-compare__feature" role="rowheader">${s[`feature_${i}`]}</span>
          ${cell("us", usAttr, s[`us_${i}`])}
          ${cell("them", PS.esc(s.them_label), s[`them_${i}`])}
        </div>`;
      }
      return `<div class="ps-compare__inner">
        <div class="ps-compare__head">${text("p", "ps-compare__eyebrow", s.eyebrow)}${text("h2", "ps-compare__heading ps-heading", s.heading)}${text("p", "ps-compare__sub ps-muted", s.subheading)}</div>
        <div class="ps-compare__table ps-surface${s.show_border ? " ps-surface--bordered" : ""}" role="table" aria-label="${PS.esc(s.heading)}">
          <div class="ps-compare__row ps-compare__row--head" role="row">
            <span class="ps-compare__feature" role="columnheader"${PS.has(s.vs_label) ? ` data-vs="${PS.esc(s.vs_label)}"` : ""}><span class="ps-visually-hidden">Feature</span></span>
            <span class="ps-compare__col ps-compare__col--us" role="columnheader">${text("span", "ps-compare__badge", s.badge)}<strong>${us}</strong></span>
            <span class="ps-compare__col ps-compare__col--them" role="columnheader">${s.them_label}</span>
          </div>
          ${rows}
        </div>
      </div>`;
    },
  },
]);
