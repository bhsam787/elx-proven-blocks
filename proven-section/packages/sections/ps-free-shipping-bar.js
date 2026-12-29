/* Free-shipping bar: how much is left until free shipping, from the live cart. */
(() => {
  const amount = (text, money, PS) => PS.esc(text).split("{amount}").join(`<strong data-ps-ship-amount>${money}</strong>`);
  const goalText = (text, money, PS) => PS.esc(text).split("{threshold}").join(`<strong>${money}</strong>`);

  (window.PSQ = window.PSQ || []).push([
    "free-shipping-bar",
    {
      cls: (data, PS) => `ps-ship ps-ship--${PS.or(data.s.look, "classic")} ${PS.live(data)[3] ?? ""}`,
      style: (data, PS) => `${PS.style(data.s)}--ps-p: ${PS.live(data)[2]};`,
      attrs: ({ s }) => ({ "data-threshold": Math.round(s.threshold * 100) }),
      html(data, PS) {
        const { s, ctx } = data;
        const [left, percent, rounded] = PS.live(data);
        return `<div class="ps-ship__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
          <div class="ps-ship__top">
            ${s.show_icon ? `<span class="ps-icon-badge ps-ship__badge">${PS.icon(PS.or(s.icon, "truck"))}</span>` : ""}
            <div class="ps-ship__copy" aria-live="polite">
              <p class="ps-ship__msg ps-ship__msg--progress" data-template="${PS.esc(s.progress_message)}">${amount(s.progress_message, left, PS)}</p>
              <p class="ps-ship__msg ps-ship__msg--empty">${goalText(s.empty_message, PS.esc(PS.money(s.threshold * 100, ctx)), PS)}</p>
              <p class="ps-ship__msg ps-ship__msg--success"><strong>${s.success_message ?? ""}</strong></p>
              ${PS.has(s.cheer_message) ? `<p class="ps-ship__cheer ps-muted">${s.cheer_message}</p>` : ""}${PS.has(s.link_label) && PS.has(s.link_url) ? `<a class="ps-ship__link" href="${PS.esc(s.link_url)}">${PS.esc(s.link_label)}</a>` : ""}
            </div>
          </div>
          <div class="ps-ship__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rounded}" aria-label="Progress to free shipping">
            <span class="ps-ship__fill" data-ps-ship-fill style="width: ${percent}%;"></span>
          </div>
        </div>`;
      },
      mount(el, { s, ctx }, PS) {
        // The goal is set in the store's currency; other markets convert it.
        const rate = Number(window.Shopify?.currency?.rate || 1);
        const goal = Math.round(s.threshold * 100 * rate);
        const update = (total) => {
          const left = Math.max(0, goal - total);
          const percent = goal > 0 ? Math.min(100, (total / goal) * 100) : 100;
          el.classList.toggle("is-unlocked", !left);
          el.classList.toggle("is-empty", !total);
          el.style.setProperty("--ps-p", Math.round(percent));
          el.querySelector("[data-ps-ship-fill]").style.width = `${percent}%`;
          el.querySelector('[role="progressbar"]').setAttribute("aria-valuenow", Math.round(percent));
          el.querySelector(".ps-ship__msg--progress").innerHTML = amount(s.progress_message, PS.esc(PS.money(left, ctx)), PS);
        };
        if (PS.previewState === "reached") return update(goal);
        if (PS.previewState === "empty") return update(0);
        if (rate !== 1) {
          el.querySelector(".ps-ship__msg--empty").innerHTML = goalText(s.empty_message, PS.esc(PS.money(goal, ctx)), PS);
          update(ctx.cart?.total_price || 0);
        }
        // Did the cart change before this ran? Then the printed total is old.
        const changed = performance.getEntriesByType("resource").some((entry) => /\/cart\/(add|change|update|clear)/.test(entry.name));
        const stop = PS.liveCart.on((cart) => (el.isConnected ? update(cart.total_price) : stop?.()), changed);
      },
    },
  ]);
})();
