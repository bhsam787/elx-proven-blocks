(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["sale-countdown"]) return;
  loaded["sale-countdown"] = 1;
  const pad = (n) => String(n).padStart(2, "0");

  /** "2026-12-31 23:59" in the shopper's local time (h:m when no time is given). */
  function when(text, h, m) {
    const match = (text || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4] ?? h), Number(match[5] ?? m), 0) : null;
  }

  /** "2026-12-31 23:59" in the shopper's time, or the next midnight. */
  function deadline(root) {
    if (root.dataset.mode === "midnight") {
      const end = new Date();
      end.setHours(24, 0, 0, 0);
      return end;
    }
    const end = when(root.dataset.end, 23, 59);
    // Admin previews always show a running timer (a past or missing date would show nothing).
    if (window.PS_PREVIEW_DATA && !(end > Date.now())) {
      root.psDemoEnd = root.psDemoEnd || new Date(Date.now() + ((2 * 24 + 7) * 60 + 42) * 60000);
      return root.psDemoEnd;
    }
    return end;
  }

  function tick(root) {
    const msg = root.querySelector("[data-ps-count-msg]");
    // Optional start date: nothing shows before it (the theme editor still shows the section).
    const start = when(root.dataset.start, 0, 0);
    if (window.PS_PREVIEW_DATA && window.PS_PREVIEW_STATE === "before") {
      root.classList.add("is-ended");
      root.hidden = false;
      if (msg) msg.textContent = start ? `(Hidden until ${root.dataset.start.trim()}. Shoppers see nothing before the start.)` : "(Shown right away. Add a start date to hide it until the sale starts.)";
      return false;
    }
    // (The block starts hidden when a start date is set; it shows once that has passed.)
    if (start > Date.now() && !window.PS_PREVIEW_DATA && !window.Shopify?.designMode) return true;
    if (root.dataset.start !== undefined && !root.psOn) root.hidden = !(root.psOn = true);
    const end = deadline(root);
    if (!end) {
      // No valid end date: nothing to count down to (the theme editor shows the timer at zero).
      if (!window.Shopify?.designMode) root.hidden = true;
      return false;
    }
    const left = Math.max(0, end.getTime() - Date.now());
    // Editor preview "Show:": the moment after the sale ends.
    const after = window.PS_PREVIEW_DATA && window.PS_PREVIEW_STATE === "ended";
    if (left === 0 || after) {
      const ended = root.dataset.ended || (after ? "(Hidden after the sale ends. Add an “after it ends” text to show one.)" : "");
      if (!ended) {
        root.hidden = true;
        return false;
      }
      root.classList.add("is-ended");
      if (msg) msg.textContent = ended;
      return false;
    }
    const s = Math.floor(left / 1000);
    const parts = { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
    root.querySelectorAll("[data-u]").forEach((el) => {
      el.textContent = pad(parts[el.dataset.u]);
    });
    // Under a day left: the days box steps aside.
    const days = root.querySelector('[data-u="d"]')?.parentElement;
    if (days) days.hidden = parts.d === 0;
    const inline = root.querySelector("[data-ps-count-inline]");
    if (inline) {
      const hours = parts.d * 24 + parts.h;
      const [ud = "d", uh = "h", um = "m"] = (root.dataset.units ?? "d h m").trim().split(/\s+/);
      inline.textContent = parts.d > 1
        ? `${parts.d}${ud} ${pad(parts.h)}${uh} ${pad(parts.m)}${um}`
        : `${pad(hours)}:${pad(parts.m)}${root.dataset.seconds === "true" ? `:${pad(parts.s)}` : ""}`;
    }
    // Screen readers get a calm, minute-level label (not every tick).
    const label = root.querySelector("[data-ps-count-label]");
    const text = `Ends in ${parts.d ? `${parts.d} days, ` : ""}${parts.h} hours and ${parts.m} minutes`;
    if (label && label.textContent !== text) label.textContent = text;
    return true;
  }

  function init() {
    document.querySelectorAll("[data-ps-count]").forEach((root) => {
      if (root.dataset.psReady) return;
      root.dataset.psReady = "1";
      // Custom sign between the timer boxes (Tiles look).
      if (root.dataset.sep !== undefined) root.querySelectorAll(".ps-count__unit").forEach((u) => (u.dataset.sep = root.dataset.sep));
      if (tick(root) === false) return;
      const timer = setInterval(() => {
        if (!document.body.contains(root) || tick(root) === false) clearInterval(timer);
      }, 1000);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
