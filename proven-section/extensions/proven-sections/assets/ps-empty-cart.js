/* Empty Cart Picks: shown only while the cart is empty (always in previews and
   the theme editor): a message with a button, up to 4 product picks with quick
   add, and links to collections. Hides itself once the cart has items. */
(() => {
const W = window;
async function render(el, data, PS) {
  const { s, ctx } = data;
  PS.tokens(el, s);
  el.classList.add("ps-empty");
  const esc = PS.esc;
  const always = PS.preview || ctx.design;
  const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
  const money = (c) => esc(PS.money(c, ctx));
  const sized = (u, w) => (u ? esc(`${u}${u.includes("?") ? "&" : "?"}width=${w}`) : "");

  // Products: picked ones, else a collection's first available ones; previews use samples.
  const samples = () => (W.PS_PREVIEW_DATA?.recommendations || []).map((r) => ({ ...r, one: true }));
  async function products() {
    const handles = Array.isArray(s.products) ? s.products.slice(0, 12) : [];
    if (PS.preview && !handles.length && !s.collection) return samples();
    let list = [];
    try {
      if (handles.length) {
        list = await Promise.all(handles.map((h) => fetch(`${ctx.routes.products}/${encodeURIComponent(h)}.js`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
      } else if (s.collection) {
        const found = (await (await fetch(`${root}collections/${encodeURIComponent(s.collection)}/products.json?limit=16`)).json()).products || [];
        // Prices in the shopper's currency come from each product's .js.
        list = await Promise.all(found.map((p) => fetch(`${ctx.routes.products}/${p.handle}.js`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
      }
    } catch {}
    list = list.filter((p) => p && p.available);
    // Previews: picks the demo store doesn't have show the samples.
    if (PS.preview && !list.length) return samples();
    return list
      .slice(0, 12)
      .map((p) => {
        const v = p.variants.find((x) => x.available) || p.variants[0];
        return { title: p.title, url: p.url, image: p.featured_image, price: v.price, compare_at_price: v.compare_at_price, variant_id: v.id, one: p.variants.length === 1 };
      });
  }

  const card = (p) => {
    const was = s.show_compare !== false && p.compare_at_price > p.price ? `<s class="ps-empty__was">${money(p.compare_at_price)}</s>` : "";
    const action =
      s.show_add === false
        ? ""
        : p.one && p.variant_id
          ? `<button type="button" class="ps-empty__add" data-add="${esc(p.variant_id)}" aria-label="${esc(`${s.add_label || "Add"}: ${p.title}`)}"><span aria-hidden="true">+</span> <span class="ps-empty__add-text">${esc(s.add_label || "Add")}</span></button>`
          : `<a class="ps-empty__add" href="${esc(p.url)}" aria-label="${esc(`${s.choose_label || "Choose"}: ${p.title}`)}">${esc(s.choose_label || "Choose")}</a>`;
    return `<li class="ps-empty__card"><a class="ps-empty__media" href="${esc(p.url)}" tabindex="-1" aria-hidden="true">${p.image ? `<img src="${sized(p.image, 400)}" alt="" width="300" height="300" loading="lazy">` : ""}</a><a class="ps-empty__name" href="${esc(p.url)}">${esc(p.title)}</a><span class="ps-empty__price"><b>${money(p.price)}</b>${was}</span>${action}</li>`;
  };

  const links = Array.from({ length: 12 }, (_, i) => i + 1)
    .map((n) => ({ label: s[`link_label_${n}`], url: s[`link_url_${n}`], image: s[`link_image_${n}`] }))
    .filter((l) => l.label && l.url);
  const tiles = s.link_style === "tiles";
  const linkHtml = (l) =>
    `<li><a class="ps-empty__link" href="${esc(l.url)}">${tiles && l.image ? `<img class="ps-empty__link-img" src="${sized(l.image, 400)}" alt="" width="200" height="200" loading="lazy">` : ""}<span class="ps-empty__link-label">${esc(l.label)}</span></a></li>`;
  const head = (text, cls) => (text ? `<p class="ps-empty__${cls} ps-heading">${esc(text)}</p>` : "");

  let drawn = false;
  const ICONS = {
    bag: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
  };
  if (s.link_arrow) el.style.setProperty("--ps-empty-arrow", JSON.stringify(s.link_arrow));
  async function draw() {
    if (drawn) return;
    drawn = true;
    const list = await products();
    // The theme's empty cart already shows a button with the same text: don't repeat it.
    const label = String(s.button_label || "").trim().toLowerCase();
    const twin =
      label &&
      !PS.preview &&
      [...document.querySelectorAll("a,button")].some(
        (a) => !a.closest(".ps") && a.textContent.trim().toLowerCase() === label && (a.checkVisibility ? a.checkVisibility() : a.offsetParent),
      );
    el.innerHTML =`<div class="ps-empty__box ps-empty--${s.align === "left" ? "left" : "center"}${s.show_border ? " ps-empty--bordered" : ""}">
  <div class="ps-empty__intro">${
      s.show_icon !== false
        ? `<span class="ps-empty__icon" aria-hidden="true">${PS.iconImg(s.icon) || `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${ICONS[s.icon] || ICONS.bag}</svg>`}</span>`
        : ""
    }${head(s.heading, "heading")}${s.text ? `<p class="ps-empty__text ps-muted">${esc(s.text)}</p>` : ""}${
      s.button_label && !twin ? `<a class="ps-empty__btn" href="${esc(s.button_url || `${root}collections/all`)}">${esc(s.button_label)}</a>` : ""
    }</div>${
      list.length
        ? `<div class="ps-empty__picks">${head(s.picks_heading, "subheading")}<ul class="ps-empty__grid ps-empty__grid--${s.layout === "row" ? "row" : "grid"}">${list.map(card).join("")}</ul></div>`
        : ""
    }${
      links.length
        ? `<nav class="ps-empty__browse"${s.links_heading ? ` aria-label="${esc(s.links_heading)}"` : ""}>${head(s.links_heading, "subheading")}<ul class="ps-empty__links ps-empty__links--${tiles ? "tiles" : "chips"}">${links.map(linkHtml).join("")}</ul></nav>`
        : ""
    }<p class="ps-visually-hidden" role="status" aria-live="polite"></p>${
      ctx.design ? `<p class="ps-empty__note">Shoppers only see this while their cart is empty.</p>` : ""
    }</div>`;
  }
  // Visibility: only an empty cart; re-checked after any cart change.
  let ours = false;
  const set = (count) => {
    if (ours) return;
    el.hidden = !always && count > 0;
    if (!el.hidden) draw().catch((error) => console.error("[ELX Proven Section] empty-cart failed", error));
  };
  set(ctx.cart?.item_count ?? 0);
  if (!always) {
    let timer;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetch(`${root}cart.js`).then((r) => r.json()).then((c) => set(c.item_count)).catch(() => {}), 150);
    };
    PS.onAddToCart(check);
    ["cart:updated", "cart:update", "cart:refresh"].forEach((n) => document.addEventListener(n, check));
    // Themes that change the cart without events (e.g. quantity buttons on the cart page).
    try {
      new PerformanceObserver((list) => list.getEntries().some((e) => /\/cart\/(add|change|update|clear)/.test(e.name)) && check()).observe({ type: "resource" });
    } catch {}
  }

  const status = () => el.querySelector("[role=status]");
  el.addEventListener("click", async (e) => {
    const link = e.target.closest("a");
    if (link) PS.track(data, "interact");
    const btn = e.target.closest("button[data-add]");
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    ours = true;
    try {
      await PS.addToCart({ id: Number(btn.dataset.add), quantity: 1 });
      PS.track(data, "add_to_cart");
      btn.classList.add("is-added");
      btn.innerHTML = `${(s.added_mark ?? "✓") ? `<span aria-hidden="true">${esc(s.added_mark ?? "✓")}</span> ` : ""}<span class="ps-empty__add-text">${esc(s.added_label || "Added")}</span>`;
      status().textContent = s.added_label || "Added";
      // The cart page lists the new line after a reload.
      if (!always && ctx.page === "cart") setTimeout(() => location.reload(), 700);
    } catch {
      btn.disabled = false;
      ours = false;
    }
  });
}
(W.PSQ = W.PSQ || []).push(["empty-cart", (el, data, PS) => render(el, data, PS).catch((error) => console.error("[ELX Proven Section] empty-cart failed", error))]);
})();
