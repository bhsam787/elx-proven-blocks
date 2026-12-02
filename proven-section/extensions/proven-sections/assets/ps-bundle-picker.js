(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["bundle-picker"]) return;
  loaded["bundle-picker"] = 1;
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

  function productForm() {
    if (window.PS?.productForm) return window.PS.productForm();
    const forms = [...document.querySelectorAll('form[action*="/cart/add"]')].filter((f) => f.querySelector('[name="id"]') && !f.closest(".ps"));
    return forms.find((f) => f.querySelector('[type="submit"], button:not([type]), [name="add"]')) || forms[0] || null;
  }

  /** The theme's quantity input: inside the form, or linked with form="…" (Dawn). */
  function quantityInputs(form) {
    const inputs = [...form.querySelectorAll('[name="quantity"]')];
    // getAttribute: form.id would return an <input name="id"> inside the form.
    const formId = form.getAttribute("id");
    if (formId) inputs.push(...document.querySelectorAll(`[name="quantity"][form="${CSS.escape(formId)}"]`));
    if (!inputs.length) {
      const hidden = document.createElement("input");
      hidden.type = "hidden";
      hidden.name = "quantity";
      hidden.dataset.psBundle = "1";
      form.appendChild(hidden);
      inputs.push(hidden);
    }
    return inputs;
  }

  function apply(root) {
    const checked = root.querySelector("input:checked");
    const form = productForm();
    if (!checked || !form) return;
    quantityInputs(form).forEach((input) => {
      input.value = checked.value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function reprice(root, price) {
    root.querySelectorAll(".ps-bundle__tier").forEach((tier) => {
      const qty = Number(tier.dataset.qty);
      const discount = Number(tier.dataset.discount);
      const full = price * qty;
      const total = Math.round((full * (100 - discount)) / 100);
      const set = (selector, value) => {
        const el = tier.querySelector(selector);
        if (el) el.textContent = money(value, root);
      };
      set("[data-ps-total]", total);
      set("[data-ps-full]", full);
      set("[data-ps-each]", Math.round(total / qty));
    });
  }

  function onVariant() {
    const id = window.PS?.variantId?.() || productForm()?.querySelector('[name="id"]')?.value;
    document.querySelectorAll("[data-ps-bundle]").forEach((root) => {
      let prices = {};
      try {
        prices = JSON.parse(root.querySelector("[data-ps-bundle-data]")?.textContent || "{}");
      } catch (error) {}
      if (id && prices[id]) reprice(root, prices[id]);
    });
  }

  function nearBuyButton(root) {
    const button = [...document.querySelectorAll('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]')].find(
      (el) => !el.closest(".ps"),
    );
    if (!button) return false;
    const a = root.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    return Math.abs(a.top - b.top) < 600 && Math.abs(a.left - b.left) < 700;
  }

  function matchQuantity(root) {
    const field = [...document.querySelectorAll('[name="quantity"]')].find((el) => !el.closest(".ps"));
    const qty = String(Number(field?.value) || 1);
    const match = [...root.querySelectorAll('input[type="radio"]')].find((input) => input.value === qty);
    if (match) match.checked = true;
  }

  function init() {
    document.querySelectorAll("[data-ps-bundle]").forEach((root) => {
      if (root.dataset.psReady) return;
      root.dataset.psReady = "1";
      // One radio group per block, even with several on a page.
      root.querySelectorAll('input[type="radio"]').forEach((input) => (input.name = `${root.id}-tier`));
      root.addEventListener("change", (event) => {
        if (event.target.matches('input[type="radio"]')) apply(root);
      });
      // Pre-selecting a bigger tier changes the quantity: only do that where
      // shoppers can see it, right by the buy button. Elsewhere the picker
      // starts at the tier matching the quantity already shown.
      if (nearBuyButton(root) || window.PS_PREVIEW_DATA) apply(root);
      else matchQuantity(root);
    });
    if (document.documentElement.dataset.psBundleBound) return;
    document.documentElement.dataset.psBundleBound = "1";
    document.addEventListener("change", (event) => {
      if (event.target.closest?.(".ps")) return;
      if (event.target.closest?.('form[action*="/cart/add"], variant-selects, variant-radios, [data-variant-picker]')) setTimeout(onVariant, 80);
    });
    document.addEventListener("variant:change", () => setTimeout(onVariant, 80));
    // Themes that only write ?variant= (history.replaceState).
    window.PS?.onVariant?.(() => setTimeout(onVariant, 80));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
