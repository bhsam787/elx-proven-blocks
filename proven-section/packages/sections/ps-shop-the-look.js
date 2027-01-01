/* Shop the Look: a styled photo with numbered dots on each product and a
   list beside it (size menu, Add, Add all). Or a "Shop the look" button
   below Add to cart that opens the same look in place. Products: up to 12
   handles from the settings, loaded by mount() with /products/<handle>.js. */
(() => {
  const NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1);
  /** Placeholder text as wide as an average product name: it wraps where a name would. */
  const NAME = ("\u00a0".repeat(11) + " ").repeat(3);
  const NOTE = '<p class="ps-lok__empty ps-muted">Shop the look: choose the products in the photo in the ELX: Sections, Cart & Bundles app.</p>';
  const chosen = (s) => NUMBERS.filter((n) => s[`product_${n}`]);
  const isButton = (s) => s.mode === "button";
  const allButton = (s, total, PS, more = "") => {
    const label = s.add_all_label || "Add all to cart";
    return `<button type="button" class="ps-lok__all"${more}>${PS.fill(label.includes("{total}") || s.show_price === false ? label : `${label} · {total}`, { total })}</button>`;
  };
  /** The number on a dot and in the list: the merchant's own, else its place. */
  const mark = (s, spot, i, PS) => PS.esc(s[`marker_${spot.n}`] || i + 1);

  function row(s, spot, i, PS, ctx) {
    const { esc } = PS;
    const { item } = spot;
    const title = esc(item.title), url = esc(item.url), choose = esc(s.choose_label || "Choose size"), add = esc(s.add_label || "Add");
    const select =
      item.variants.length > 1
        ? `<select class="ps-lok__select" data-i="${i}" aria-label="${choose}: ${title}"><option value="">${choose}</option>${item.variants.map((v) => `<option value="${v.id}">${esc(v.title)}</option>`).join("")}</select>`
        : "";
    return `<li class="ps-lok__item" data-i="${i}"><span class="ps-lok__num${s[`marker_${spot.n}`] ? " is-custom" : ""}" aria-hidden="true">${mark(s, spot, i, PS)}</span><a class="ps-lok__media" href="${url}" tabindex="-1" aria-hidden="true">${
      item.image ? `<img src="${esc(item.image)}" alt="" width="120" height="120" loading="lazy">` : ""
    }</a><span class="ps-lok__info"><a class="ps-lok__title" href="${url}">${title}</a>${price(s, item, PS, ctx)}${select}</span><button type="button" class="ps-lok__add" data-i="${i}" aria-label="${add}: ${title}">${add}</button></li>`;
  }
  const price = (s, item, PS, ctx) =>
    s.show_price === false ? "" : `<span class="ps-lok__price"><strong>${PS.esc(PS.money(item.price, ctx))}</strong>${item.compare > item.price ? `<s class="ps-muted">${PS.esc(PS.money(item.compare, ctx))}</s>` : ""}</span>`;
  /** Placeholder with the size of a row (without a size menu). */
  const skeleton = (s, PS) =>
    `<li class="ps-lok__item" aria-hidden="true"><span class="ps-lok__media"></span><span class="ps-lok__info"><span class="ps-lok__title">${NAME}</span>${s.show_price === false ? "" : '<span class="ps-lok__price">&nbsp;</span>'}</span><span class="ps-lok__add" style="visibility:hidden">${PS.esc(s.add_label || "Add")}</span></li>`;

  /** Everything but the products: heading, photo and as many empty rows as there are products. */
  function look(s, count, PS) {
    const { esc } = PS;
    const photo = s.image
      ? `<figure class="ps-lok__photo"><img src="${esc(PS.sized(s.image, 1600))}" alt="${esc(s.image_alt || "")}" width="1200" height="900" loading="lazy"><span class="ps-lok__tip" hidden></span></figure>`
      : "";
    return `<div class="ps-lok__grid${photo ? "" : " ps-lok__grid--solo"}">${photo}<div class="ps-lok__side"><div class="ps-lok__head">${isButton(s) ? "" : `<h2 class="ps-lok__heading ps-heading">${esc(s.heading)}</h2>`}${
      s.text ? `<p class="ps-lok__text ps-muted">${esc(s.text)}</p>` : ""
    }</div><ol class="ps-lok__list" role="list">${skeleton(s, PS).repeat(count)}</ol>${
      s.show_add_all !== false && count > 1 ? allButton(s, "\u00a0", PS, ' style="visibility:hidden" disabled') : ""
    }<p class="ps-lok__msg" aria-live="polite"></p>${s.more_label && s.more_link ? `<a class="ps-lok__more" href="${esc(s.more_link)}">${esc(s.more_label)}</a>` : ""}</div></div>`;
  }

  function html({ s, id, ctx }, PS) {
    // Nothing chosen: previews show sample products, the theme editor a note, the store nothing.
    const count = chosen(s).length || (PS.preview ? 3 : 0);
    if (!count) return ctx.design ? NOTE : "";
    const inner = isButton(s)
      ? `<button type="button" class="ps-lok__toggle" aria-expanded="false" aria-controls="${id}-panel"><span>${PS.esc(
          s.button_label || s.heading,
        )}</span><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><div class="ps-lok__panel" id="${id}-panel" hidden>${look(s, count, PS)}</div>`
      : look(s, count, PS);
    return `<div class="ps-lok__box ps-surface${s.show_border === false ? "" : " ps-surface--bordered"}">${inner}</div>`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const $ = (selector) => el.querySelector(selector);
    if (!$(".ps-lok__box")) return;
    const base = ctx.routes.root.replace(/\/?$/, "/");
    let list = [];
    let touched = false;
    const touch = () => {
      if (!touched) PS.track(data, "interact");
      touched = true;
    };
    const setOpen = (open) => {
      $(".ps-lok__toggle").setAttribute("aria-expanded", String(open));
      $(".ps-lok__panel").hidden = !open;
    };
    if (isButton(s) && (PS.preview || ctx.design)) setOpen(true);

    const cents = (value) => (typeof value === "string" ? Math.round(parseFloat(value) * 100) : Number(value) || 0);
    const sized = (src) => {
      src = src && typeof src === "object" ? src.src || src.url : src;
      if (!src) return "";
      return PS.preview || /^data:/.test(src) ? src : `${src}${src.includes("?") ? "&" : "?"}width=240`;
    };
    const norm = (p) => {
      const variants = (p.variants || []).filter((v) => v.available !== false).map((v) => ({ id: v.id, title: v.title, price: cents(v.price) }));
      if (!(p.variants || []).length && p.variant_id) variants.push({ id: p.variant_id, title: "", price: p.price });
      return {
        title: p.title,
        url: p.url || `${base}products/${p.handle}`,
        price: p.price_min ?? (variants.length ? Math.min(...variants.map((v) => v.price)) : cents(p.price)),
        compare: cents(p.compare_at_price ?? p.compare_at_price_min),
        image: sized(p.featured_image || p.image),
        variants,
        choice: variants.length === 1 ? variants[0].id : null,
      };
    };
    const load = async (handle) => {
      try {
        const response = await fetch(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } });
        return response.ok ? norm(await response.json()) : null;
      } catch {
        return null;
      }
    };
    /** The dots whose product can be bought. */
    async function spots() {
      const samples = PS.preview ? [ctx.product, ...(window.PS_PREVIEW_DATA?.recommendations || [])] : [];
      const found = await Promise.all(
        NUMBERS.map(async (n) => {
          const handle = s[`product_${n}`];
          const item = handle ? await load(handle) : n <= 3 && samples[n - 1] ? norm(samples[n - 1]) : null;
          if (item) {
            item.title = s[`title_${n}`] || item.title;
            if (s[`image_${n}`]) item.image = PS.sized(s[`image_${n}`], 240);
          }
          return { n, x: Number(s[`x_${n}`] ?? 50), y: Number(s[`y_${n}`] ?? 50), item };
        }),
      );
      return found.filter((spot) => spot.item?.variants.length);
    }

    const msg = (text, error) => {
      const node = $(".ps-lok__msg");
      node.textContent = text;
      node.classList.toggle("is-error", !!error);
    };

    let active = -1;
    function activate(i, scroll) {
      const node = $(`.ps-lok__item[data-i="${i}"]`);
      if (i !== active) {
        active = i;
        el.querySelectorAll(".ps-lok__dot").forEach((dot) => dot.setAttribute("aria-pressed", String(Number(dot.dataset.i) === i)));
        el.querySelectorAll(".ps-lok__item").forEach((other) => other.classList.toggle("is-active", other === node));
        const tip = $(".ps-lok__tip");
        const spot = list[i];
        if (tip) {
          tip.hidden = false;
          tip.classList.toggle("is-up", spot.y > 62);
          tip.style.left = `clamp(80px, ${spot.x}%, calc(100% - 80px))`;
          tip.style.top = `${spot.y}%`;
          tip.innerHTML = `<b>${PS.esc(spot.item.title)}</b>${price(s, spot.item, PS, ctx)}`;
        }
      }
      // A dot was tapped: show its row too, once the dot has reacted.
      if (scroll && node)
        requestAnimationFrame(() => {
          if (!($(".ps-lok__photo")?.getBoundingClientRect().bottom > innerHeight * 0.7)) return;
          const box = node.getBoundingClientRect();
          if (box.top < 0 || box.bottom > innerHeight) PS.scrollTo(node, "nearest");
        });
    }

    /** The variant ids to add, or null after pointing at the first missing size. */
    function wanted(indexes) {
      for (const i of indexes) {
        if (list[i].item.choice) continue;
        const select = $(`.ps-lok__select[data-i="${i}"]`);
        select?.classList.add("is-missing");
        select?.focus();
        msg(PS.fill(s.choose_error || "Choose a size for {product}", { product: list[i].item.title }), true);
        return null;
      }
      return indexes.map((i) => ({ id: Number(list[i].item.choice), quantity: 1 }));
    }

    async function add(target, indexes) {
      const items = wanted(indexes);
      if (!items || target.disabled) return;
      target.disabled = true;
      try {
        await PS.addToCart(items);
        PS.track(data, "add_to_cart");
        target.classList.add("is-added");
        target.textContent = s.added_label || "Added";
        msg(s.added_label || "Added");
      } catch (error) {
        target.disabled = false;
        msg(error.message, true);
      }
    }

    el.addEventListener("click", (event) => {
      const target = event.target.closest("button, a, select");
      if (!target) return;
      touch();
      const i = Number(target.dataset.i);
      if (target.matches(".ps-lok__toggle")) setOpen(target.getAttribute("aria-expanded") !== "true");
      else if (target.matches(".ps-lok__dot")) activate(i, true);
      else if (target.matches(".ps-lok__add")) add(target, [i]);
      else if (target.matches(".ps-lok__all")) add(target, list.map((_, n) => n));
    });
    el.addEventListener("change", (event) => {
      const select = event.target.closest(".ps-lok__select");
      if (!select) return;
      touch();
      list[Number(select.dataset.i)].item.choice = select.value || null;
      select.classList.remove("is-missing");
      msg("");
    });
    el.addEventListener("mouseover", (event) => {
      const node = event.target.closest(".ps-lok__item[data-i]");
      if (node) activate(Number(node.dataset.i));
    });

    spots().then((found) => {
      list = found;
      if (!list.length) {
        el.innerHTML = ctx.design ? NOTE : "";
        el.hidden = !ctx.design;
        return;
      }
      $(".ps-lok__list").innerHTML = list.map((spot, i) => row(s, spot, i, PS, ctx)).join("");
      $(".ps-lok__tip")?.insertAdjacentHTML(
        "beforebegin",
        list
          .map(
            (spot, i) =>
              `<button type="button" class="ps-lok__dot" data-i="${i}" style="left:${spot.x}%;top:${spot.y}%" aria-pressed="false" aria-label="${i + 1}: ${PS.esc(spot.item.title)}${s.show_price === false ? "" : `, ${PS.esc(PS.money(spot.item.price, ctx))}`}"><span aria-hidden="true">${mark(s, spot, i, PS)}</span></button>`,
          )
          .join(""),
      );
      $(".ps-lok__all")?.remove();
      if (s.show_add_all !== false && list.length > 1)
        $(".ps-lok__msg").insertAdjacentHTML("beforebegin", allButton(s, PS.money(list.reduce((sum, spot) => sum + spot.item.price, 0), ctx), PS));
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "shop-the-look",
    {
      interact: false, // the first click or change on a control, see touch()
      cls: ({ s }) => `ps-lok ps-lok--${isButton(s) ? "button" : "section"} ps-lok--img-${s.image_side === "right" ? "right" : "left"}`,
      attrs: ({ s, ctx }, PS) => ({ hidden: !chosen(s).length && !PS.preview && !ctx.design }),
      html,
      mount,
    },
  ]);
})();
