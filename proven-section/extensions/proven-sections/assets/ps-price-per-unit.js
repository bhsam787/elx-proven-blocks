(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["price-per-unit"]) return;
  loaded["price-per-unit"] = 1;
  const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function variantId(root) {
    const form = root.closest("section, .shopify-section")?.querySelector('form[action*="/cart/add"] [name="id"]');
    const input = form || document.querySelector('form[action*="/cart/add"] [name="id"]');
    return (input && input.value) || new URL(window.location.href).searchParams.get("variant");
  }

  /** Variants as [{ id, each, money, title }]: each is the unit price in cents
   *  (0 when the variant has no count), money the same formatted by the shop. */
  function variantsOf(root) {
    let data = {};
    try {
      data = JSON.parse(root.querySelector("[data-ps-ppu-data]")?.textContent || "{}");
    } catch (error) {
      return [];
    }
    return Object.entries(data)
      .filter(([, value]) => Array.isArray(value))
      .map(([id, [each, money, title]]) => ({ id, each, money, title }));
  }

  function renderSizes(root, variants, currentId) {
    const list = root.querySelector("[data-ps-ppu-sizes]");
    if (!list) return;
    // Only worth showing when the options really differ in unit price.
    const priced = variants.filter((v) => v.each > 0);
    const distinct = new Set(priced.map((v) => v.each)).size;
    list.hidden = priced.length < 2 || distinct < 2;
    if (list.hidden) return;
    const best = Math.min(...priced.map((v) => v.each));
    const unit = escape(list.dataset.unit || "");
    const format = escape(list.dataset.f || "{price} / {unit}");
    const label = list.dataset.best ? `<span class="ps-ppu__best">${escape(list.dataset.best)}</span>` : "";
    list.innerHTML = priced
      .map(
        (v) =>
          `<li${v.id === String(currentId) ? ' class="is-current" aria-current="true"' : ""}><span>${escape(v.title)}</span>${v.each === best ? label : ""}<span class="ps-ppu__each">${format.replace("{price}", escape(v.money)).replace("{unit}", unit)}</span></li>`,
      )
      .join("");
  }

  function update(root) {
    const variants = variantsOf(root);
    if (!variants.length) return;
    const id = variantId(root);
    const variant = variants.find((v) => v.id === String(id));
    renderSizes(root, variants, id);
    if (!variant) return;
    root.hidden = !(variant.each > 0);
    if (root.hidden) return;
    const line = root.querySelector("[data-template]");
    const text = root.querySelector(".ps-ppu__text");
    if (!line || !text) return;
    text.innerHTML = escape(line.dataset.template).replace("{price}", `<strong data-ps-ppu-price>${escape(variant.money)}</strong>`);
  }

  const updateAll = () => document.querySelectorAll("[data-ps-ppu]").forEach(update);
  const later = () => setTimeout(updateAll, 80);

  function init() {
    updateAll();
    if (document.documentElement.dataset.psPpuBound) return;
    document.documentElement.dataset.psPpuBound = "1";
    document.addEventListener("change", (event) => {
      if (event.target.closest?.('form[action*="/cart/add"], variant-selects, variant-radios, variant-picker, [data-variant-picker]')) later();
    });
    document.addEventListener("variant:change", later);
    document.addEventListener("variant:update", later);
    window.addEventListener("popstate", later);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
