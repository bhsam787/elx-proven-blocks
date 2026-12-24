/* Cart savings summary: "You're saving €23.50 on this order", worked out live
   from /cart.js (discounts and codes) and each line's compare-at price
   (/products/<handle>.js). Hidden when the saving is below the minimum. */
(window.PSQ = window.PSQ || []).push([
  "cart-savings",
  {
    cls: () => "ps-csv",
    // Hidden until the saving is known.
    style: ({ s }, PS) => `${PS.style(s)}display: none; `,
    html: () => "",
    mount(el, data, PS) {
      const { s, ctx } = data;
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
        // Core's sparkle without the small second star.
        const icon = s.icon && s.icon !== "none" ? `<span class="ps-icon-badge ps-csv__badge">${PS.icon(s.icon).replace(/(<path[^>]*>)<path[^>]*>/, "$1")}</span>` : "";
        const msg = PS.esc(s.message || "{amount}").replace("{amount}", () => `<strong class="ps-csv__amount">${PS.esc(PS.money(total, ctx))}</strong>`);
        const list =
          s.show_breakdown && rows.length > 1
            ? `<ul class="ps-csv__rows">${rows.map(([label, cents]) => `<li class="ps-csv__row"><span class="ps-csv__label">${PS.esc(label)}</span><span class="ps-csv__value">${PS.fill(s.row_format || "−{amount}", { amount: PS.money(cents, ctx) })}</span></li>`).join("")}</ul>`
            : "";
        el.innerHTML = `<div class="ps-csv__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${icon}<div class="ps-csv__copy"><p class="ps-csv__msg" aria-live="polite">${msg}</p>${s.subtext ? `<p class="ps-csv__sub">${PS.esc(s.subtext)}</p>` : ""}${list}</div></div>`;
      };

      let run = 0;
      const update = async (c) => {
        const mine = ++run;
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
        // Prices may arrive late: only the newest cart is drawn.
        if (el.isConnected && mine === run) draw(rows);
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
      // Empty cart at load: wait for a cart change instead of fetching.
      PS.liveCart.on((c) => update(c).catch(() => {}), Number(ctx.cart?.item_count) > 0 || ctx.design);
    },
  },
]);
