// Why It's Loved: the "fold on phones" option. The section is a <details>;
// it starts closed on phones and is always open (not foldable) on wider screens.
(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["why-loved"]) return;
  loaded["why-loved"] = 1;
  const phone = window.matchMedia("(max-width: 749px)");

  function init(root = document) {
    root.querySelectorAll("[data-ps-why]").forEach((fold) => {
      const summary = fold.querySelector("summary");
      fold.open = !phone.matches;
      // Not a control on wide screens: keep it out of the tab order.
      if (phone.matches) summary.removeAttribute("tabindex");
      else summary.tabIndex = -1;
      if (fold.dataset.psReady) return;
      fold.dataset.psReady = "1";
      summary.addEventListener("click", (event) => {
        if (!phone.matches) event.preventDefault();
      });
    });
  }

  init();
  phone.addEventListener("change", () => init());
  document.addEventListener("shopify:section:load", (event) => init(event.target));
})();
