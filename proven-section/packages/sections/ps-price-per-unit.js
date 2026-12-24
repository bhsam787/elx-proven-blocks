/* Price per portion: "Only €0.99 per day". The number of units is the number at the start of the
   variant's title (or the fixed count); hidden when there is only one. */
(() => {
  const line = (text, price) => text.split("{price}").join(`<strong data-ps-ppu-price>${price}</strong>`);
  /** The message with its unit, escaped, {price} still in it. */
  const template = (s, PS) => PS.esc(String(s.message ?? "").split("{unit}").join(s.unit ?? ""));
  /** Cents per unit; 0 when the variant has no count. Reads the count like snippets/ps-live.liquid. */
  const each = (variant, s) => {
    const title = String(variant.title ?? "").trim();
    let count = s.count_source === "fixed" ? 0 : (/^-?\d+\.\d+$/.test(title) ? parseFloat(title) : parseInt(title, 10)) || 0;
    if (count < 1) count = Number(s.default_count) || 0;
    return count > 1 ? Math.round(variant.price / count) : 0;
  };

  (window.PSQ = window.PSQ || []).push([
    "price-per-unit",
    {
      cls: ({ s }, PS) => `ps-ppu ps-ppu--${s.layout} ps-ppu--${PS.or(s.look, "classic")}`,
      style: ({ s }, PS) => PS.style(s) + (PS.has(s.background_color) ? "--ps-ppu-pad: 5px 12px;" : ""),
      attrs: (data, PS) => ({ hidden: !PS.live(data).length }),
      html(data, PS) {
        const { s, ctx } = data;
        const [price = PS.esc(PS.money(0, ctx)), same = "hidden", sizes = ""] = PS.live(data);
        const text = template(s, PS);
        return `<p class="ps-ppu__line" data-template="${text}" aria-live="polite">
            ${PS.or(s.icon, "tag") === "none" ? "" : PS.icon(PS.or(s.icon, "tag"))}
            <span class="ps-ppu__text">${line(text, price)}</span>
          </p>
          ${PS.has(s.note) ? `<p class="ps-ppu__note ps-muted">${s.note}</p>` : ""}
          ${s.show_sizes ? `<ul class="ps-ppu__sizes" data-ps-ppu-sizes data-unit="${PS.esc(s.unit)}" data-best="${PS.esc(s.best_label)}" data-f="${PS.esc(s.size_format)}" ${same}>${sizes}</ul>` : ""}`;
      },
      mount(el, { s, ctx }, PS) {
        const variants = (ctx.product?.variants || []).map((variant) => ({ id: variant.id, title: variant.title, each: each(variant, s) }));
        if (!variants.length) return;

        // The list of sizes: only worth showing when they really differ in unit price.
        const list = el.querySelector("[data-ps-ppu-sizes]");
        const priced = variants.filter((variant) => variant.each > 0);
        const best = Math.min(...priced.map((variant) => variant.each));
        const differ = list && priced.some((variant) => variant.each !== best);
        const sizes = (id) => {
          const format = PS.esc(s.size_format || "{price} / {unit}");
          list.innerHTML = priced
            .map((variant) => `<li${variant.id === id ? ' class="is-current" aria-current="true"' : ""}><span>${PS.esc(variant.title)}</span>${variant.each === best && s.best_label ? `<span class="ps-ppu__best">${PS.esc(s.best_label)}</span>` : ""}<span class="ps-ppu__each">${format.replace("{price}", () => PS.esc(PS.money(variant.each, ctx))).replace("{unit}", () => PS.esc(s.unit))}</span></li>`)
            .join("");
          list.hidden = false;
        };
        const update = (id) => {
          if (differ) sizes(id);
          const variant = variants.find((item) => item.id === id);
          if (!variant) return;
          el.hidden = !variant.each;
          if (!el.hidden) el.querySelector(".ps-ppu__text").innerHTML = line(template(s, PS), PS.esc(PS.money(variant.each, ctx)));
        };

        // The product form of our own part of the page first: other products may have forms too.
        const own = el.closest("section, .shopify-section")?.querySelector('form[action*="/cart/add"] [name="id"]');
        const current = () => Number(own?.isConnected && own.value) || PS.variantId();
        PS.onVariantChange(() => update(current()));
        own?.form?.addEventListener("change", () => setTimeout(() => update(current()), 80));
        if (differ || current() !== ctx.product.variant) update(current());
      },
    },
  ]);
})();
