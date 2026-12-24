/* Stock urgency: "Only 3 left" from the real stock of the selected variant, else a general line or nothing. */
(() => {
  const icon = (name, fallback, PS) => (PS.or(name, fallback) === "none" ? "" : PS.icon(PS.or(name, fallback)));
  const message = (text, count, PS) => PS.esc(text).split("{count}").join(`<strong data-ps-stock-count>${count}</strong>`);
  const calm = (s) => (s.fallback === "generic" ? "generic" : "hidden");

  (window.PSQ = window.PSQ || []).push([
    "stock-urgency",
    {
      cls: ({ s }, PS) => `ps-stock ps-stock--${s.layout} ps-stock--${PS.or(s.look, "classic")}`,
      attrs: (data, PS) => ({ "data-threshold": data.s.threshold, "data-fallback": data.s.fallback, "data-state": PS.live(data)[2] || calm(data.s) }),
      html(data, PS) {
        const { s } = data;
        const [count = 0, width = 8] = PS.live(data);
        return `<div class="ps-stock__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
          <p class="ps-stock__line" role="status">
            ${s.show_dot ? '<span class="ps-stock__dot" aria-hidden="true"></span>' : ""}
            <span class="ps-stock__low" data-template="${PS.esc(s.message)}">${message(s.message, count, PS)}</span>
            <span class="ps-stock__generic">${icon(s.generic_icon, "fire", PS)}<span>${s.generic_message ?? ""}</span></span>
          </p>
          ${s.show_bar ? `<div class="ps-stock__bar" aria-hidden="true"><span style="width: ${width}%"></span></div>` : ""}
          ${s.show_reserve_note && PS.has(s.reserve_note) ? `<p class="ps-stock__note ps-muted">${icon(s.note_icon, "clock", PS)}<span>${s.reserve_note}</span></p>` : ""}
        </div>`;
      },
      mount(el, { s, ctx }, PS) {
        const threshold = Number(s.threshold || 10);
        const show = ([count, tracked]) => {
          const low = tracked && count > 0 && count <= threshold;
          el.dataset.state = low ? "low" : calm(s);
          if (!low) return;
          el.querySelector(".ps-stock__low").innerHTML = message(s.message, count, PS);
          const bar = el.querySelector(".ps-stock__bar span");
          if (bar) bar.style.width = `${Math.min(100, Math.max(8, Math.round((count / threshold) * 100)))}%`;
        };
        // Editor preview "Show:": low stock, or plenty in stock (the general line, or nothing).
        if (PS.previewState === "low") return show([Math.max(1, Math.min(3, threshold)), true]);
        if (PS.previewState === "plenty") {
          show([threshold + 20, true]);
          if (el.dataset.state !== "hidden") return;
          // A note instead of a blank frame.
          el.dataset.state = "generic";
          el.querySelector(".ps-stock__generic span").textContent = "(Hidden while stock isn't low. Pick a general line under “When stock is higher” to show one.)";
          return;
        }
        const update = (id) => ctx.stock?.[id] && show(ctx.stock[id]);
        PS.onVariantChange(update);
        // The browser may have restored another choice than the one the page was printed with.
        if (PS.variantId() !== ctx.product?.variant) update(PS.variantId());
      },
    },
  ]);
})();
