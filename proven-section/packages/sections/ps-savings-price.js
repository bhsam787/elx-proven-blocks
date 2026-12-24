/* Savings price: "You save €20 (25%)" for the selected variant; hidden when it isn't reduced. */
(() => {
  const icon = (name, fallback, PS) => (PS.or(name, fallback) === "none" ? "" : PS.icon(PS.or(name, fallback)));
  /** amount is HTML-safe. */
  const message = (text, amount, percent, PS) =>
    PS.esc(text)
      .split("{amount}").join(`<strong data-ps-save-amount>${amount}</strong>`)
      .split("{percent}").join(`<strong data-ps-save-percent>${percent}%</strong>`);
  /** Like Liquid's money_without_trailing_zeros. */
  const short = (cents, ctx, PS) => {
    const text = PS.money(cents, ctx);
    return PS.esc(cents % 100 ? text : text.replace(/[.,]0{2}(?!\d)/, ""));
  };

  (window.PSQ = window.PSQ || []).push([
    "savings-price",
    {
      cls: ({ s }, PS) => `ps-save ps-save--${s.layout} ps-save--${PS.or(s.look, "classic")}`,
      attrs: (data, PS) => ({ hidden: !PS.live(data).length }),
      html(data, PS) {
        const { s, ctx } = data;
        const [amount = short(0, ctx, PS), percent = 0] = PS.live(data);
        return `<p class="ps-save__badge" data-template="${PS.esc(s.message)}">${icon(s.icon, "tag", PS)}<span class="ps-save__text">${message(s.message, amount, percent, PS)}</span></p>
          ${s.show_note && PS.has(s.note) ? `<p class="ps-save__note ps-muted">${icon(s.note_icon, "check-circle", PS)}<span>${s.note}</span></p>` : ""}`;
      },
      mount(el, { s, ctx }, PS) {
        const update = (id) => {
          const variant = ctx.product?.variants.find((item) => item.id === id);
          if (!variant) return;
          const saving = (variant.compare_at_price || 0) - variant.price;
          el.hidden = !(saving > 0);
          if (el.hidden) return;
          const percent = Math.round((saving * 100) / variant.compare_at_price);
          el.querySelector(".ps-save__text").innerHTML = message(s.message, short(saving, ctx, PS), percent, PS);
        };
        PS.onVariantChange(update);
        // The browser may have restored another choice than the one the page was printed with.
        if (PS.variantId() !== ctx.product?.variant) update(PS.variantId());
      },
    },
  ]);
})();
