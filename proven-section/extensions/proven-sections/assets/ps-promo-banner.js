(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["promo-banner"]) return;
  loaded["promo-banner"] = 1;
  /** "2026-12-31 23:59" in the shopper's local time. */
  function deadline(root) {
    const match = (root.dataset.end || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (!match) return null;
    const [, y, m, d, h = "23", min = "59"] = match;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(h), Number(min), 0);
  }

  /** "2d 4h", "4h 12m" or "12m 05s": short and calm. */
  function format(ms) {
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  }

  /** Updates the countdown; false once the sale is over. */
  function tick(root, end) {
    const timer = root.querySelector(".ps-promo__timer");
    const left = end.getTime() - Date.now();
    if (left <= 0) {
      if (timer) timer.hidden = true;
      // Past the end date the banner hides itself (not in the theme editor).
      if (root.dataset.hide === "true" && !window.Shopify?.designMode) root.hidden = true;
      return false;
    }
    if (timer) {
      timer.querySelector("strong").textContent = format(left);
      timer.hidden = false;
    }
    return true;
  }

  function startTimer(root) {
    const end = deadline(root);
    if (!end || tick(root, end) === false) return;
    const id = setInterval(() => {
      if (!document.body.contains(root) || tick(root, end) === false) clearInterval(id);
    }, 1000);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Older browsers and non-secure pages: copy through a hidden field.
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.appendChild(field);
      field.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      field.remove();
      return ok;
    }
  }

  function bindCopy(root) {
    const button = root.querySelector("[data-ps-copy]");
    if (!button) return;
    const label = button.querySelector(".ps-promo__cp");
    const status = root.querySelector("[aria-live]");
    const idle = label ? label.textContent : "";
    let reset;
    button.addEventListener("click", async () => {
      const code = button.dataset.psCopy;
      if (!(await copy(code))) {
        // Clipboard blocked: select the code so the shopper can copy it.
        const range = document.createRange();
        range.selectNodeContents(button.querySelector("b"));
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        return;
      }
      const done = button.dataset.done || idle;
      button.classList.add("is-copied");
      if (label) label.textContent = done;
      if (status) status.textContent = `${code}: ${done}`;
      clearTimeout(reset);
      reset = setTimeout(() => {
        button.classList.remove("is-copied");
        if (label) label.textContent = idle;
        if (status) status.textContent = "";
      }, 2200);
    });
  }

  function init() {
    document.querySelectorAll("[data-ps-promo]").forEach((root) => {
      if (root.dataset.psReady) return;
      root.dataset.psReady = "1";
      bindCopy(root);
      startTimer(root);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  // Theme editor: re-run when the merchant adds or changes the block.
  document.addEventListener("shopify:section:load", init);
})();
