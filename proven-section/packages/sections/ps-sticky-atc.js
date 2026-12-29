/* Sticky add to cart: a bar with the selected variant that shows once the theme's own button has
   scrolled away. Its button presses the theme's. */
(() => {
  /** The theme's own sticky bar: ours steps aside. */
  const THEME_BARS =
    "sticky-add-to-cart, .sticky-add-to-cart, sticky-atc, .sticky-atc, .product-sticky-atc, .product__sticky, [data-sticky-atc], .sticky-cart, .sticky-cart-bar, .product-sticky-form";

  function mainButton() {
    const forms = [...document.querySelectorAll('form[action*="/cart/add"]')].filter((form) => !form.closest(".ps"));
    for (const form of forms) {
      const button = form.querySelector('[type="submit"], [name="add"]');
      if (button && button.offsetParent !== null) return { form, button };
    }
    const form = forms[0];
    return form ? { form, button: form.querySelector('[type="submit"], [name="add"]') } : null;
  }

  const variantIdOf = (form) => Number(form?.querySelector('[name="id"]')?.value || new URLSearchParams(location.search).get("variant") || 0);

  /** A transformed / filtered / contained ancestor (or a size container) would trap position: fixed. */
  function trapped(node) {
    for (let el = node.parentElement; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (
        cs.transform !== "none" || cs.filter !== "none" || cs.perspective !== "none" || (cs.backdropFilter || "none") !== "none" ||
        /paint|layout|strict|content/.test(cs.contain) || /transform|filter|perspective/.test(cs.willChange) || (cs.containerType || "normal") !== "normal"
      )
        return true;
    }
    return false;
  }

  const reduced = (variant) => variant.compare_at_price > variant.price;

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const bar = el.querySelector(".ps-sticky__bar");
    // Only for product pages.
    if (!bar) return el.remove();
    const button = el.querySelector("[data-ps-sticky-btn]");
    const variants = ctx.product.variants;
    const inPlace = PS.preview || ctx.design;

    // Previews and the theme editor show the bar in place (it still works).
    if (inPlace) {
      el.classList.add("is-preview", "is-shown");
      bar.setAttribute("aria-hidden", "false");
    } else {
      // Two sticky bars would stack: when the theme brings its own (Horizon,
      // many paid themes), ours steps aside unless told to always show.
      if (s.theme_bar !== "show" && [...document.querySelectorAll(THEME_BARS)].some((node) => !node.closest(".ps"))) {
        el.hidden = true;
        return;
      }
      if (trapped(el)) document.body.appendChild(el);
    }

    const target = mainButton();
    let watch = () => {};
    const update = () => {
      // Some themes replace their button after a variant change (they fetch it first).
      setTimeout(() => watch(), 1200);
      const id = variantIdOf(mainButton()?.form || target?.form);
      const variant = variants.find((item) => item.id === id) || variants[0];
      if (!variant) return;
      const now = el.querySelector("[data-ps-sticky-price]");
      if (now) now.textContent = PS.money(variant.price, ctx);
      const compare = el.querySelector("[data-ps-sticky-compare]");
      if (compare) {
        compare.hidden = !reduced(variant);
        compare.textContent = PS.money(variant.compare_at_price, ctx);
      }
      if (variants.length > 1) el.querySelector("[data-ps-sticky-variant]").textContent = variant.title;
      button.disabled = !variant.available;
      button.textContent = (variant.available ? s.button_label : s.sold_out_label) ?? "";
    };
    PS.onVariantChange(update);
    // The browser may have restored another choice than the one the page was printed with.
    const now = variantIdOf(target?.form);
    if (now && now !== ctx.product.variant) update();

    // add_to_cart is counted when an add follows a click on our button.
    let clicked = 0;
    PS.onAddToCart(() => {
      if (Date.now() - clicked < 8000) PS.track(data, "add_to_cart");
      clicked = 0;
    });
    button.addEventListener("click", () => {
      clicked = Date.now();
      // The press shows first: the theme's own work on this click can be heavy.
      requestAnimationFrame(() => setTimeout(() => {
        const fresh = mainButton();
        if (fresh?.button && !fresh.button.disabled) fresh.button.click();
        else if (fresh?.form) fresh.form.requestSubmit ? fresh.form.requestSubmit() : fresh.form.submit();
      }));
    });

    if (inPlace || !target?.button || !window.IntersectionObserver) return;
    const show = (visible) => {
      el.classList.toggle("is-shown", visible);
      bar.setAttribute("aria-hidden", visible ? "false" : "true");
      button.tabIndex = visible ? 0 : -1;
    };
    show(false);
    // Shown only once the real button has scrolled up out of view.
    let watched;
    const io = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      show(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    watch = () => {
      const next = mainButton()?.button;
      if (watched?.isConnected || !next) return;
      io.disconnect();
      io.observe((watched = next));
    };
    watch();
  }

  (window.PSQ = window.PSQ || []).push([
    "sticky-atc",
    {
      cls: ({ s }, PS) => `ps-sticky ps-sticky--desk-${s.desktop_position} ps-sticky--${PS.or(s.look, "classic")}${s.button_arrow === false ? " ps-sticky--noarr" : ""}${s.show_price === false ? " ps-sticky--noprice" : ""}`,
      style: ({ s }, PS) => PS.style({ ...s, margin_top: null, margin_bottom: null }),
      attrs: ({ s }, PS) => ({ "data-theme-bar": PS.or(s.theme_bar, "auto"), "data-sold-out": s.sold_out_label ?? "", "data-label": s.button_label ?? "" }),
      html({ s, ctx }, PS) {
        const product = ctx.product;
        if (!product) return "";
        const variant = product.variants.find((item) => item.id === product.variant) || {};
        const compare = PS.has(variant.compare_at_price) ? PS.esc(PS.money(variant.compare_at_price, ctx)) : "";
        return `<div class="ps-sticky__bar ps-surface${s.show_border ? " ps-surface--bordered" : ""}" role="region" aria-label="${PS.esc(product.title)}" aria-hidden="true">
          ${s.show_image && ctx.thumb ? `<img class="ps-sticky__img" src="${PS.esc(ctx.thumb)}" width="44" height="44" alt="" loading="lazy">` : ""}
          <span class="ps-sticky__info">
            ${s.show_title === false ? "" : `<span class="ps-sticky__title">${PS.esc(product.title)}</span>`}
            <span class="ps-sticky__price">
              ${s.show_price === false ? "" : `<strong data-ps-sticky-price>${PS.esc(PS.money(variant.price, ctx))}</strong>`}
              ${s.show_compare && s.show_price !== false ? `<s class="ps-muted" data-ps-sticky-compare${reduced(variant) ? "" : " hidden"}>${compare}</s>` : ""}
              <small class="ps-muted" data-ps-sticky-variant>${ctx.only_default ? "" : PS.esc(variant.title)}</small>
            </span>
          </span>
          <button type="button" class="ps-sticky__btn" data-ps-sticky-btn${variant.available ? "" : " disabled"}>${(variant.available ? s.button_label : s.sold_out_label) ?? ""}</button>
        </div>`;
      },
      mount,
    },
  ]);
})();
