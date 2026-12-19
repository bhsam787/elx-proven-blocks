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
    if (root.classList.contains("ps-bar--ticker")) return ticker(root, messages);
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
    // "Side by side" only while every message fits on one line; otherwise rotate them.
    const wantsInline = root.classList.contains("ps-bar--inline");
    let frame = 0;
    const fit = () => {
      if (!wantsInline || !track) return start();
      root.classList.replace("ps-bar--rotate", "ps-bar--inline");
      if (inline.matches && track.scrollWidth > track.clientWidth + 1) root.classList.replace("ps-bar--inline", "ps-bar--rotate");
      start();
    };
    if (window.ResizeObserver && wantsInline) new ResizeObserver(() => cancelAnimationFrame(frame) || (frame = requestAnimationFrame(fit))).observe(root);
    inline.addEventListener?.("change", fit);
    fit();
  }

  // "Scrolling ticker" look: every message in one endless row (mode and arrows don't apply).
  // Copies fill at least one bar width, then the whole set is doubled so a -50% scroll loops seamlessly.
  function ticker(root, messages) {
    const track = root.querySelector(".ps-bar__track");
    if (!track || !messages.length) return;
    const reps = Math.min(12, Math.max(1, Math.ceil((root.clientWidth || 1200) / (track.scrollWidth || 1))));
    for (let i = 1; i < reps * 2; i++) {
      messages.forEach((msg) => {
        const copy = msg.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        copy.querySelectorAll("a").forEach((a) => (a.tabIndex = -1));
        track.append(copy);
      });
    }
    const seconds = Math.max(2, Number(root.dataset.interval || 4));
    root.style.setProperty("--ps-tk", `${Math.round(track.scrollWidth / 2 / (200 / seconds))}s`);
    root.classList.add("is-tk");
  }

  function init() {
    document.querySelectorAll("[data-ps-bar]").forEach(setup);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
