(() => {
  const root = () => window.Shopify?.routes?.root || "/";
  const escape = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function money(cents, currency) {
    try {
      return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: "currency", currency }).format(cents / 100);
    } catch (error) {
      return (cents / 100).toFixed(2);
    }
  }

  /** Recommendations: sample data in previews, else the store's endpoint. */
  async function load(block) {
    const preview = window.PS_PREVIEW_DATA?.recommendations;
    if (preview) return preview;
    const url = `${root()}recommendations/products.json?product_id=${encodeURIComponent(block.dataset.productId)}&limit=${block.dataset.limit || 3}&intent=${block.dataset.intent || "related"}`;
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) return [];
    const data = await response.json();
    // Prices from this endpoint are in cents.
    return (data.products || []).map((product) => ({
      id: product.id,
      title: product.title,
      url: product.url,
      price: product.price,
      compare_at_price: product.compare_at_price,
      image: product.featured_image ? `${product.featured_image}${product.featured_image.includes("?") ? "&" : "?"}width=320` : "",
      variant_id: (product.variants || []).find((variant) => variant.available)?.id,
    }));
  }

  function card(block, item) {
    const currency = block.dataset.currency || "USD";
    const add = block.dataset.add || "Add";
    const button =
      block.dataset.showAdd === "true" && item.variant_id
        ? `<button type="button" class="ps-ctl__add" data-variant-id="${escape(item.variant_id)}" aria-label="${escape(add)}: ${escape(item.title)}"><span class="ps-ctl__plus" aria-hidden="true">+</span><span class="ps-ctl__add-text">${escape(add)}</span></button>`
        : "";
    const compare = item.compare_at_price > item.price ? `<s class="ps-muted">${escape(money(item.compare_at_price, currency))}</s>` : "";
    return `<li class="ps-ctl__item"><a class="ps-ctl__media" href="${escape(item.url)}" tabindex="-1" aria-hidden="true">${item.image ? `<img src="${escape(item.image)}" alt="" loading="lazy" width="160" height="160">` : ""}</a><span class="ps-ctl__info"><a class="ps-ctl__title" href="${escape(item.url)}">${escape(item.title)}</a><span class="ps-ctl__price"><strong>${escape(money(item.price, currency))}</strong>${compare}</span></span>${button}</li>`;
  }

  async function fill(block) {
    const list = block.querySelector("[data-ps-ctl-list]");
    try {
      const productId = Number(block.dataset.productId);
      const items = (await load(block)).filter((item) => Number(item.id) !== productId).slice(0, Number(block.dataset.limit || 3));
      if (!items.length) {
        block.hidden = true;
        return;
      }
      list.innerHTML = items.map((item) => card(block, item)).join("");
    } catch (error) {
      block.hidden = true;
    }
  }

  async function add(button) {
    const block = button.closest("[data-ps-ctl]");
    const status = block.querySelector(".ps-ctl__status");
    const label = button.querySelector(".ps-ctl__add-text");
    button.disabled = true;
    try {
      if (!window.PS_PREVIEW_DATA) {
        const response = await fetch(`${root()}cart/add.js`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ items: [{ id: Number(button.dataset.variantId), quantity: 1 }] }),
        });
        if (!response.ok) throw new Error("add failed");
      }
      button.classList.add("is-added");
      if (label) label.textContent = block.dataset.added || "Added";
      if (status) status.textContent = `${block.dataset.added || "Added"}`;
      document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
      document.documentElement.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
    } catch (error) {
      button.disabled = false;
    }
  }

  function init() {
    document.querySelectorAll("[data-ps-ctl]").forEach((block) => {
      if (block.dataset.psReady) return;
      block.dataset.psReady = "1";
      block.addEventListener("click", (event) => {
        const button = event.target.closest(".ps-ctl__add");
        if (button && !button.classList.contains("is-added")) add(button);
      });
      if (block.hasAttribute("data-fetch")) fill(block);
      else if (!block.querySelector(".ps-ctl__item")) block.hidden = true;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
