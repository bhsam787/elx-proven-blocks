/* Popularity badge: one bold, static claim ("Loved by 10,000+ customers").
   A product's own claim wins: a tag "popularity:Top pick in Shoes".
   Static by design: no live counters. */
(() => {
  // Not in ps-core.js, or drawn differently there.
  const ICONS = {
    trophy: '<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6h-3a3 3 0 0 0 3.2 4.2M16.5 6h3a3 3 0 0 1-3.2 4.2M12 14v3.5M8.5 20.5h7M9.5 17.5h5"/>',
    fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z"/>',
  };
  const layoutOf = (s) => (["pill", "line", "card"].includes(s.layout) ? s.layout : "pill");

  /** The claim for this product; "" = nothing to show. */
  function claimOf({ s, ctx }, PS) {
    const tag = ctx.product?.tags?.find((t) => /^popularity:/i.test(t));
    const own = tag ? tag.slice(11).trim() : "";
    // "Only on products with their own claim": still visible in previews. The app (no page yet) prints it hidden.
    if (!own && s.only_own && (ctx.product || !ctx.page) && !PS.preview && !ctx.design) return "";
    return own || String(s.claim ?? "").trim();
  }

  (window.PSQ = window.PSQ || []).push([
    "popularity-badge",
    {
      cls: (data, PS) => (claimOf(data, PS) ? `ps-pop ps-pop--${layoutOf(data.s)}` : ""),
      style(data, PS) {
        const { s } = data;
        if (!claimOf(data, PS)) return "display: none";
        return PS.style(s) + (s.separator != null && s.separator !== "·" ? `--ps-pop-sep: ${JSON.stringify(String(s.separator))}; ` : "");
      },
      html(data, PS) {
        const { s } = data;
        const claim = claimOf(data, PS);
        if (!claim) return "";
        const icon = s.icon === "none" ? "" : ICONS[s.icon]
          ? `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[s.icon]}</svg>`
          : PS.icon(s.icon || "heart");
        const sub = String(s.sub_line || "").trim();
        const tag = PS.has(s.link) ? "a" : "div";
        return `<${tag} class="ps-pop__box${layoutOf(s) === "card" ? " ps-surface ps-surface--bordered" : ""}"${tag === "a" ? ` href="${PS.esc(s.link)}"` : ""}>
      ${icon ? `<span class="ps-pop__icon">${icon}</span>` : ""}
      <span class="ps-pop__copy"><strong class="ps-pop__claim">${PS.esc(claim)}</strong>${sub ? `<span class="ps-pop__sub">${PS.esc(sub)}</span>` : ""}</span>
    </${tag}>`;
      },
    },
  ]);
})();
