/* Empty Cart Picks: shown only while the cart is empty (always in previews and
   the theme editor): a message with a button, up to 12 product picks with quick
   add, and links to collections. Hides itself once the cart has items. */
(() => {
  const ICONS = {
    bag: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
  };
  const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E";
  /** Placeholder text as wide as an average product name: it wraps where a name would. */
  const NAME = ("\u00a0".repeat(11) + " ").repeat(3);
  const handles = (s) => (Array.isArray(s.products) ? s.products.slice(0, 12) : []);
  const always = (ctx, PS) => PS.preview || ctx.design;
  /** The page prints the section only while the cart is empty (snippets/ps-live.liquid). */
  const shows = (data, PS) => PS.live(data).length > 0 || always(data.ctx, PS);
  const withWidth = (url, w, PS) => PS.esc(`${url}${url.includes("?") ? "&" : "?"}width=${w}`);

  function card({ s, ctx }, p, PS) {
    const { esc } = PS;
    const money = (cents) => esc(PS.money(cents, ctx));
    const url = esc(p.url), title = esc(p.title), add = esc(s.add_label || "Add"), choose = esc(s.choose_label || "Choose");
    const action =
      s.show_add === false
        ? ""
        : p.one && p.variant_id
          ? `<button type="button" class="ps-empty__add" data-add="${esc(p.variant_id)}" aria-label="${add}: ${title}">${s.add_mark === "" ? "" : `<span aria-hidden="true">${esc(s.add_mark ?? "+")}</span> `}<span class="ps-empty__add-text">${add}</span></button>`
          : `<a class="ps-empty__add" href="${url}" aria-label="${choose}: ${title}">${choose}</a>`;
    return `<li class="ps-empty__card"><a class="ps-empty__media" href="${url}" tabindex="-1" aria-hidden="true">${
      p.image ? `<img src="${withWidth(p.image, 400, PS)}" alt="" width="300" height="300" loading="lazy">` : ""
    }</a><a class="ps-empty__name" href="${url}">${title}</a>${s.show_price === false ? "" : `<span class="ps-empty__price"><b>${money(p.price)}</b>${
      s.show_compare !== false && p.compare_at_price > p.price ? `<s class="ps-empty__was">${money(p.compare_at_price)}</s>` : ""
    }</span>`}${action}</li>`;
  }
  /** Placeholder with the size of a card. */
  const skeleton = ({ s }, PS) =>
    `<li class="ps-empty__card" aria-hidden="true"><span class="ps-empty__media"><img src="${BLANK}" alt="" width="300" height="300"></span><span class="ps-empty__name">${NAME}</span>${s.show_price === false ? "" : '<span class="ps-empty__price"><b>&nbsp;</b></span>'}${
      s.show_add === false ? "" : `<span class="ps-empty__add" style="visibility:hidden">${PS.esc(s.add_label || "Add")}</span>`
    }</li>`;

  /** The whole section, with placeholders for the products. */
  function frame(data, PS) {
    const { s } = data;
    const { esc } = PS;
    const head = (text, cls) => (text ? `<p class="ps-empty__${cls} ps-heading">${esc(text)}</p>` : "");
    const tiles = s.link_style === "tiles";
    let links = "";
    for (let n = 1; n <= 12; n++) {
      const label = s[`link_label_${n}`], url = s[`link_url_${n}`], image = tiles && s[`link_image_${n}`];
      if (label && url)
        links += `<li><a class="ps-empty__link" href="${esc(url)}">${image ? `<img class="ps-empty__link-img" src="${withWidth(image, 400, PS)}" alt="" width="200" height="200" loading="lazy">` : ""}<span class="ps-empty__link-label">${esc(label)}</span></a></li>`;
    }
    const icon = PS.iconImg(s.icon) || `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${ICONS[s.icon] || ICONS.bag}</svg>`;
    const second = s.button_2_label && s.button_2_url ? `<a class="ps-empty__btn ps-empty__btn--2" href="${esc(s.button_2_url)}">${esc(s.button_2_label)}</a></div>` : "";
    const count = handles(s).length || (s.collection ? 12 : PS.preview ? 4 : 0);
    return `<div class="ps-empty__box ps-empty--${s.align === "left" ? "left" : "center"}${s.show_border ? " ps-empty--bordered" : ""}">
      <div class="ps-empty__intro">${s.image ? `<img class="ps-empty__photo" src="${esc(PS.sized(s.image, 1000))}" alt="${esc(s.image_alt || "")}" width="800" height="450" loading="lazy">` : s.show_icon === false ? "" : `<span class="ps-empty__icon" aria-hidden="true">${icon}</span>`}${head(s.heading, "heading")}${
        s.text ? `<p class="ps-empty__text ps-muted">${esc(s.text)}</p>` : ""
      }${second ? '<div class="ps-empty__btns">' : ""}${s.button_label ? `<a class="ps-empty__btn" href="${esc(s.button_url || PS.live(data)[0] || `${data.ctx.routes.root.replace(/\/?$/, "/")}collections/all`)}">${esc(s.button_label)}</a>` : ""}${second}</div>
      ${count ? `<div class="ps-empty__picks">${head(s.picks_heading, "subheading")}<ul class="ps-empty__grid ps-empty__grid--${s.layout === "row" ? "row" : "grid"}">${skeleton(data, PS).repeat(count)}</ul></div>` : ""}
      ${links ? `<nav class="ps-empty__browse"${s.links_heading ? ` aria-label="${esc(s.links_heading)}"` : ""}>${head(s.links_heading, "subheading")}<ul class="ps-empty__links ps-empty__links--${tiles ? "tiles" : "chips"}">${links}</ul></nav>` : ""}
      <p class="ps-visually-hidden" role="status" aria-live="polite"></p>
    </div>`;
  }

  /** Picked products, else a collection's first available ones; previews use samples. */
  async function products({ s, ctx }, PS) {
    const samples = () => (window.PS_PREVIEW_DATA?.recommendations || []).map((item) => ({ ...item, one: true }));
    // Previews answer picked products and collections too (also the static ones).
    if (PS.preview && !handles(s).length && !s.collection) return samples();
    // Prices in the shopper's currency come from each product's .js.
    const product = (handle) => fetch(`${ctx.routes.products}/${encodeURIComponent(handle)}.js`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    let names = handles(s);
    if (!names.length && s.collection) {
      const found = await fetch(`${ctx.routes.root.replace(/\/?$/, "/")}collections/${encodeURIComponent(s.collection)}/products.json?limit=16`).then((r) => r.json()).catch(() => ({}));
      names = (found.products || []).map((p) => p.handle);
    }
    const list = (await Promise.all(names.map(product))).filter((p) => p?.available);
    // Previews: picks the demo store doesn't have show the samples.
    if (PS.preview && !list.length) return samples();
    return list.slice(0, 12).map((p) => {
      const v = p.variants.find((x) => x.available) || p.variants[0];
      return { title: p.title, url: p.url, image: p.featured_image, price: v.price, compare_at_price: v.compare_at_price, variant_id: v.id, one: p.variants.length === 1 };
    });
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    // The theme's empty cart already shows a button with the same text: don't repeat it.
    const dropTwin = () => {
      const label = String(s.button_label || "").trim().toLowerCase();
      if (!label || PS.preview) return;
      const same = [...document.querySelectorAll("a,button")].filter((a) => !a.closest(".ps") && a.textContent.trim().toLowerCase() === label);
      if (same.some((a) => (a.checkVisibility ? a.checkVisibility() : a.offsetParent))) el.querySelector(".ps-empty__btn")?.remove();
    };
    const fill = async () => {
      dropTwin();
      const list = await products(data, PS);
      if (list.length) el.querySelector(".ps-empty__grid").innerHTML = list.map((p) => card(data, p, PS)).join("");
      else el.querySelector(".ps-empty__picks")?.remove();
      dropTwin(); // the theme may have drawn its empty cart only now
    };

    if (ctx.design) el.firstElementChild?.insertAdjacentHTML("beforeend", '<p class="ps-empty__note">Shoppers only see this while their cart is empty.</p>');
    if (el.firstElementChild) fill();
    // Only an empty cart shows it: checked again after any cart change, except our own add.
    let ours = false;
    if (!always(ctx, PS))
      PS.liveCart.on((cart) => {
        if (ours) return;
        el.hidden = cart.item_count > 0;
        if (el.hidden || el.firstElementChild) return;
        el.innerHTML = frame(data, PS);
        fill();
      });

    el.addEventListener("click", async (event) => {
      if (event.target.closest("a")) PS.track(data, "interact");
      const button = event.target.closest("button[data-add]");
      if (!button || button.disabled) return;
      button.disabled = true;
      ours = true;
      try {
        await PS.addToCart({ id: Number(button.dataset.add), quantity: 1 });
        PS.track(data, "add_to_cart");
        const added = s.added_label || "Added", tick = s.added_mark ?? "✓";
        button.classList.add("is-added");
        button.innerHTML = `${tick ? `<span aria-hidden="true">${PS.esc(tick)}</span> ` : ""}<span class="ps-empty__add-text">${PS.esc(added)}</span>`;
        el.querySelector("[role=status]").textContent = added;
        // The cart page lists the new line after a reload.
        if (!always(ctx, PS) && ctx.page === "cart") setTimeout(() => location.reload(), 700);
      } catch {
        button.disabled = false;
        ours = false;
      }
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "empty-cart",
    {
      interact: false, // links only, see mount()
      cls: () => "ps-empty",
      style: ({ s }, PS) => PS.style(s) + (s.link_arrow ? `--ps-empty-arrow: ${JSON.stringify(s.link_arrow)}; ` : ""),
      attrs: (data, PS) => ({ hidden: !shows(data, PS) }),
      html: (data, PS) => (shows(data, PS) ? frame(data, PS) : ""),
      mount,
    },
  ]);
})();
