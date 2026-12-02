(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["feature-callouts"]) return;
  loaded["feature-callouts"] = 1;
  function setup(root) {
    if (root.dataset.psReady) return;
    root.dataset.psReady = "1";
    const spots = [...root.querySelectorAll("[data-ps-spot]")];
    const items = [...root.querySelectorAll("[data-ps-item]")];
    const select = (index) => {
      spots.forEach((spot, i) => {
        const open = i === index;
        spot.classList.toggle("is-open", open);
        spot.querySelector("[data-ps-dot]")?.setAttribute("aria-expanded", String(open));
      });
      items.forEach((item, i) => item.classList.toggle("is-active", i === index));
    };
    spots.forEach((spot, i) => {
      const dot = spot.querySelector("[data-ps-dot]");
      dot?.addEventListener("click", (event) => {
        event.stopPropagation();
        // With a mouse, hovering already opened it: a click keeps it open.
        const hover = window.matchMedia("(hover: hover)").matches;
        select(!hover && spot.classList.contains("is-open") ? -1 : i);
      });
      spot.addEventListener("mouseenter", () => window.matchMedia("(hover: hover)").matches && select(i));
    });
    items.forEach((item, i) => item.addEventListener("mouseenter", () => select(i)));
    root.addEventListener("keydown", (event) => event.key === "Escape" && select(-1));
    document.addEventListener("click", (event) => !root.contains(event.target) && select(-1));
  }

  function init() {
    document.querySelectorAll("[data-ps-callouts]").forEach(setup);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
