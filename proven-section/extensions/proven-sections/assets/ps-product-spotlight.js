/* Product Spotlight: one product (/products/<handle>.js), buyable on the spot.
   No product picked: nothing for shoppers; previews / theme editor show a sample. */
(() => {
const W = window;
async function render(el, data, PS) {
  const { s, ctx } = data;
  PS.tokens(el, s);
  el.classList.add("ps-spot", `ps-spot--hi-${s.highlight_marker || "check"}`);
  const esc = PS.esc;
  const money = (c) => esc(PS.money(c, ctx));
  const sample = PS.preview || ctx.design;
  const handle = s.product || (sample && ctx.product?.handle);
  if (!handle) {
    if (ctx.design) el.innerHTML = `<p class="ps-spot__empty ps-muted">Pick the product to feature in the ELX app (shoppers don't see this).</p>`;
    return;
  }
  let p = null;
  // Admin previews answer the picked product (and the demo store's own ones).
  if (!PS.preview || W.PS_DEMO || s.product) try {
    const r = await fetch(`${ctx.routes.products}/${encodeURIComponent(handle)}.js`);
    p = r.ok ? await r.json() : null;
  } catch {}
  if (!p && sample && ctx.product) p = { ...ctx.product, images: [ctx.product.image] };
  if (!p?.variants?.length) return;

  const names = (p.options || []).map((o) => (typeof o === "string" ? o : o.name));
  const opts = names
    .map((name, i) => ({ name, i, values: [...new Set(p.variants.map((v) => v[`option${i + 1}`]))].filter((x) => x != null) }))
    .filter((o) => !(o.values.length === 1 && /^default title$/i.test(o.values[0])));
  const src = (x) => (typeof x === "string" ? x : x?.src || x?.url || "");
  const images = [...new Set((p.images || []).map(src).filter(Boolean))];
  if (!images.length && p.featured_image) images.push(src(p.featured_image));
  const sized = (u, w) => esc(`${u}${u.includes("?") ? "&" : "?"}width=${w}`);
  let v = p.variants.find((x) => x.available) || p.variants[0];
  let qty = 1;
  const base = el.id || `ps-spot-${data.code}`;
  const title = s.title || p.title;
  const url = p.url || (p.handle ? `${ctx.routes.products}/${p.handle}` : "");
  const use = () => PS.track(data, "interact");
  const highlights = String(s.highlights || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 6);
  const desc = s.show_description && p.description ? String(p.description).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
  // Swatch colour: hex, CSS names, common apparel names; unknown: a neutral swatch.
  const SW = { charcoal: "#36454f", sand: "#d6c4a1", cream: "#f3ead6", burgundy: "#7a1f2b", oatmeal: "#d9ccb4", stone: "#b5ab9c", camel: "#c19a6b", mustard: "#d9a514", rust: "#b4532a", sage: "#9caf88", taupe: "#8b7f74", ecru: "#e6dcc7", natural: "#e8dcc4", offwhite: "#f6f3ec", heather: "#b8b8b6", forest: "#2f4f3a", wine: "#6d2433", denim: "#3b5b85", mocha: "#7b5b47", blush: "#e8b4b0", mint: "#b4e3cd", nude: "#e3bc9a", bone: "#e8e1d3", espresso: "#4b3428", cognac: "#9a4a22", slate: "#5a6670" };
  const swatch = (val) => {
    const w = String(val).toLowerCase().trim().split(/[\s/&+,-]+/).filter(Boolean);
    for (const c of [w.join(""), ...w]) {
      const x = SW[c] || (/^[0-9a-f]{6}$/.test(c) ? `#${c}` : CSS.supports("color", c) && !/^(inherit|initial|unset|revert|currentcolor)$/.test(c) ? c : "");
      if (x) return x;
    }
    return "#d9d6d0";
  };
  // An available variant with this value and the other current choices?
  const avail = (o, val) => p.variants.some((x) => x.available && x[`option${o.i + 1}`] === val && opts.every((k) => k === o || x[`option${k.i + 1}`] === v[`option${k.i + 1}`]));

  const priceHtml = () => {
    const was = s.show_compare !== false && v.compare_at_price > v.price;
    const save = was && s.show_savings !== false
      ? `<span class="ps-spot__save">${PS.fill(s.savings_label || "Save {percent}", { percent: `${Math.round((1 - v.price / v.compare_at_price) * 100)}%`, amount: PS.money(v.compare_at_price - v.price, ctx) })}</span>`
      : "";
    return `<span class="ps-spot__now">${money(v.price)}</span>${was ? `<s class="ps-spot__was">${money(v.compare_at_price)}</s>` : ""}${save}`;
  };
  const optionHtml = (o) => {
    const cur = v[`option${o.i + 1}`];
    const id = `${base}-o${o.i}`;
    if (s.option_style === "dropdown")
      return `<label class="ps-spot__option"><span class="ps-spot__label">${esc(o.name)}</span><select class="ps-spot__select" data-o="${o.i}">${o.values
        .map((x) => `<option value="${esc(x)}"${x === cur ? " selected" : ""}>${esc(x)}${avail(o, x) ? "" : ` · ${esc(s.sold_out_label || "Sold out")}`}</option>`)
        .join("")}</select></label>`;
    const sw = s.option_style === "swatches" && /^colou?r$/i.test(o.name);
    return `<fieldset class="ps-spot__option"><legend class="ps-spot__label">${esc(o.name)}: <b>${esc(cur)}</b></legend><div class="ps-spot__values">${o.values
      .map((x) => {
        const c = sw && swatch(x);
        return `<label class="ps-spot__value${c ? " ps-spot__value--swatch" : ""}${avail(o, x) ? "" : " is-out"}"${c ? ` style="--sw:${c}" title="${esc(x)}"` : ""}><input type="radio" class="ps-visually-hidden" name="${id}" value="${esc(x)}" data-o="${o.i}"${x === cur ? " checked" : ""}><span>${c ? `<span class="ps-visually-hidden">${esc(x)}</span>` : esc(x)}</span></label>`;
      })
      .join("")}</div></fieldset>`;
  };
  const buyHtml = () => `<span>${esc(v.available ? s.button_label || "Add to cart" : s.sold_out_label || "Sold out")}</span>`;

  el.innerHTML = `<div class="ps-spot__card ps-spot--${s.card_style || "soft"} ps-spot--${s.image_side === "right" ? "right" : "left"} ps-spot--${s.image_ratio || "square"}${s.align === "top" ? " ps-spot--top" : ""}">
<div class="ps-spot__gallery"><div class="ps-spot__media">${images.length ? `<img class="ps-spot__image" src="${sized(images[0], 1000)}" alt="${esc(title)}" width="800" height="800">` : ""}${s.badge ? `<span class="ps-spot__badge">${esc(s.badge)}</span>` : ""}</div>${
    s.show_thumbs !== false && images.length > 1
      ? `<div class="ps-spot__thumbs">${images
          .slice(0, 6)
          .map((u, i) => `<button type="button" class="ps-spot__thumb${i ? "" : " is-on"}" data-img="${i}" aria-label="${esc(title)} ${i + 1}"${i ? "" : ' aria-current="true"'}><img src="${sized(u, 200)}" alt="" width="80" height="80" loading="lazy"></button>`)
          .join("")}</div>`
      : ""
  }</div>
<div class="ps-spot__info">${s.eyebrow ? `<p class="ps-spot__eyebrow">${esc(s.eyebrow)}</p>` : ""}<h2 class="ps-spot__title ps-heading">${esc(title)}</h2><p class="ps-spot__price" aria-live="polite">${priceHtml()}</p>${
    desc ? `<p class="ps-spot__desc ps-muted">${esc(desc.length > 220 ? `${desc.slice(0, 217).replace(/\s\S*$/, "")}…` : desc)}</p>` : ""
  }${
    highlights.length
      ? `<ul class="ps-spot__highlights">${highlights.map((x) => `<li class="ps-spot__highlight">${esc(x)}</li>`).join("")}</ul>`
      : ""
  }<div class="ps-spot__options"></div><div class="ps-spot__buy">${
    s.show_quantity !== false
      ? `<div class="ps-spot__qty"><button type="button" data-q="-1" aria-label="−1">−</button><input type="number" min="1" value="1" aria-label="Quantity" inputmode="numeric"><button type="button" data-q="1" aria-label="+1">+</button></div>`
      : ""
  }<button type="button" class="ps-spot__btn"></button></div><p class="ps-spot__status" role="status" aria-live="polite"></p>${
    s.details_label && url ? `<a class="ps-spot__link" href="${esc(url)}">${esc(s.details_label)}</a>` : ""
  }</div></div>`;

  const q = (x) => el.querySelector(x);
  const btn = q(".ps-spot__btn");
  const status = q(".ps-spot__status");
  const show = (i) => {
    const image = q(".ps-spot__image");
    if (image && images[i]) image.src = sized(images[i], 1000);
    el.querySelectorAll(".ps-spot__thumb").forEach((t, k) => {
      t.classList.toggle("is-on", k === i);
      t.toggleAttribute("aria-current", k === i);
    });
  };
  const paint = (focus) => {
    q(".ps-spot__options").innerHTML = opts.map(optionHtml).join("");
    q(".ps-spot__price").innerHTML = priceHtml();
    if (!btn.dataset.busy) {
      btn.innerHTML = buyHtml();
      btn.disabled = !v.available;
    }
    if (focus) q(focus)?.focus();
  };
  paint();

  el.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.o != null) {
      const i = Number(t.dataset.o);
      const want = opts.map((o) => (o.i === i ? t.value : v[`option${o.i + 1}`]));
      const match = (x, all) => opts.every((o, k) => (all || o.i === i ? x[`option${o.i + 1}`] === want[k] : true));
      v = p.variants.find((x) => match(x, true)) || p.variants.find((x) => match(x) && x.available) || p.variants.find((x) => match(x)) || v;
      const vi = images.indexOf(src(v.featured_image));
      if (vi >= 0) show(vi);
      status.textContent = "";
      paint(t.tagName === "SELECT" ? `select[data-o="${i}"]` : `input[data-o="${i}"]:checked`);
      use();
    } else if (t.type === "number") qty = Math.max(1, Math.round(Number(t.value) || 1));
  });
  el.addEventListener("click", async (e) => {
    const thumb = e.target.closest(".ps-spot__thumb");
    const step = e.target.closest("[data-q]");
    if (thumb) {
      show(Number(thumb.dataset.img));
      use();
    } else if (step) {
      qty = Math.max(1, qty + Number(step.dataset.q));
      q(".ps-spot__qty input").value = qty;
    } else if (e.target.closest(".ps-spot__btn") && v.available && !btn.dataset.busy) {
      btn.dataset.busy = 1;
      btn.disabled = true;
      btn.classList.add("is-busy");
      btn.innerHTML = `<span>${esc(s.adding_label || "Adding…")}</span>`;
      let ok = false;
      try {
        await PS.addToCart({ id: v.id, quantity: qty });
        ok = true;
        PS.track(data, "add_to_cart");
      } catch {}
      status.textContent = ok ? s.added_label || "Added to your cart" : s.error_label || "Couldn't add it. Please try again.";
      status.classList.toggle("is-error", !ok);
      btn.classList.remove("is-busy");
      btn.classList.toggle("is-added", ok);
      if (ok) btn.innerHTML = `<span>${esc(`${s.added_mark ?? "✓"} `.trimStart() + (s.added_label || "Added to your cart"))}</span>`;
      setTimeout(() => {
        delete btn.dataset.busy;
        btn.classList.remove("is-added");
        paint();
      }, ok ? 2200 : 0);
    }
  });
  el.addEventListener("keydown", (e) => {
    const thumb = e.target.closest(".ps-spot__thumb");
    if (!thumb || !/^Arrow(Left|Right)$/.test(e.key)) return;
    const all = [...el.querySelectorAll(".ps-spot__thumb")];
    const next = all[(all.indexOf(thumb) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    next.focus();
    show(Number(next.dataset.img));
    e.preventDefault();
  });
}
(W.PSQ = W.PSQ || []).push(["product-spotlight", (el, data, PS) => render(el, data, PS).catch((error) => console.error("[ELX Proven Section] product-spotlight failed", error))]);
})();
