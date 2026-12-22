/* Cart savings summary: "You're saving €23.50 on this order", worked out live
   from /cart.js (discounts and codes) and each line's compare-at price
   (/products/<handle>.js). Hidden when the saving is below the minimum. */
(window.PSQ = window.PSQ || []).push([
  "cart-savings",
  (el, data, PS) => {
    const { s, ctx } = data;
    // Live cart: refreshed from /cart.js after any cart change (shared by the cart types).
    const cart =
      PS.liveCart ||
      (PS.liveCart = (() => {
        const fns = new Set();
        let wait;
        let last = null;
        const pull = (delay = 150) => {
          if (PS.preview) return;
          clearTimeout(wait);
          wait = setTimeout(
            () =>
              fetch(`${(PS.ctx?.routes?.root || "/").replace(/\/?$/, "/")}cart.js`, { headers: { Accept: "application/json" } })
                .then((r) => (r.ok ? r.json() : null))
                .then((c) => {
                  if (!c) return;
                  last = c;
                  fns.forEach((fn) => {
                    try {
                      fn(c);
                    } catch (error) {
                      console.error(error);
                    }
                  });
                })
                .catch(() => {}),
            delay,
          );
        };
        if (!PS.preview) {
          ["cart:updated", "cart:refresh", "cart:change", "cart:update", "cart-drawer:open"].forEach((name) => document.addEventListener(name, () => pull()));
          try {
            new PerformanceObserver((list) => list.getEntries().some((e) => /\/cart\/(add|change|update|clear)/.test(e.name)) && pull()).observe({ type: "resource" });
          } catch {}
        }
        return {
          on(fn, now) {
            fns.add(fn);
            if (last) fn(last);
            else if (now) pull(0);
            return () => fns.delete(fn);
          },
          pull,
        };
      })());
    const ICONS = {
      tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z"/><circle cx="8.2" cy="8.2" r="1.4"/>',
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
    };
    PS.tokens(el, s);
    el.classList.add("ps-csv");
    el.style.display = "none";
    const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const rate = Number(window.Shopify?.currency?.rate || 1);
    const min = Math.max(1, Math.round((Number(s.min_amount) || 0) * 100 * rate));
    // Compare-at prices per variant, fetched once per product handle.
    const compare = (PS.csvCompare = PS.csvCompare || {});
    const loadCompare = (handles) =>
      Promise.all(
        handles.map((handle) =>
          (compare[handle] =
            compare[handle] ||
            fetch(`${root}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
              .then((r) => (r.ok ? r.json() : null))
              .then((p) => Object.fromEntries((p?.variants || []).map((v) => [v.id, Number(v.compare_at_price) || 0])))
              .catch(() => ({})))),
      );

    const draw = (rows) => {
      const total = rows.reduce((sum, row) => sum + row[1], 0);
      if (total < min) {
        el.style.display = "none";
        return;
      }
      el.style.display = "";
      const img = PS.iconImg(s.icon);
      const icon = img || ICONS[s.icon]
        ? `<span class="ps-icon-badge ps-csv__badge">${img || `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[s.icon]}</svg>`}</span>`
        : "";
      const msg = PS.esc(s.message || "{amount}").replace("{amount}", `<strong class="ps-csv__amount">${PS.esc(PS.money(total, ctx))}</strong>`);
      const list =
        s.show_breakdown && rows.length > 1
          ? `<ul class="ps-csv__rows">${rows.map(([label, cents]) => `<li class="ps-csv__row"><span class="ps-csv__label">${PS.esc(label)}</span><span class="ps-csv__value">${PS.fill(s.row_format || "−{amount}", { amount: PS.money(cents, ctx) })}</span></li>`).join("")}</ul>`
          : "";
      el.innerHTML = `<div class="ps-csv__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${icon}<div class="ps-csv__copy"><p class="ps-csv__msg" aria-live="polite">${msg}</p>${s.subtext ? `<p class="ps-csv__sub">${PS.esc(s.subtext)}</p>` : ""}${list}</div></div>`;
    };

    const update = async (c) => {
      const items = c.items || [];
      const rows = [];
      if (s.include_sale !== false) {
        const handles = [...new Set(items.map((item) => item.handle).filter(Boolean))].slice(0, 15);
        const maps = await loadCompare(handles);
        const byHandle = Object.fromEntries(handles.map((h, i) => [h, maps[i]]));
        const sale = items.reduce((sum, item) => {
          const was = byHandle[item.handle]?.[item.variant_id] || 0;
          const price = Number(item.original_price) || 0;
          return sum + (was > price ? (was - price) * item.quantity : 0);
        }, 0);
        if (sale > 0) rows.push([s.sale_label || "Sale", sale]);
      }
      if (s.include_discounts !== false) {
        // Discounts by name: line discounts plus order discounts.
        const named = {};
        items.forEach((item) =>
          (item.line_level_discount_allocations || []).forEach((a) => {
            const title = a.discount_application?.title || "";
            named[title] = (named[title] || 0) + (Number(a.amount) || 0);
          }),
        );
        (c.cart_level_discount_applications || []).forEach((a) => {
          named[a.title || ""] = (named[a.title || ""] || 0) + (Number(a.total_allocated_amount) || 0);
        });
        const listed = Object.values(named).reduce((a, b) => a + b, 0);
        const all = Number(c.total_discount) || 0;
        if (listed && Math.abs(listed - all) <= 1) Object.entries(named).forEach(([title, cents]) => cents > 0 && rows.push([title || s.discount_label || "Discount", cents]));
        else if (all > 0) rows.push([s.discount_label || "Discount", all]);
      }
      if (el.isConnected) draw(rows);
    };

    if (PS.preview) {
      // Admin preview: the sample product's sale price plus a sample code.
      const p = ctx.product || {};
      const sale = Math.max(0, (Number(p.compare_at_price) || 0) - (Number(p.price) || 0)) || 1500;
      const cartTotal = Number(window.PS_PREVIEW_DATA?.cart?.total_price) || 8800;
      draw([
        ...(s.include_sale !== false ? [[s.sale_label || "Sale", sale]] : []),
        ...(s.include_discounts !== false ? [["WELCOME10", Math.round(cartTotal / 10)]] : []),
      ]);
      return;
    }
    if (!Number(ctx.cart?.item_count) && !ctx.design) {
      // Empty cart at load: wait for a cart change instead of fetching.
      cart.on((c) => update(c).catch(() => {}));
      return;
    }
    cart.on((c) => update(c).catch(() => {}), true);
  },
]);
