/* Add-on Extras: optional extras with their price, never pre-ticked (free ones may be).
   Added with the theme's Add to cart ("together") or by an own button. */
(() => {
/** Once per page, for all blocks: a plain submit of the theme's form takes the ticked extras along. */
function watchForm(PS) {
  if (PS.addons) return PS.addons;
  const page = (PS.addons = { blocks: [], at: 0, form: false });
  // AJAX themes: the add after a buy-form submit is the product.
  document.addEventListener("submit", (e) => e.target === PS.productForm() && (page.at = Date.now()), true);
  // Plain form posts (window hears submit last).
  window.addEventListener("submit", (e) => {
    const form = e.target;
    if (e.defaultPrevented || PS.preview || form !== PS.productForm()) return;
    const live = page.blocks.filter((b) => b.together && b.el.isConnected);
    const extras = live.flatMap((b) => b.picked());
    if (!extras.length) return;
    e.preventDefault();
    page.form = true;
    const cart = `${(window.Shopify?.routes?.root || PS.ctx.routes.root).replace(/\/?$/, "/")}cart`, url = `${cart}/add.js`;
    const done = () => (location.href = PS.ctx.routes.cart || cart);
    fetch(url, { method: "POST", body: new FormData(form, e.submitter) })
      .then((r) => {
        if (!r.ok) throw 0;
        live.forEach((b) => b.track());
        // keepalive: survives a theme's jump to the cart page.
        return fetch(url, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: extras }) }).then(done, done);
      })
      .catch(() => {
        page.form = false;
        form.submit();
      });
  });
  return page;
}

async function mount(el, data, PS) {
  const { s, ctx } = data;
  const page = watchForm(PS);
  const preview = PS.preview;
  const together = s.mode !== "button";
  const esc = PS.esc;
  const money = (c) => esc(PS.money(c, ctx));
  const sold = esc(s.sold_out_label || "Sold out");
  const q = (x) => el.querySelector(x);
  const tag = (t, c, x, more = "") => (x ? `<${t} class="ps-addon__${c}"${more}>${esc(x)}</${t}>` : "");
  const added = s.added_label || "Added";
  const failed = s.error_label || "Couldn't add that. Please try again.";

  const slots = Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => s[`product_${n}`]);
  let items = [];
  if (slots.length) {
    items = await Promise.all(
      slots.map((n) =>
        fetch(`${ctx.routes.products}/${encodeURIComponent(s[`product_${n}`])}.js`)
          .then((r) => (r.ok ? r.json() : null))
          .then((p) => p && { n, id: p.id, title: p.title, image: p.featured_image, variants: p.variants })
          .catch(() => null),
      ),
    );
    items = items.filter((p) => p && p.id !== ctx.product?.id && (s.include_sold_out || p.variants.some((v) => v.available)));
  }
  // Previews: samples, cheapest first.
  if (preview && !items.length)
    items = [...(window.PS_PREVIEW_DATA?.recommendations || [])]
      .sort((a, b) => a.price - b.price)
      .slice(0, 3)
      .map((r, i) => ({ ...r, n: i + 1, variants: [{ ...r, id: r.variant_id, title: "", available: true }] }));
  if (!items.length) {
    if (ctx.design) el.innerHTML = `<p class="ps-addon__empty ps-muted">Pick the add-ons in the ELX app.</p>`;
    return;
  }
  items.forEach((p) => {
    p.v = p.variants.find((v) => v.available) || p.variants[0];
    p.out = !p.variants.some((v) => v.available);
    // Never pre-tick a paid add-on.
    p.image = s[`image_${p.n}`] || p.image;
    p.on = !!s.preselect_free && !p.out && p.v.price === 0;
  });

  const use = () => PS.track(data, "interact");
  const self = {
    el,
    together,
    picked: () => items.filter((p) => p.on && p.v.available).map((p) => ({ id: p.v.id, quantity: 1 })),
    track: () => PS.track(data, "add_to_cart"),
  };
  page.blocks.push(self);

  const priceHtml = (v) =>
    `<b>${v.price === 0 ? esc(s.free_label || "Free") : money(v.price)}</b>${s.show_compare !== false && v.compare_at_price > v.price ? `<s class="ps-addon__was">${money(v.compare_at_price)}</s>` : ""}`;
  const row = (p, i) => {
    const id = `${el.id}-${i}`;
    const title = s[`title_${p.n}`] || p.title;
    const [text, badge, info, link] = ["text", "badge", "info", "link"].map((k) => s[`${k}_${p.n}`]);
    const select = p.variants.length > 1 && !p.out
      ? `<select class="ps-addon__variant" data-i="${i}" aria-label="${esc(title)}">${p.variants
          .map((x) => `<option value="${x.id}"${x.id === p.v.id ? " selected" : ""}${x.available ? "" : " disabled"}>${esc(x.title)}${x.available ? "" : ` (${sold})`}</option>`)
          .join("")}</select>`
      : "";
    const more = info ? `<button type="button" class="ps-addon__more" aria-expanded="false" aria-controls="${id}-info">${esc(s.details_label || "Details")}</button>` : "";
    const page = link ? `<a class="ps-addon__more" href="${esc(link)}">${esc(s.link_label || "View product")}</a>` : "";
    return `<li class="ps-addon__item${p.on ? " is-on" : ""}${p.out ? " is-out" : ""}"><input type="checkbox" class="ps-addon__check" id="${id}" data-i="${i}"${p.on ? " checked" : ""}${p.out ? " disabled" : ""}>
<label class="ps-addon__label" for="${id}"><span class="ps-addon__box" aria-hidden="true"></span>${
      s.show_image !== false && p.image ? `<img class="ps-addon__media" src="${esc(p.image + (/\?/.test(p.image) ? "&" : "?") + "width=160")}" alt="" width="64" height="64" loading="lazy">` : ""
    }<span class="ps-addon__body"><span class="ps-addon__title">${esc(title)} ${tag("em", "badge", badge)}</span>${tag("span", "text ps-muted", text)}</span><span class="ps-addon__price">${
      p.out ? `<span class="ps-muted">${sold}</span>` : priceHtml(p.v)
    }</span></label>${select || more || page ? `<span class="ps-addon__extra">${select}${more}${page}</span>` : ""}${tag("p", "info ps-muted", info, ` id="${id}-info" hidden`)}</li>`;
  };

  const sum = () => items.reduce((t, p) => t + (p.on && p.v.available ? p.v.price : 0), 0);
  el.innerHTML = `<div class="ps-addon__wrap ps-addon--${s.layout === "tiles" ? "tiles" : "list"}${s.image_fit === "contain" ? " ps-addon--contain" : ""}${s.show_border !== false ? " ps-addon--bordered" : ""}">${
    s.heading || s.subheading
      ? `<div class="ps-addon__head">${tag("p", "heading ps-heading", s.heading)}${tag("p", "sub ps-muted", s.subheading)}</div>`
      : ""
  }<ul class="ps-addon__list"${s.heading ? ` aria-label="${esc(s.heading)}"` : ""}>${items.map(row).join("")}</ul><div class="ps-addon__foot">${
    s.show_total !== false ? `<p class="ps-addon__total" aria-live="polite"></p>` : ""
  }${together ? tag("p", "note ps-muted", s.together_note) : `<button type="button" class="ps-addon__btn"></button>`}<p class="ps-addon__status" role="status" aria-live="polite"></p></div></div>`;
  const status = q(".ps-addon__status");
  const btn = q(".ps-addon__btn");
  const paint = () => {
    const n = self.picked().length;
    const total = q(".ps-addon__total");
    if (total) total.innerHTML = n ? `<span>${(s.total_label || "Extras").includes("{count}") ? PS.fill(s.total_label, { count: n }) : `${esc(s.total_label || "Extras")} (${n})`}</span><b>${PS.fill(s.total_amount || "+{amount}", { amount: PS.money(sum(), ctx) })}</b>` : "";
    if (btn && !btn.dataset.busy) {
      btn.disabled = !n;
      btn.innerHTML = `<span>${PS.fill(s.button_label || "Add selected ({count})", { count: n })}</span>${n ? `<b>${money(sum())}</b>` : ""}`;
    }
    el.querySelectorAll(".ps-addon__item").forEach((li, i) => li.classList.toggle("is-on", items[i].on));
  };
  paint();

  el.addEventListener("change", (e) => {
    const t = e.target, p = items[t.dataset.i];
    if (!p) return;
    if (t.type === "checkbox") p.on = t.checked;
    else {
      p.v = p.variants.find((v) => v.id === Number(t.value)) || p.v;
      t.closest(".ps-addon__item").querySelector(".ps-addon__price").innerHTML = priceHtml(p.v);
    }
    status.textContent = "";
    paint();
    use();
  });
  el.addEventListener("click", (e) => {
    const more = e.target.closest("button.ps-addon__more");
    if (more) {
      const open = more.getAttribute("aria-expanded") !== "true";
      more.setAttribute("aria-expanded", String(open));
      q(`#${CSS.escape(more.getAttribute("aria-controls"))}`).hidden = !open;
      use();
    }
    if (e.target.closest(".ps-addon__btn")) addSelected();
  });

  async function addSelected() {
    const list = self.picked();
    if (!list.length || btn.dataset.busy) return;
    btn.dataset.busy = 1;
    btn.disabled = true;
    btn.innerHTML = `<span>${esc(s.adding_label || "Adding…")}</span>`;
    try {
      await PS.addToCart(list);
      self.track();
      status.textContent = added;
      if (s.go_to_cart && !preview && !ctx.design) location.href = ctx.routes.cart || "/cart";
      items.forEach((p) => (p.on = false));
      el.querySelectorAll(".ps-addon__check").forEach((c) => (c.checked = false));
    } catch {
      status.textContent = failed;
    }
    delete btn.dataset.busy;
    paint();
  }

  if (!together) return;
  // After the theme's own (AJAX) add of the product, add the ticked extras.
  PS.onAddToCart(async ({ source, item }) => {
    if (!el.isConnected || source === "form" || page.form) return;
    const lines = item?.items || (item ? [item] : []);
    const at = page.at;
    const main = lines.find((x) => +x.product_id === +ctx.product?.id) || (Date.now() - at < 9e3 && at !== self.at && lines[0]);
    self.at = at;
    const list = self.picked();
    if (!main || !list.length) return;
    try {
      const cart = await PS.addToCart(list);
      // Dawn: re-render its drawer.
      const drawer = !preview && document.querySelector("cart-drawer, cart-notification");
      if (cart && drawer?.getSectionsToRender && drawer.renderContents) {
        const ids = drawer.getSectionsToRender().map((x) => x.id).join(",");
        drawer.renderContents({ ...main, sections: await fetch(`${location.pathname}?sections=${ids}`).then((x) => x.json()) });
      }
      self.track();
      status.textContent = added;
    } catch {
      status.textContent = failed;
    }
  });
}
(window.PSQ = window.PSQ || []).push([
  "addon-extras",
  {
    interact: false, // ticks, variants and "Details"; the button counts as add_to_cart
    cls: () => "ps-addon",
    html: () => "", // which add-ons are for sale is only known once they are loaded
    mount: (el, data, PS) => mount(el, data, PS).catch((error) => console.error("[ELX Proven Section] addon-extras failed", error)),
  },
]);
})();
