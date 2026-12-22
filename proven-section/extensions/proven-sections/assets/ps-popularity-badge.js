/* Popularity badge: one bold, static claim ("Loved by 10,000+ customers").
   A product's own claim wins: metafield proven.popularity or a tag
   "popularity:Top pick in Shoes". Static by design: no live counters. */
(window.PSQ = window.PSQ || []).push([
  "popularity-badge",
  (el, data, PS) => {
    const { s, ctx } = data;
    const ICONS = {
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.3" r="2.6"/><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2"/>',
      trophy: '<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6h-3a3 3 0 0 0 3.2 4.2M16.5 6h3a3 3 0 0 1-3.2 4.2M12 14v3.5M8.5 20.5h7M9.5 17.5h5"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
      fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z"/>',
    };
    const product = ctx.product;
    const tag = (product?.tags || []).find((t) => /^popularity:/i.test(t));
    const own = String(product?.mf?.popularity || (tag ? tag.slice(11) : "")).trim();
    // "Only on products with their own claim": still visible in previews.
    const claim = own || (s.only_own && product && !PS.preview && !ctx.design ? "" : s.claim);
    if (!String(claim || "").trim()) {
      el.style.display = "none";
      return;
    }
    PS.tokens(el, s);
    const layout = ["pill", "line", "card"].includes(s.layout) ? s.layout : "pill";
    el.classList.add("ps-pop", `ps-pop--${layout}`);
    const icon = PS.iconImg(s.icon) || `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[s.icon] || ICONS.heart}</svg>`;
    const sub = String(s.sub_line || "").trim();
    if (s.separator != null && s.separator !== "·") el.style.setProperty("--ps-pop-sep", JSON.stringify(String(s.separator)));
    el.innerHTML = `<div class="ps-pop__box${layout === "card" ? " ps-surface ps-surface--bordered" : ""}">
      <span class="ps-pop__icon">${icon}</span>
      <span class="ps-pop__copy"><strong class="ps-pop__claim">${PS.esc(claim)}</strong>${sub ? `<span class="ps-pop__sub">${PS.esc(sub)}</span>` : ""}</span>
    </div>`;
  },
]);
