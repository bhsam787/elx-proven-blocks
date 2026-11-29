(() => {
  const DAY = 864e5;
  const lang = document.documentElement.lang || navigator.language || "en";
  const fmt = new Intl.DateTimeFormat(lang, { weekday: "short", month: "short", day: "numeric" });
  const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /** Moves `days` business days forward (every day counts with weekends on). */
  function addDays(date, days, weekends) {
    const next = new Date(date);
    let left = days;
    while (left > 0) {
      next.setTime(next.getTime() + DAY);
      const day = next.getDay();
      if (weekends || (day !== 0 && day !== 6)) left -= 1;
    }
    return next;
  }

  function nextWorkday(date, weekends) {
    const next = new Date(date);
    while (!weekends && (next.getDay() === 0 || next.getDay() === 6)) next.setTime(next.getTime() + DAY);
    return next;
  }

  function render(root) {
    const now = new Date();
    const cutoff = Number(root.dataset.cutoff || 14);
    const weekends = root.dataset.weekends === "true";
    const processing = Number(root.dataset.processing || 0);
    const min = Number(root.dataset.min || 2);
    const max = Math.max(min, Number(root.dataset.max || min));

    const cutoffToday = new Date(now);
    cutoffToday.setHours(cutoff, 0, 0, 0);
    const todayShips = (weekends || (now.getDay() !== 0 && now.getDay() !== 6)) && now < cutoffToday;
    let ship = todayShips ? new Date(now) : nextWorkday(addDays(now, 1, true), weekends);
    if (!todayShips) ship.setHours(cutoff, 0, 0, 0);
    ship = processing ? addDays(ship, processing, weekends) : ship;
    const first = addDays(ship, min, weekends);
    const last = addDays(ship, max, weekends);

    // Time left until the next dispatch cutoff.
    const deadline = todayShips ? cutoffToday : ship;
    const left = Math.max(0, deadline.getTime() - now.getTime());
    const hours = Math.floor(left / 36e5);
    const minutes = Math.floor((left % 36e5) / 6e4);
    const countdown = hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${hours}h ${minutes}m`;
    const range = min === max ? fmt.format(first) : `${fmt.format(first)} – ${fmt.format(last)}`;

    const text = root.querySelector("[data-ps-delivery-text]");
    const template = text?.dataset.template || "";
    if (text && template) {
      text.innerHTML = escape(template)
        .replace("{countdown}", `<strong>${countdown}</strong>`)
        .replace("{date}", `<strong>${escape(range)}</strong>`);
    }
    const set = (step, date) => {
      const el = root.querySelector(`[data-ps-step="${step}"]`);
      if (el) el.textContent = fmt.format(date);
    };
    set("ordered", now);
    set("shipped", ship);
    set("delivered", last);
  }

  function init() {
    document.querySelectorAll("[data-ps-delivery]").forEach((root) => {
      render(root);
      if (!root.dataset.psTicking) {
        root.dataset.psTicking = "1";
        setInterval(() => render(root), 30000);
      }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  // Theme editor: re-run when the merchant changes a setting.
  document.addEventListener("shopify:section:load", init);
  document.addEventListener("shopify:block:select", init);
})();
