(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["delivery-promise"]) return;
  loaded["delivery-promise"] = 1;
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

  /** The store's wall-clock time (its time zone) as a local Date, so the
      cutoff and dates follow the store, not the shopper. Blank zone: the browser's. */
  function storeNow(tz) {
    const now = new Date();
    if (!tz) return now;
    try {
      const p = {};
      new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
        .formatToParts(now)
        .forEach((x) => (p[x.type] = +x.value));
      return new Date(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
    } catch {
      return now;
    }
  }

  function render(root) {
    const now = storeNow(root.dataset.tz);
    const cutoff = Number(root.dataset.cutoff || 14);
    const weekends = root.dataset.weekends === "true";
    const processing = Number(root.dataset.processing || 0);
    const min = Number(root.dataset.min || 2);
    const max = Math.max(min, Number(root.dataset.max || min));

    const cutoffToday = new Date(now);
    cutoffToday.setHours(cutoff, 0, 0, 0);
    const todayShips = (weekends || (now.getDay() !== 0 && now.getDay() !== 6)) && now < cutoffToday;
    // The next dispatch cutoff: today, else the next working day.
    const nextCutoff = todayShips ? cutoffToday : nextWorkday(addDays(now, 1, true), weekends);
    if (!todayShips) nextCutoff.setHours(cutoff, 0, 0, 0);
    const ship = processing ? addDays(nextCutoff, processing, weekends) : todayShips ? new Date(now) : nextCutoff;
    const first = addDays(ship, min, weekends);
    const last = addDays(ship, max, weekends);

    // Time left until the next dispatch cutoff.
    const left = Math.max(0, nextCutoff.getTime() - now.getTime());
    const hours = Math.floor(left / 36e5);
    const minutes = Math.floor((left % 36e5) / 6e4);
    const fill = (t, map) => t.replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
    const d = root.dataset;
    const countdown = escape(hours >= 24 ? fill(d.fd || "{d}d {h}h", { d: Math.floor(hours / 24), h: hours % 24 }) : fill(d.fh || "{h}h {m}m", { h: hours, m: minutes }));
    // Each date stays on one line (phones wrapped "Mon, Dec" / "7").
    const day = (date) => `<span class="ps-delivery__date">${escape(fmt.format(date))}</span>`;
    const range = min === max ? day(first) : escape(d.fr || "{first} – {last}").split("{first}").join(day(first)).split("{last}").join(day(last));

    const text = root.querySelector("[data-ps-delivery-text]");
    const template = text?.dataset.template || "";
    if (text && template) {
      text.innerHTML = escape(template)
        .split("{countdown}").join(`<strong>${countdown}</strong>`)
        .split("{date}").join(`<strong>${range}</strong>`);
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
