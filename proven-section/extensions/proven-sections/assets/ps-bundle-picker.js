(() => {
  function money(cents, currency) {
    const amount = cents / 100;
    try {
      return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: "currency", currency }).format(amount);
    } catch (error) {
      return amount.toFixed(2);
    }
  }

  function productForm() {
    const forms = [...document.querySelectorAll('form[action*="/cart/add"]')];
    return forms.find((form) => form.querySelector('[name="id"]') && !form.closest(".ps")) || forms[0] || null;
  }

  /** The theme's quantity input: inside the form, or linked with form="…" (Dawn). */
  function quantityInputs(form) {
    const inputs = [...form.querySelectorAll('[name="quantity"]')];
    if (form.id) inputs.push(...document.querySelectorAll(`[name="quantity"][form="${CSS.escape(form.id)}"]`));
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
    const currency = root.dataset.currency || "USD";
    root.querySelectorAll(".ps-bundle__tier").forEach((tier) => {
      const qty = Number(tier.dataset.qty);
      const discount = Number(tier.dataset.discount);
      const full = price * qty;
      const total = Math.round((full * (100 - discount)) / 100);
      const set = (selector, value) => {
        const el = tier.querySelector(selector);
        if (el) el.textContent = money(value, currency);
      };
      set("[data-ps-total]", total);
      set("[data-ps-full]", full);
      set("[data-ps-each]", Math.round(total / qty));
    });
  }

  function onVariant() {
    const id = productForm()?.querySelector('[name="id"]')?.value;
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
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
