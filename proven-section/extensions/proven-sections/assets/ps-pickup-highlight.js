/* Pick-up in store: "Free pick-up at City Centre · Usually ready in 2 hours"
   for the selected variant, from Shopify local pick-up (store
   availabilities), with a list of other stores. Hides when no store offers
   pick-up. Other variants: re-read through the Section Rendering API. */
(window.PSQ = window.PSQ || []).push([
  "pickup-highlight",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const text = (value) => String(value ?? "").trim();
    const product = ctx.product;
    const svg = (d) => `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
    const P = {
      store: '<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5c0 1.4 1.1 2.5 2.7 2.5s2.6-1.1 2.6-2.5c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1 2.5 2.6 2.5S20 10.9 20 9.5M5.5 12v8h13v-8M10 20v-4.5h4V20"/>',
      check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      box: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
    };
    const ico = (name, alt) => PS.iconImg(name) || svg(P[name] || P[alt]);
    const STORE = ico(s.off_icon, "store");
    const sep = text(s.separator ?? "·");
    const when = (t) => PS.fill(text(s.time_text) || "{time}", { time: t });
    PS.tokens(el, s);
    el.classList.add("ps-pik");
    const surface = `ps-pik__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}`;

    // Cart page (no product): an optional note about pick-up at checkout.
    if (!product) {
      if (ctx.page === "cart" && text(s.cart_note)) el.innerHTML = `<div class="${surface}"><span class="ps-icon-badge">${STORE}</span><p class="ps-pik__main">${esc(s.cart_note)}</p></div>`;
      else el.style.display = "none";
      return;
    }

    const SAMPLE = [
      { location: "City Centre store", available: true, pick_up_enabled: true, pick_up_time: "Usually ready in 2 hours" },
      { location: "Riverside store", available: true, pick_up_enabled: true, pick_up_time: "Usually ready in 24 hours" },
      { location: "Northgate mall", available: false, pick_up_enabled: true, pick_up_time: "" },
    ];
    const cache = { [product.variant]: product.pickup?.length || !PS.preview ? product.pickup || [] : SAMPLE };
    const listId = `${el.id || "ps-pik"}-stores`;
    let open = false;

    const draw = (stores) => {
      const enabled = (stores || []).filter((store) => store.pick_up_enabled !== false);
      const ready = enabled.filter((store) => store.available);
      if (!enabled.length || (!ready.length && !text(s.unavailable))) {
        el.style.display = "none";
        return;
      }
      el.style.display = "";
      const first = ready[0];
      const main = first
        ? PS.fill(text(s.headline) || "{store}", { store: "\u0001" }).replace("\u0001", `<strong>${esc(first.location)}</strong>`)
        : esc(s.unavailable);
      const time = first && s.show_time !== false && text(first.pick_up_time);
      const others = s.show_list !== false && enabled.length > 1;
      el.innerHTML = `<div class="${surface}${first ? "" : " is-off"}">
        <span class="ps-icon-badge">${first ? ico(s.icon, "check") : STORE}</span>
        <div class="ps-pik__copy">
          <p class="ps-pik__main">${main}</p>
          ${time ? `<p class="ps-pik__time">${s.time_icon === false ? "" : svg(P.clock)}${when(time)}</p>` : ""}
          ${
            others
              ? `<button type="button" class="ps-pik__toggle" aria-expanded="${open}" aria-controls="${listId}">${esc(text(s.list_label) || "Check other stores")}<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4"/></svg></button>
            <ul class="ps-pik__stores" id="${listId}"${open ? "" : " hidden"}>${enabled
              .map(
                (store) => `<li class="${store.available ? "is-in" : "is-out"}"><span class="ps-pik__dot" aria-hidden="true"></span><span class="ps-pik__name">${esc(store.location)}</span><span class="ps-pik__status">${esc(
                  store.available ? text(s.in_stock) || "In stock" : text(s.out_stock) || "Out of stock",
                )}${store.available && store.pick_up_time ? ` ${sep ? `${esc(sep)} ` : ""}${when(store.pick_up_time)}` : ""}</span></li>`,
              )
              .join("")}</ul>`
              : ""
          }
        </div>
      </div>`;
      const toggle = el.querySelector(".ps-pik__toggle");
      toggle?.addEventListener("click", () => {
        open = !open;
        toggle.setAttribute("aria-expanded", String(open));
        el.querySelector(".ps-pik__stores").hidden = !open;
        PS.track(data, "interact");
      });
    };
    draw(cache[product.variant]);

    // Another variant: its store availability comes from the product's own
    // section, re-rendered for that variant (this block's JSON inside it).
    const section = el.closest('[id^="shopify-section-"]');
    PS.onVariant((id) => {
      const variant = PS.variant(ctx, id);
      if (variant && !variant.available) return draw([]);
      if (cache[id]) return draw(cache[id]);
      if (PS.preview || !section || !product.url) return draw(cache[product.variant]);
      const url = `${product.url}${product.url.includes("?") ? "&" : "?"}variant=${id}&section_id=${encodeURIComponent(section.id.slice(16))}`;
      fetch(url)
        .then((response) => (response.ok ? response.text() : ""))
        .then((html) => {
          const doc = new DOMParser().parseFromString(html, "text/html");
          const json = doc.querySelector(`#${CSS.escape(el.id)} script[data-ps-data]`)?.textContent;
          const stores = json ? JSON.parse(json).ctx?.product?.pickup : null;
          if (!stores) throw new Error("no pickup data");
          cache[id] = stores;
          if (PS.variantId() === id) draw(stores);
        })
        .catch(() => draw([]));
    });
  },
]);
