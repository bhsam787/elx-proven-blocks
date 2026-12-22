(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["promo-banner"]) return;
  loaded["promo-banner"] = 1;
  /** "2026-12-31 23:59" in the shopper's local time (h:min when no time is given). */
  function when(text, h, min) {
    const match = (text || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return match ? new Date(+match[1], match[2] - 1, +match[3], +(match[4] ?? h), +(match[5] ?? min), 0) : null;
  }
  const deadline = (root) => when(root.dataset.end, 23, 59);

  /** Optional start date: hidden until then on the store (shown in the theme editor and app preview). */
  function gate(root) {
    const start = when(root.dataset.start, 0, 0);
    if (window.PS_PREVIEW_DATA && window.PS_PREVIEW_STATE === "before") {
      const note = document.createElement("p");
      note.className = "ps-promo__text";
      note.textContent = start ? `(Hidden until ${root.dataset.start.trim()}. Shoppers see nothing before the sale starts.)` : "(Shown right away. Add a start date to hide it until the sale starts.)";
      root.querySelector(".ps-promo__box")?.replaceChildren(note);
      root.hidden = false;
      return false;
    }
    const wait = start ? start - Date.now() : 0;
    if (wait > 0 && !window.PS_PREVIEW_DATA && !window.Shopify?.designMode) {
      if (wait < 2147483647) setTimeout(() => (root.hidden = false), wait);
    } else root.hidden = false;
    return true;
  }

  /** "2d 4h", "4h 12m" or "12m 05s": short and calm. */
  function format(ms, root) {
    const [ud = "d", uh = "h", um = "m", us = "s"] = (root.dataset.u || "d h m s").trim().split(/\s+/);
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d) return `${d}${ud} ${h}${uh}`;
    if (h) return `${h}${uh} ${m}${um}`;
    return `${m}${um} ${String(s % 60).padStart(2, "0")}${us}`;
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
      timer.querySelector("strong").textContent = format(left, root);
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
      if (!gate(root)) return;
      bindCopy(root);
      startTimer(root);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  // Theme editor: re-run when the merchant adds or changes the block.
  document.addEventListener("shopify:section:load", init);
})();
