(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["announcement-bar"]) return;
  loaded["announcement-bar"] = 1;
  const inline = window.matchMedia("(min-width: 990px)");

  function setup(root) {
    if (root.dataset.psReady) return;
    root.dataset.psReady = "1";
    const messages = [...root.querySelectorAll("[data-ps-bar-msg]")];
    if (messages.length < 2) return;
    let index = 0;
    let timer = null;
    let paused = false;
    const seconds = Math.max(2, Number(root.dataset.interval || 4));
    const allShown = () => root.classList.contains("ps-bar--inline") && inline.matches;

    // Screen readers: announce a message only when the shopper asks for it (arrows), not every few seconds.
    const track = root.querySelector(".ps-bar__track");
    const show = (next, user) => {
      track?.setAttribute("aria-live", user ? "polite" : "off");
      index = (next + messages.length) % messages.length;
      messages.forEach((msg, i) => msg.classList.toggle("is-active", i === index));
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const start = () => {
      stop();
      if (paused || allShown()) return;
      timer = setInterval(() => show(index + 1), seconds * 1000);
    };

    root.querySelector("[data-ps-bar-prev]")?.addEventListener("click", () => {
      show(index - 1, true);
      start();
    });
    root.querySelector("[data-ps-bar-next]")?.addEventListener("click", () => {
      show(index + 1, true);
      start();
    });
    const pause = () => {
      paused = true;
      stop();
    };
    const resume = () => {
      paused = false;
      start();
    };
    root.addEventListener("mouseenter", pause);
    root.addEventListener("mouseleave", resume);
    root.addEventListener("focusin", pause);
    root.addEventListener("focusout", resume);
    inline.addEventListener?.("change", start);
    start();
  }

  function init() {
    document.querySelectorAll("[data-ps-bar]").forEach(setup);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
