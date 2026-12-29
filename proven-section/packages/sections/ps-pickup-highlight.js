/* Pick-up in store: "Free pick-up at City Centre · Usually ready in 2 hours"
   for the selected variant, from Shopify local pick-up (store
   availabilities), with a list of other stores. Hides when no store offers
   pick-up. Other variants: re-read through the Section Rendering API. */
(() => {
  const text = (value) => String(value ?? "").trim();
  const SAMPLE = [
    { location: "City Centre store", available: true, pick_up_enabled: true, pick_up_time: "Usually ready in 2 hours" },
    { location: "Riverside store", available: true, pick_up_enabled: true, pick_up_time: "Usually ready in 24 hours" },
    { location: "Northgate mall", available: false, pick_up_enabled: true, pick_up_time: "" },
  ];
  // The app knows no product yet: it prints this, invisible, so the text under it doesn't jump later.
  const GAP = `–${"\u00a0".repeat(18)}–`;
  const FRAME = [{ location: GAP, available: true, pick_up_time: GAP }, { location: GAP }];

  /** The section for these stores, or "" when none offers pick-up (or on a page without a product: the cart note). */
  function view({ s, ctx, id }, stores, open, PS) {
    const esc = PS.esc;
    const icon = (name, fallback) =>
      (name || fallback) === "store"
        ? '<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5c0 1.4 1.1 2.5 2.7 2.5s2.6-1.1 2.6-2.5c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1 2.5 2.6 2.5S20 10.9 20 9.5M5.5 12v8h13v-8M10 20v-4.5h4V20"/></svg>'
        : PS.icon(name || fallback);
    const surface = `ps-pik__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}`;
    const link = text(s.link_label) && text(s.link_url) ? `<a class="ps-pik__link" href="${esc(s.link_url)}">${esc(s.link_label)}</a>` : "";
    if (!stores) {
      return ctx.page === "cart" && text(s.cart_note)
        ? `<div class="${surface}"><span class="ps-icon-badge">${icon(s.off_icon, "store")}</span><p class="ps-pik__main">${esc(s.cart_note)}${link && ` ${link}`}</p></div>`
        : "";
    }
    const enabled = stores.filter((store) => store.pick_up_enabled !== false);
    const first = enabled.find((store) => store.available);
    if (!enabled.length || (!first && !text(s.unavailable))) return "";
    const when = (time) => PS.fill(text(s.time_text) || "{time}", { time });
    const sep = text(s.separator ?? "·");
    const main = first
      ? PS.fill(text(s.headline) || "{store}", { store: "\u0001" }).replace("\u0001", () => `<strong>${esc(first.location)}</strong>`)
      : esc(s.unavailable);
    const time = first && s.show_time !== false && text(first.pick_up_time);
    const row = (store) => `<li class="${store.available ? "is-in" : "is-out"}"><span class="ps-pik__dot" aria-hidden="true"></span><span class="ps-pik__name">${esc(store.location)}</span><span class="ps-pik__status">${esc(
      store.available ? text(s.in_stock) || "In stock" : text(s.out_stock) || "Out of stock",
    )}${store.available && store.pick_up_time ? ` ${sep ? `${esc(sep)} ` : ""}${when(store.pick_up_time)}` : ""}</span></li>`;
    return `<div class="${surface}${first ? "" : " is-off"}">
        <span class="ps-icon-badge">${first ? icon(s.icon, "check") : icon(s.off_icon, "store")}</span>
        <div class="ps-pik__copy">
          <p class="ps-pik__main">${main}</p>
          ${time ? `<p class="ps-pik__time">${s.time_icon === false ? "" : PS.icon("clock")}${when(time)}</p>` : ""}${link}
          ${
            s.show_list !== false && enabled.length > 1
              ? `<button type="button" class="ps-pik__toggle" aria-expanded="${open}" aria-controls="${id}-stores">${esc(text(s.list_label) || "Check other stores")}<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4"/></svg></button>
            <ul class="ps-pik__stores" id="${id}-stores"${open ? "" : " hidden"}>${enabled.map(row).join("")}</ul>`
              : ""
          }
        </div>
      </div>`;
  }
  /** The stores of the variant the page was made for; null = no product here. */
  function storesOf({ ctx }, PS) {
    if (!ctx.page) return FRAME;
    if (!ctx.product) return null;
    return ctx.product.pickup?.length || !PS.preview ? ctx.product.pickup || [] : SAMPLE;
  }
  const html = (data, PS) => view(data, storesOf(data, PS), false, PS);

  (window.PSQ = window.PSQ || []).push([
    "pickup-highlight",
    {
      cls: () => "ps-pik",
      style: (data, PS) => PS.style(data.s) + (!data.ctx.page ? "visibility: hidden" : html(data, PS) ? "" : "display: none"),
      html,
      mount(el, data, PS) {
        const { ctx } = data;
        const { product } = ctx;
        if (!product) return;
        const cache = { [product.variant]: storesOf(data, PS) };
        let open = false;
        el.addEventListener("click", (event) => {
          const toggle = event.target.closest(".ps-pik__toggle");
          if (!toggle) return;
          open = !open;
          toggle.setAttribute("aria-expanded", String(open));
          el.querySelector(".ps-pik__stores").hidden = !open;
        });
        const draw = (stores) => {
          const next = view(data, stores, open, PS);
          el.style.display = next ? "" : "none";
          if (next) el.innerHTML = next;
        };

        // Another variant: its store availability comes from the product's own
        // section, re-rendered for that variant (this block's JSON inside it).
        const section = el.closest('[id^="shopify-section-"]');
        const show = (id) => {
          if (!el.isConnected) return;
          const variant = PS.variant(ctx, id);
          if (variant && !variant.available) return draw([]);
          if (cache[id]) return draw(cache[id]);
          if (PS.preview || !section || !product.url) return draw(cache[product.variant]);
          const url = `${product.url}${product.url.includes("?") ? "&" : "?"}variant=${id}&section_id=${encodeURIComponent(section.id.slice(16))}`;
          fetch(url)
            .then((response) => (response.ok ? response.text() : ""))
            .then((page) => {
              const doc = new DOMParser().parseFromString(page, "text/html");
              const json = doc.querySelector(`#${CSS.escape(el.id)} script[data-ps-data]`)?.textContent;
              const stores = json ? JSON.parse(json).ctx?.product?.pickup : null;
              if (!stores) throw new Error("no pickup data");
              cache[id] = stores;
              if (PS.variantId() === id) draw(stores);
            })
            .catch(() => PS.variantId() === id && draw([]));
        };
        PS.onVariantChange(show);
        // The shopper picked another variant before this was mounted.
        const now = PS.variantId();
        if (now !== product.variant && !PS.preview && product.variants.some((variant) => variant.id === now)) show(now);
      },
    },
  ]);
})();
