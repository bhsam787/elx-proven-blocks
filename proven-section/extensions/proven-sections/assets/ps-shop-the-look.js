/* Shop the Look: a styled photo with numbered dots on each product and a
   list beside it (size menu, Add, Add all). Or a "Shop the look" button
   below Add to cart that opens the same look in place. Products: up to 12
   handles from the settings, loaded with /products/<handle>.js. */
(window.PSQ = window.PSQ || []).push([
  "shop-the-look",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);
    const button = s.mode === "button";
    el.classList.add("ps-lok", `ps-lok--${button ? "button" : "section"}`, `ps-lok--img-${s.image_side === "right" ? "right" : "left"}`);
    const base = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const uid = el.id || `ps-lok-${data.block}`;
    let touched = false;
    const touch = () => {
      if (!touched) PS.track(data, "interact");
      touched = true;
    };

    const cents = (value) => (typeof value === "string" ? Math.round(parseFloat(value) * 100) : Number(value) || 0);
    const sized = (src) => {
      src = src && typeof src === "object" ? src.src || src.url : src;
      if (!src) return "";
      return PS.preview || /^data:/.test(src) ? src : `${src}${src.includes("?") ? "&" : "?"}width=240`;
    };
    const norm = (p) => {
      const variants = (p.variants || [])
        .map((v) => ({ id: v.id, title: v.title, available: v.available !== false, price: cents(v.price) }))
        .filter((v) => v.available);
      if (!(p.variants || []).length && p.variant_id) variants.push({ id: p.variant_id, title: "", available: true, price: p.price });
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

    // Sample photos in the admin preview: dots that fit each sample store's photo.
    const SAMPLE = { "home/": [[38, 30], [84, 46], [56, 77]], "beauty/": [[66, 60], [33, 76]] };
    const sample = PS.preview && Object.keys(SAMPLE).find((dir) => String(s.image || "").includes(`samples/${dir}`));
    const DEFAULTS = [[50, 44], [50, 13], [50, 86]];

    async function spots() {
      const list = [];
      for (let n = 1; n <= 12; n++) {
        let x = Number(s[`x_${n}`] ?? 50);
        let y = Number(s[`y_${n}`] ?? 50);
        const handle = s[`product_${n}`];
        if (handle) list.push({ n, x, y, item: load(handle) });
        else if (PS.preview && n <= 3) {
          const pool = [ctx.product, ...(window.PS_PREVIEW_DATA?.recommendations || [])];
          if (sample && DEFAULTS[n - 1][0] === x && DEFAULTS[n - 1][1] === y) {
            if (!SAMPLE[sample][n - 1]) continue;
            [x, y] = SAMPLE[sample][n - 1];
          }
          if (pool[n - 1]) list.push({ n, x, y, item: Promise.resolve(norm(pool[n - 1])) });
        }
      }
      for (const spot of list) spot.item = await spot.item;
      return list.filter((spot) => spot.item && spot.item.variants.length);
    }

    const price = (item) =>
      `<span class="ps-lok__price"><strong>${PS.esc(PS.money(item.price, ctx))}</strong>${
        item.compare > item.price ? `<s class="ps-muted">${PS.esc(PS.money(item.compare, ctx))}</s>` : ""
      }</span>`;

    const mark = (spot, i) => PS.esc(s[`marker_${spot.n}`] || i + 1);
    function row(spot, i) {
      const { item } = spot;
      const select =
        item.variants.length > 1
          ? `<select class="ps-lok__select" data-i="${i}" aria-label="${PS.esc(s.choose_label || "Choose size")}: ${PS.esc(item.title)}"><option value="">${PS.esc(
              s.choose_label || "Choose size",
            )}</option>${item.variants.map((v) => `<option value="${v.id}">${PS.esc(v.title)}</option>`).join("")}</select>`
          : "";
      return `<li class="ps-lok__item" data-i="${i}"><span class="ps-lok__num${s[`marker_${spot.n}`] ? " is-custom" : ""}" aria-hidden="true">${mark(spot, i)}</span><a class="ps-lok__media" href="${PS.esc(
        item.url,
      )}" tabindex="-1" aria-hidden="true">${item.image ? `<img src="${PS.esc(item.image)}" alt="" width="120" height="120" loading="lazy">` : ""}</a><span class="ps-lok__info"><a class="ps-lok__title" href="${PS.esc(
        item.url,
      )}">${PS.esc(item.title)}</a>${price(item)}${select}</span><button type="button" class="ps-lok__add" data-i="${i}" aria-label="${PS.esc(s.add_label || "Add")}: ${PS.esc(
        item.title,
      )}">${PS.esc(s.add_label || "Add")}</button></li>`;
    }

    function look(list) {
      const photo = s.image
        ? `<figure class="ps-lok__photo"><img src="${PS.esc(s.image)}" alt="${PS.esc(s.image_alt || "")}" width="1200" height="900" loading="lazy">${list
            .map(
              (spot, i) =>
                `<button type="button" class="ps-lok__dot" data-i="${i}" style="left:${spot.x}%;top:${spot.y}%" aria-pressed="false" aria-label="${i + 1}: ${PS.esc(
                  spot.item.title,
                )}, ${PS.esc(PS.money(spot.item.price, ctx))}"><span aria-hidden="true">${mark(spot, i)}</span></button>`,
            )
            .join("")}<span class="ps-lok__tip" hidden></span></figure>`
        : "";
      const head = `<div class="ps-lok__head">${button ? "" : `<h2 class="ps-lok__heading ps-heading">${PS.esc(s.heading)}</h2>`}${
        s.text ? `<p class="ps-lok__text ps-muted">${PS.esc(s.text)}</p>` : ""
      }</div>`;
      const all =
        s.show_add_all !== false && list.length > 1
          ? `<button type="button" class="ps-lok__all">${((l, total) => (l.includes("{total}") ? PS.fill(l, { total }) : `${PS.esc(l)} · ${PS.esc(total)}`))(
              s.add_all_label || "Add all to cart",
              PS.money(list.reduce((sum, spot) => sum + spot.item.price, 0), ctx),
            )}</button>`
          : "";
      return `<div class="ps-lok__grid${photo ? "" : " ps-lok__grid--solo"}">${photo}<div class="ps-lok__side">${head}<ol class="ps-lok__list" role="list">${list
        .map(row)
        .join("")}</ol>${all}<p class="ps-lok__msg" aria-live="polite"></p></div></div>`;
    }

    let list = [];
    const msg = (text, error) => {
      const node = el.querySelector(".ps-lok__msg");
      node.textContent = text;
      node.classList.toggle("is-error", !!error);
    };

    function activate(i, scroll) {
      el.querySelectorAll(".ps-lok__dot").forEach((dot) => dot.setAttribute("aria-pressed", String(Number(dot.dataset.i) === i)));
      el.querySelectorAll(".ps-lok__item").forEach((node) => node.classList.toggle("is-active", Number(node.dataset.i) === i));
      const tip = el.querySelector(".ps-lok__tip");
      const spot = list[i];
      if (tip && spot) {
        tip.hidden = false;
        tip.classList.toggle("is-up", spot.y > 62);
        tip.style.left = `clamp(80px, ${spot.x}%, calc(100% - 80px))`;
        tip.style.top = `${spot.y}%`;
        tip.innerHTML = `<b>${PS.esc(spot.item.title)}</b>${price(spot.item)}`;
      }
      const node = el.querySelector(`.ps-lok__item[data-i="${i}"]`);
      if (scroll && node && el.querySelector(".ps-lok__photo")?.getBoundingClientRect().bottom > innerHeight * 0.7) {
        node.scrollIntoView({ block: "nearest", behavior: PS.reducedMotion() ? "auto" : "smooth" });
      }
    }

    /** The variant ids to add, or null after pointing at the first missing size. */
    function chosen(indexes) {
      for (const i of indexes) {
        if (list[i].item.choice) continue;
        const select = el.querySelector(`.ps-lok__select[data-i="${i}"]`);
        select?.classList.add("is-missing");
        select?.focus();
        msg(PS.fill(s.choose_error || "Choose a size for {product}", { product: list[i].item.title }), true);
        return null;
      }
      return indexes.map((i) => ({ id: Number(list[i].item.choice), quantity: 1 }));
    }

    async function add(target, indexes) {
      const items = chosen(indexes);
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
      if (target.matches(".ps-lok__toggle")) {
        const open = target.getAttribute("aria-expanded") !== "true";
        target.setAttribute("aria-expanded", String(open));
        el.querySelector(".ps-lok__panel").hidden = !open;
      } else if (target.matches(".ps-lok__dot")) activate(i, true);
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
      const node = event.target.closest(".ps-lok__item");
      if (node) activate(Number(node.dataset.i));
    });

    spots().then((found) => {
      list = found;
      if (!list.length) {
        el.innerHTML = ctx.design ? `<p class="ps-lok__empty ps-muted">Shop the look: choose the products in the photo in the ELX - Proven Section app.</p>` : "";
        el.hidden = !ctx.design;
        return;
      }
      const box = `ps-lok__box ps-surface${s.show_border === false ? "" : " ps-surface--bordered"}`;
      if (button) {
        const open = PS.preview || ctx.design;
        el.innerHTML = `<div class="${box}"><button type="button" class="ps-lok__toggle" aria-expanded="${open}" aria-controls="${uid}-panel"><span>${PS.esc(
          s.button_label || s.heading,
        )}</span><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><div class="ps-lok__panel" id="${uid}-panel"${
          open ? "" : " hidden"
        }>${look(list)}</div></div>`;
      } else el.innerHTML = `<div class="${box}">${look(list)}</div>`;
    });
  },
]);
