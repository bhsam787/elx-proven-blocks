(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["details-accordion"]) return;
  loaded["details-accordion"] = 1;
  // "One row open at a time": opening a row closes its siblings.
  function init() {
    document.querySelectorAll("[data-ps-acc][data-single]").forEach((root) => {
      if (root.dataset.psReady) return;
      root.dataset.psReady = "1";
      root.addEventListener(
        "toggle",
        (event) => {
          const row = event.target;
          if (!(row instanceof HTMLDetailsElement) || !row.open) return;
          root.querySelectorAll("details[open]").forEach((other) => {
            if (other !== row) other.open = false;
          });
        },
        true,
      );
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
