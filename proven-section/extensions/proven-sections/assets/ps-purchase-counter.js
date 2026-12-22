/* Recent purchases counter: "1,000+ bought in the last 30 days".
   Honest by design: the number is the merchant's own (metafield proven.sold /
   proven.preorders, tag "sold:1200" / "preorders:250", or one fixed number),
   rounded DOWN to a threshold and hidden below the minimum. Never live or
   simulated (a ticking counter lost its test). */
(window.PSQ = window.PSQ || []).push([
  "purchase-counter",
  (el, data, PS) => {
    const { s, ctx } = data;
    const ICONS = {
      fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z"/>',
      users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.3" r="2.6"/><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2"/>',
      cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
      trend: '<path d="M3.5 16.5 9 11l3.5 3.5L20 7"/><path d="M14.5 7H20v5.5"/>',
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    };
    const product = ctx.product;
    const pre = s.mode === "preorder";
    const toNumber = (value) => {
      const n = Number(String(value ?? "").replace(/[^\d.]/g, ""));
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    };
    const fromTag = (prefix) => {
      const tag = (product?.tags || []).find((t) => t.toLowerCase().startsWith(`${prefix}:`));
      return tag ? toNumber(tag.slice(prefix.length + 1)) : 0;
    };
    let count = 0;
    if (product) {
      count = pre
        ? toNumber(product.mf?.preorders) || fromTag("preorders") || toNumber(product.mf?.sold) || fromTag("sold")
        : toNumber(product.mf?.sold) || fromTag("sold");
    }
    count = count || toNumber(s.count);
    // Admin preview: a sample number so the design is visible.
    if (!count && PS.preview) count = 1284;
    if (!count && ctx.design) {
      el.innerHTML = '<p class="ps-sld__note">Recent purchases counter: this product has no number yet. Add the metafield proven.sold or a tag like "sold:1200".</p>';
      return;
    }
    const steps = String(s.thresholds || "")
      .split(/[,;\s]+/)
      .map(toNumber)
      .filter(Boolean)
      .sort((a, b) => a - b);
    const min = Math.max(toNumber(s.min_count), steps[0] || 1);
    const step = [...steps].reverse().find((t) => t <= count);
    if (!count || count < min || !step) {
      el.style.display = "none";
      return;
    }
    let shown;
    try {
      shown = new Intl.NumberFormat(ctx.locale || undefined).format(step);
    } catch {
      shown = String(step);
    }
    PS.tokens(el, s);
    el.classList.add("ps-sld", `ps-sld--${s.layout === "line" ? "line" : "pill"}`);
    const icon = PS.iconImg(s.icon) || `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[s.icon] || ICONS.fire}</svg>`;
    const template = String((pre ? s.preorder_message : s.message) || "{count}");
    const text = PS.fill(template, { count: "\u0001" }).replace("\u0001", `<strong>${PS.esc(shown + (s.count_suffix ?? "+"))}</strong>`);
    el.innerHTML = `<p class="ps-sld__box"><span class="ps-sld__icon">${icon}</span><span class="ps-sld__text">${text}</span></p>`;

    // Sold-out variants: hide (a big number next to "sold out" frustrates).
    if (s.hide_sold_out !== false && product && !pre) {
      const sync = (id) => {
        const variant = PS.variant(ctx, id);
        el.hidden = !!variant && variant.available === false;
      };
      sync();
      PS.onVariant(sync);
    }
  },
]);
