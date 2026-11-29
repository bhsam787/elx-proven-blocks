(() => {
  const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function money(cents, currency) {
    const amount = cents / 100;
    try {
      return new Intl.NumberFormat(document.documentElement.lang || undefined, {
        style: "currency",
        currency,
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      }).format(amount);
    } catch (error) {
      return amount.toFixed(2);
    }
  }

  function variantId() {
    const input = document.querySelector('form[action*="/cart/add"] [name="id"]');
    return (input && input.value) || new URL(window.location.href).searchParams.get("variant");
  }

  function update(root) {
    let data = {};
    try {
      data = JSON.parse(root.querySelector("[data-ps-save-data]")?.textContent || "{}");
    } catch (error) {
      return;
    }
    const variant = data[variantId()];
    if (!variant) return;
    const saving = variant.c - variant.p;
    root.hidden = !(saving > 0);
    if (saving <= 0) return;
    const badge = root.querySelector("[data-template]");
    const text = root.querySelector(".ps-save__text");
    if (!badge || !text) return;
    const percent = Math.round((saving / variant.c) * 100);
    text.innerHTML = escape(badge.dataset.template)
      .replace("{amount}", `<strong data-ps-save-amount>${escape(money(saving, root.dataset.currency || "USD"))}</strong>`)
      .replace("{percent}", `<strong data-ps-save-percent>${percent}%</strong>`);
  }

  const updateAll = () => document.querySelectorAll("[data-ps-save]").forEach(update);
  const later = () => setTimeout(updateAll, 80);

  function init() {
    updateAll();
    if (document.documentElement.dataset.psSaveBound) return;
    document.documentElement.dataset.psSaveBound = "1";
    document.addEventListener("change", (event) => {
      if (event.target.closest?.('form[action*="/cart/add"], variant-selects, variant-radios, [data-variant-picker]')) later();
    });
    document.addEventListener("variant:change", later);
    window.addEventListener("popstate", later);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
