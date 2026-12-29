/* Recent purchases counter: "1,000+ bought in the last 30 days".
   Honest by design: the number is the merchant's own (a product tag
   "sold:1200" / "preorders:250", or one fixed number),
   rounded DOWN to a threshold and hidden below the minimum. Never live or
   simulated (a ticking counter lost its test). */
(() => {
  const toNumber = (value) => {
    // "1.200" and "1,200" both mean 1200.
    const n = Number(String(value ?? "").replace(/\.(?=\d{3}(?!\d))/g, "").replace(/[^\d.]/g, ""));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  /** The number to show (the first paint has it from snippets/ps-live.liquid), "" when it is too low, null when this product has none. */
  const numberOf = ({ s, ctx }, PS) => {
    const fromTag = (prefix) => {
      const tag = (ctx.product?.tags || []).find((t) => t.toLowerCase().startsWith(`${prefix}:`));
      return tag ? toNumber(tag.slice(prefix.length + 1)) : 0;
    };
    let count = (s.mode === "preorder" && fromTag("preorders")) || fromTag("sold") || toNumber(s.count);
    // Admin preview: a sample number so the design is visible.
    if (!count && PS.preview) count = 1284;
    if (!count) return null;
    const steps = String(s.thresholds || "")
      .split(/[,;\s]+/)
      .map(toNumber)
      .filter(Boolean)
      .sort((a, b) => a - b);
    const step = steps.filter((t) => t <= count).pop();
    if (!step || count < Math.max(toNumber(s.min_count), steps[0])) return "";
    try {
      return new Intl.NumberFormat(ctx.locale || undefined).format(step);
    } catch {
      return String(step);
    }
  };

  /** What the first paint knows, or what the browser counted itself: previews and products without a number. */
  const shown = (data, PS) => {
    const live = PS.live(data);
    return live.length ? live[0] : numberOf(data, PS);
  };

  (window.PSQ = window.PSQ || []).push([
    "purchase-counter",
    {
      cls: (data, PS) => (shown(data, PS) === "" ? "" : `ps-sld ps-sld--${data.s.layout === "line" ? "line" : "pill"}`),
      style(data, PS) {
        const number = shown(data, PS);
        return number ? PS.style(data.s) + (PS.live(data)[1] ?? "") : number === null && data.ctx.design ? "" : "display: none;";
      },
      html(data, PS) {
        const { s, ctx } = data;
        const number = shown(data, PS);
        if (number === null && ctx.design)
          return '<p class="ps-sld__note">Recent purchases counter: this product has no number yet. Add a product tag like "sold:1200" or a fixed number.</p>';
        if (!number) return "";
        const icon =
          s.icon === "none" ? "" : s.icon === "trend"
            ? '<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 16.5 9 11l3.5 3.5L20 7"/><path d="M14.5 7H20v5.5"/></svg>'
            : PS.icon(s.icon || "fire").replace(/(<path[^>]*>)<path[^>]*>/, "$1"); // core's fire without the small inner flame
        const template = String((s.mode === "preorder" ? s.preorder_message : s.message) || "{count}");
        const text = PS.fill(template, { count: "\u0001" }).replace("\u0001", () => `<strong>${PS.esc(number + (s.count_suffix ?? "+"))}</strong>`);
        return `<p class="ps-sld__box">${icon ? `<span class="ps-sld__icon">${icon}</span>` : ""}<span class="ps-sld__text">${text}</span></p>`;
      },
      // Sold-out variants: hide (a big number next to "sold out" frustrates).
      mount(el, data, PS) {
        const { s, ctx } = data;
        // Written the shopper's way ("1,000", "1.000", "1 000").
        const strong = el.querySelector("strong"), exact = strong && numberOf(data, PS);
        if (exact && strong.textContent !== exact + (s.count_suffix ?? "+")) strong.textContent = exact + (s.count_suffix ?? "+");
        if (s.hide_sold_out === false || !ctx.product || s.mode === "preorder" || !el.querySelector(".ps-sld__box")) return;
        const sync = (id) => {
          el.hidden = PS.variant(ctx, id)?.available === false;
          el.style.removeProperty("display");
        };
        sync();
        PS.onVariantChange(sync);
      },
    },
  ]);
})();
