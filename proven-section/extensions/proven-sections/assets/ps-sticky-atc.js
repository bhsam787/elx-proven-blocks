(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["sticky-atc"]) return;
  loaded["sticky-atc"] = 1;
  const PS = () => window.PS || {};
  /** The shop's money format (same as the theme's prices), Intl as a fallback. */
  const formatMoney = (cents, format) => {
    if (PS().money) return PS().money(cents, { money_format: format, currency: window.Shopify?.currency?.active });
    try {
      return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: "currency", currency: window.Shopify?.currency?.active || "USD" }).format(cents / 100);
    } catch {
      return (cents / 100).toFixed(2);
    }
  };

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

  function currentVariantId(form) {
    const field = form?.querySelector('[name="id"]');
    const fromUrl = new URLSearchParams(location.search).get("variant");
    return Number(field?.value || fromUrl || 0);
  }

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

  function init() {
    document.querySelectorAll("[data-ps-sticky]").forEach((root) => {
      if (root.dataset.psReady) return;
      root.dataset.psReady = "1";
      const bar = root.querySelector(".ps-sticky__bar");
      const button = root.querySelector("[data-ps-sticky-btn]");
      let variants = [];
      try {
        variants = JSON.parse(root.querySelector("[data-ps-sticky-variants]")?.textContent || "[]");
      } catch {
        variants = [];
      }
      const preview = !!(window.PS_PREVIEW_DATA || window.Shopify?.designMode);

      // Previews and the theme editor show the bar in place (it still works).
      if (preview) {
        root.classList.add("is-preview", "is-shown");
        bar.setAttribute("aria-hidden", "false");
      } else {
        // Two sticky bars would stack: when the theme brings its own (Horizon,
        // many paid themes), ours steps aside unless told to always show.
        const themeBar = [...document.querySelectorAll(THEME_BARS)].find((el) => !el.closest(".ps"));
        if (themeBar && root.dataset.themeBar !== "show") {
          root.hidden = true;
          return;
        }
        if (trapped(root)) document.body.appendChild(root);
      }

      const target = mainButton();
      const update = () => {
        const id = currentVariantId(mainButton()?.form || target?.form);
        const variant = variants.find((item) => item.id === id) || variants[0];
        if (!variant) {
          // No variant data: mirror the theme's own button.
          const theme = mainButton()?.button;
          if (theme) {
            button.disabled = theme.disabled;
            button.textContent = theme.disabled ? root.dataset.soldOut : root.dataset.label;
          }
          return;
        }
        const price = root.querySelector("[data-ps-sticky-price]");
        const compare = root.querySelector("[data-ps-sticky-compare]");
        const label = root.querySelector("[data-ps-sticky-variant]");
        if (price) price.textContent = formatMoney(variant.price, root.dataset.money);
        if (compare) {
          compare.hidden = !(variant.compare > variant.price);
          compare.textContent = formatMoney(variant.compare, root.dataset.money);
        }
        if (label && variants.length > 1) label.textContent = variant.title;
        button.disabled = !variant.available;
        button.textContent = variant.available ? root.dataset.label : root.dataset.soldOut;
      };
      if (PS().onVariant) PS().onVariant(update);
      else {
        document.addEventListener("change", (event) => {
          if (event.target.closest?.('form[action*="/cart/add"], variant-selects, variant-picker, [data-variant-picker]')) setTimeout(update, 50);
        });
        document.addEventListener("variant:change", update);
        window.addEventListener("popstate", update);
      }

      // add_to_cart is counted when an add follows a click on our button.
      let clicked = 0;
      PS().onAddToCart?.(() => {
        if (Date.now() - clicked < 8000) PS().track?.({ code: root.dataset.psWidget, type: "sticky-atc" }, "add_to_cart");
        clicked = 0;
      });
      button.addEventListener("click", () => {
        const fresh = mainButton();
        clicked = Date.now();
        if (fresh?.button && !fresh.button.disabled) fresh.button.click();
        else if (fresh?.form) fresh.form.requestSubmit ? fresh.form.requestSubmit() : fresh.form.submit();
      });

      if (preview || !target?.button || !("IntersectionObserver" in window)) return;
      const show = (visible) => {
        root.classList.toggle("is-shown", visible);
        bar.setAttribute("aria-hidden", visible ? "false" : "true");
        button.tabIndex = visible ? 0 : -1;
      };
      show(false);
      // Shown only once the real button has scrolled up out of view.
      new IntersectionObserver(
        ([entry]) => show(!entry.isIntersecting && entry.boundingClientRect.top < 0),
        { threshold: 0 },
      ).observe(target.button);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
