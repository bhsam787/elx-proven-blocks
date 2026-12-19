(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["stock-urgency"]) return;
  loaded["stock-urgency"] = 1;
  const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function variantId() {
    if (window.PS?.variantId) return window.PS.variantId();
    const url = new URL(window.location.href).searchParams.get("variant");
    const input = document.querySelector('form[action*="/cart/add"] [name="id"]');
    return (input && input.value) || url || null;
  }

  function update(root) {
    let data = {};
    try {
      data = JSON.parse(root.querySelector("[data-ps-stock-data]")?.textContent || "{}");
    } catch (error) {
      return;
    }
    const threshold = Number(root.dataset.threshold || 10);
    const id = variantId();
    let variant = id && data[id];
    // Editor preview "Show:": low stock, or plenty in stock (the generic line, or nothing).
    const state = window.PS_PREVIEW_DATA && window.PS_PREVIEW_STATE;
    if (state === "low") variant = { t: true, q: Math.max(1, Math.min(3, threshold)) };
    if (state === "plenty") variant = { t: true, q: threshold + 20 };
    if (!variant) return;
    const low = variant.t && variant.q > 0 && variant.q <= threshold;
    root.dataset.state = low ? "low" : root.dataset.fallback === "generic" ? "generic" : "hidden";
    // Preview of "plenty" with the nudge hidden: a note instead of a blank frame.
    if (state === "plenty" && root.dataset.state === "hidden") {
      root.dataset.state = "generic";
      const line = root.querySelector(".ps-stock__generic span");
      if (line) line.textContent = "(Hidden while stock isn't low. Pick a general line under “When stock is higher” to show one.)";
    }
    if (!low) return;
    const text = root.querySelector(".ps-stock__low");
    if (text?.dataset.template) {
      text.innerHTML = escape(text.dataset.template).split("{count}").join(`<strong data-ps-stock-count>${variant.q}</strong>`);
    }
    const bar = root.querySelector(".ps-stock__bar span");
    if (bar) bar.style.width = `${Math.min(100, Math.max(8, Math.round((variant.q / threshold) * 100)))}%`;
  }

  const updateAll = () => document.querySelectorAll("[data-ps-stock]").forEach(update);
  // Themes update the variant input right after the picker changes.
  const later = () => setTimeout(updateAll, 80);

  function init() {
    updateAll();
    if (document.documentElement.dataset.psStockBound) return;
    document.documentElement.dataset.psStockBound = "1";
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
