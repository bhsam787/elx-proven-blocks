(() => {
  const formatMoney = (cents, currency) => {
    try {
      return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: "currency", currency }).format(cents / 100);
    } catch {
      return (cents / 100).toFixed(2);
    }
  };

  /** The theme's own Add to cart button for this product. */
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

      // Previews show the bar in place.
      if (window.PS_PREVIEW_DATA || window.Shopify?.designMode) {
        root.classList.add("is-preview", "is-shown");
        bar.setAttribute("aria-hidden", "false");
        if (window.PS_PREVIEW_DATA) return;
      }

      // Two sticky bars would stack: when the theme brings its own (Horizon,
      // many paid themes), ours steps aside unless told to always show.
      const themeBar = [...document.querySelectorAll(THEME_BARS)].find((el) => !el.closest(".ps"));
      if (themeBar && root.dataset.themeBar !== "show" && !window.Shopify?.designMode) {
        root.hidden = true;
        return;
      }

      const target = mainButton();
      const update = () => {
        const id = currentVariantId(target?.form);
        const variant = variants.find((item) => item.id === id) || variants[0];
        if (!variant) return;
        const currency = root.dataset.currency || "USD";
        const price = root.querySelector("[data-ps-sticky-price]");
        const compare = root.querySelector("[data-ps-sticky-compare]");
        const label = root.querySelector("[data-ps-sticky-variant]");
        if (price) price.textContent = formatMoney(variant.price, currency);
        if (compare) {
          compare.hidden = !(variant.compare > variant.price);
          compare.textContent = formatMoney(variant.compare, currency);
        }
        if (label && variants.length > 1) label.textContent = variant.title;
        button.disabled = !variant.available;
        button.textContent = variant.available ? root.dataset.label : root.dataset.soldOut;
      };
      update();
      document.addEventListener("change", (event) => {
        if (event.target.closest?.('form[action*="/cart/add"], variant-selects, variant-picker, [data-variant-picker]')) setTimeout(update, 50);
      });
      document.addEventListener("variant:change", update);
      window.addEventListener("popstate", update);

      button.addEventListener("click", () => {
        const fresh = mainButton();
        if (fresh?.button && !fresh.button.disabled) fresh.button.click();
        else if (fresh?.form) fresh.form.requestSubmit ? fresh.form.requestSubmit() : fresh.form.submit();
      });

      if (window.Shopify?.designMode || !target?.button || !("IntersectionObserver" in window)) return;
      const show = (visible) => {
        root.classList.toggle("is-shown", visible);
        bar.setAttribute("aria-hidden", visible ? "false" : "true");
      };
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
