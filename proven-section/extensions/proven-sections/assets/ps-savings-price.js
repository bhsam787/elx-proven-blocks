(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["savings-price"]) return;
  loaded["savings-price"] = 1;
  const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /** The shop's money format (PS.money), as Liquid's money filter shows it. Other market currencies: Intl. */
  function money(cents, root) {
    const currency = root.dataset.currency || "USD";
    const rate = Number(window.Shopify?.currency?.rate || 1);
    const ctx = { currency, money_format: rate === 1 ? root.dataset.money : "" };
    if (window.PS?.money) return window.PS.money(cents, ctx);
    try {
      return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: "currency", currency }).format(cents / 100);
    } catch (error) {
      return (cents / 100).toFixed(2);
    }
  }

  function variantId() {
    if (window.PS?.variantId) return window.PS.variantId();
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
      .replace("{amount}", `<strong data-ps-save-amount>${escape(saving % 100 ? money(saving, root) : money(saving, root).replace(/[.,]0{2}(?!\d)/, ""))}</strong>`)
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
    // Themes that only write ?variant= (history.replaceState).
    window.PS?.onVariant?.(later);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
