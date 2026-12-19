(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["free-shipping-bar"]) return;
  loaded["free-shipping-bar"] = 1;
  const roots = () => [...document.querySelectorAll("[data-ps-ship]")];
  const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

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

  /** The threshold is set in the store's currency; convert for other markets. */
  function threshold(root) {
    const rate = Number(window.Shopify?.currency?.rate || 1);
    return Math.round(Number(root.dataset.threshold || 0) * rate);
  }

  function update(root, total, currency) {
    if (currency) root.dataset.currency = currency;
    const goal = threshold(root);
    const left = Math.max(0, goal - total);
    const percent = goal > 0 ? Math.min(100, (total / goal) * 100) : 100;
    root.classList.toggle("is-unlocked", goal <= 0 || left === 0);
    root.classList.toggle("is-empty", total === 0);
    const fill = root.querySelector("[data-ps-ship-fill]");
    if (fill) fill.style.width = `${percent}%`;
    root.style.setProperty("--ps-p", String(Math.round(percent)));
    root.querySelector('[role="progressbar"]')?.setAttribute("aria-valuenow", String(Math.round(percent)));
    const message = root.querySelector(".ps-ship__msg--progress");
    const template = message?.dataset.template;
    if (message && template) {
      message.innerHTML = escape(template).replace("{amount}", `<strong data-ps-ship-amount>${escape(money(left, root))}</strong>`);
    }
  }

  let pending = null;
  function refresh() {
    if (window.PS_PREVIEW_DATA) return;
    clearTimeout(pending);
    pending = setTimeout(() => {
      fetch(`${window.Shopify?.routes?.root || "/"}cart.js`, { headers: { Accept: "application/json" } })
        .then((response) => response.json())
        .then((cart) => roots().forEach((root) => update(root, cart.total_price, cart.currency || root.dataset.currency)))
        .catch(() => {});
    }, 150);
  }

  function init() {
    roots().forEach((root) => {
      if (root.dataset.psReady) return;
      root.dataset.psReady = "1";
      // Editor preview only: show the moment the merchant picked under "Show:".
      const state = window.PS_PREVIEW_DATA && window.PS_PREVIEW_STATE;
      if (state === "reached") return update(root, threshold(root));
      if (state === "empty") return update(root, 0);
      // Markets: the Liquid amount is in the store currency; fix it up.
      if (Number(window.Shopify?.currency?.rate || 1) !== 1) refresh();
    });
  }

  // Themes announce cart changes in different ways: listen to the common
  // events, and watch the theme's own requests to the cart endpoints.
  ["cart:updated", "cart:update", "cart:refresh", "cart:change", "cart-drawer:open", "ajaxProduct:added"].forEach((name) =>
    document.addEventListener(name, refresh),
  );
  if (!window.__psShipFetch && window.fetch) {
    window.__psShipFetch = true;
    const original = window.fetch;
    window.fetch = function (...args) {
      const result = original.apply(this, args);
      const url = String(args[0]?.url || args[0] || "");
      if (/\/cart\/(add|change|update|clear)/.test(url)) result.then(refresh, () => {});
      return result;
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
