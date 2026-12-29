/* Complete the look: products to wear with this one, with quick add. The cards of picked
   products come from snippets/ps-live.liquid; without picks it gives one empty card, which mount()
   fills with Shopify's recommendations. */
(() => {
  const picked = (s) => (Array.isArray(s.products) && s.products.length ? s.products : null);
  /** Placeholder text as wide as an average product name: it wraps where a name would. */
  const NAME = ("\u00a0".repeat(11) + " ").repeat(3);
  /** Placeholder with the size of a card. */
  const skeleton = (s, PS) => `<li class="ps-ctl__item ps-ctl__item--skeleton" aria-hidden="true"><span class="ps-ctl__media"></span>
      <span class="ps-ctl__info"><span class="ps-ctl__title"><span class="ps-ctl__bone" style="width:auto;height:auto">${NAME}</span></span>${s.show_price === false ? "" : '<span class="ps-ctl__price"><strong class="ps-ctl__bone" style="width:4em;height:auto">&nbsp;</strong></span>'}</span>
      ${s.show_add ? `<span class="ps-ctl__add" style="visibility:hidden"><span class="ps-ctl__plus">+</span><span class="ps-ctl__add-text">${PS.esc(s.add_label || "Add")}</span></span>` : ""}</li>`;

  /** The store's card (template) for one recommendation; parts it has no value for go. */
  function card(template, { url, title, image, price, compare_at_price, variant }, ctx, PS) {
    const values = { url, title, image, id: variant, price: PS.money(price, ctx), was: compare_at_price > price ? PS.money(compare_at_price, ctx) : "" };
    const box = document.createElement("template");
    box.innerHTML = template.replace(/\{(url|title|image|id|price|was)\}/g, (_, name) => PS.esc(values[name]));
    box.content.querySelectorAll('img[src=""], s:empty, [data-variant-id=""]').forEach((part) => part.remove());
    return box.content;
  }

  /** Recommendations: sample data in previews, else the store's endpoint (prices in cents). */
  async function load({ s, ctx }) {
    const samples = window.PS_PREVIEW_DATA?.recommendations;
    if (samples) return samples.map((item) => ({ ...item, variant: item.variant_id }));
    if (!ctx.product) return [];
    const response = await fetch(`${ctx.routes.recommendations}.json?product_id=${ctx.product.id}&limit=${s.limit || 3}&intent=${s.intent || "related"}`, { headers: { Accept: "application/json" } });
    if (!response.ok) return [];
    return ((await response.json()).products || []).map((product) => ({
      ...product,
      image: product.featured_image && `${product.featured_image}${product.featured_image.includes("?") ? "&" : "?"}width=320`,
      variant: (product.variants || []).find((variant) => variant.available)?.id,
    }));
  }

  (window.PSQ = window.PSQ || []).push([
    "complete-the-look",
    {
      cls: ({ s }) => `ps-ctl ps-ctl--${s.layout} ps-ctl--${s.look || "classic"}`,
      style: ({ s }, PS) =>
        PS.style(s) + (PS.has(s.added_symbol) ? `--ps-ok: ${JSON.stringify(s.added_symbol)}; ` : "") + (PS.has(s.join_symbol) ? `--ps-j: ${JSON.stringify(s.join_symbol)}; ` : ""),
      attrs: ({ s }, PS) => ({
        "data-limit": s.limit,
        "data-intent": s.intent,
        "data-add": s.add_label ?? "",
        "data-added": s.added_label ?? "",
        "data-sym": PS.or(s.add_symbol, "+"),
        "data-show-add": String(s.show_add),
        "data-fetch": !picked(s),
      }),
      html(data, PS) {
        const { s } = data;
        const cards = picked(s) ? (PS.live(data)[0] ?? "") : skeleton(s, PS).repeat(Number(s.limit) || 0);
        return `<div class="ps-ctl__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
          ${PS.has(s.heading) ? `<p class="ps-ctl__heading ps-heading">${s.heading}</p>` : ""}
          <ul class="ps-ctl__list" data-ps-ctl-list>${cards}</ul>${s.more_label && s.more_link ? `<a class="ps-ctl__more" href="${PS.esc(s.more_link)}">${PS.esc(s.more_label)}</a>` : ""}
          <p class="ps-ctl__status ps-visually-hidden" role="status" aria-live="polite"></p>
        </div>`;
      },
      mount(el, data, PS) {
        const { s, ctx } = data;
        el.dataset.productId = ctx.product?.id ?? "";
        el.dataset.currency = ctx.currency;
        const list = el.querySelector(".ps-ctl__list");
        el.addEventListener("click", async (event) => {
          const button = event.target.closest(".ps-ctl__add");
          if (!button || button.disabled || button.classList.contains("is-added")) return;
          button.disabled = true;
          try {
            await PS.addToCart({ id: Number(button.dataset.variantId), quantity: 1 });
            PS.track(data, "add_to_cart");
            button.classList.add("is-added");
            const added = s.added_label || "Added";
            button.querySelector(".ps-ctl__add-text").textContent = added;
            el.querySelector(".ps-ctl__status").textContent = added;
          } catch {
            button.disabled = false;
          }
        });
        if (picked(s)) return void (el.hidden = !list.children.length);
        load(data)
          .catch(() => [])
          .then((found) => {
            const items = found.filter((item) => Number(item.id) !== ctx.product?.id).slice(0, Number(s.limit) || 3);
            list.replaceChildren(...items.map((item) => card(PS.live(data)[0], item, ctx, PS)));
            el.hidden = !items.length;
          });
      },
    },
  ]);
})();
