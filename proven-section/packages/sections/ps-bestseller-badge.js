/* Bestseller badge: a small label with an icon and one line of text. */
(window.PSQ = window.PSQ || []).push([
  "bestseller-badge",
  {
    cls: ({ s }) => `ps-best ps-best--${s.layout} ps-best--${s.look || "classic"}`,
    // Merchants may type HTML in the label and the text: printed as it is.
    html: ({ s }, PS) => `<div class="ps-best__box">
        <span class="ps-best__badge">${PS.icon(s.icon)}<strong>${s.label}</strong></span>
        ${PS.has(s.text) ? `<span class="ps-best__text"${PS.has(s.separator) ? ` data-sep="${PS.esc(s.separator)}"` : ""}>${s.text}</span>` : ""}
      </div>`,
  },
]);
