/* Delivery promise: "Order within 3h 12m, get it Mon, Dec 7", with the store's cutoff, working days and time zone. */
(() => {
  /** Moves `days` business days forward (every day counts with weekends on). */
  function addDays(date, days, weekends) {
    const next = new Date(date);
    let left = days;
    while (left > 0) {
      next.setDate(next.getDate() + 1);
      const day = next.getDay();
      if (weekends || (day !== 0 && day !== 6)) left -= 1;
    }
    return next;
  }

  function nextWorkday(date, weekends) {
    const next = new Date(date);
    while (!weekends && (next.getDay() === 0 || next.getDay() === 6)) next.setDate(next.getDate() + 1);
    return next;
  }

  /** The store's wall clock as a function giving a local Date, so the cutoff and dates follow the store, not the shopper. */
  function storeClock(tz) {
    if (!tz) return () => new Date();
    try {
      const format = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
      return () => {
        const p = {};
        format.formatToParts(new Date()).forEach((part) => (p[part.type] = +part.value));
        return new Date(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
      };
    } catch {
      return () => new Date();
    }
  }

  /** The message with its time left and dates (texts; a second date makes a range). Each date stays on one line. */
  function message(s, hours, minutes, first, last, PS) {
    const day = (text) => `<span class="ps-delivery__date">${PS.esc(text)}</span>`;
    const countdown = hours >= 24 ? PS.fill(s.days_format || "{d}d {h}h", { d: Math.floor(hours / 24), h: hours % 24 }) : PS.fill(s.time_format || "{h}h {m}m", { h: hours, m: minutes });
    const range = last ? PS.esc(s.range_format || "{first} – {last}").split("{first}").join(day(first)).split("{last}").join(day(last)) : day(first);
    return PS.esc(s.message).split("{countdown}").join(`<strong>${countdown}</strong>`).split("{date}").join(`<strong>${range}</strong>`);
  }

  function mount(el, { s, ctx }, PS) {
    const clock = storeClock(ctx.tz);
    const dates = new Intl.DateTimeFormat(document.documentElement.lang || navigator.language || "en", { weekday: "short", month: "short", day: "numeric" });
    const cutoff = Number(PS.or(s.cutoff_hour, 14));
    const weekends = !!s.ship_weekends;
    const processing = Number(PS.or(s.processing_days, 0));
    const min = Number(PS.or(s.transit_min, 2));
    const max = Math.max(min, Number(PS.or(s.transit_max, min)));
    const main = el.querySelector("[data-ps-delivery-text]");
    let shown;

    const render = () => {
      const now = clock();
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
      const text = message(s, hours, minutes, dates.format(first), min === max ? "" : dates.format(last), PS);
      const steps = { ordered: now, shipped: ship, delivered: last };
      const next = text + dates.format(now);
      if (next === shown) return;
      shown = next;
      if (s.message) main.innerHTML = text;
      el.querySelectorAll("[data-ps-step]").forEach((step) => (step.textContent = dates.format(steps[step.dataset.psStep])));
    };

    render();
    let timer;
    PS.onScreen(el, (yes) => {
      clearInterval(timer);
      if (!yes) return;
      render();
      timer = setInterval(render, 30000);
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "delivery-promise",
    {
      cls: ({ s }, PS) => `ps-delivery ps-delivery--${s.layout} ps-delivery--${PS.or(s.look, "classic")}`,
      attrs: ({ s }) => ({
        "data-cutoff": s.cutoff_hour ?? "",
        "data-processing": s.processing_days ?? "",
        "data-min": s.transit_min ?? "",
        "data-max": s.transit_max ?? "",
        "data-weekends": String(s.ship_weekends ?? ""),
        "data-fh": s.time_format ?? "",
        "data-fd": s.days_format ?? "",
        "data-fr": s.range_format ?? "",
      }),
      html({ s }, PS) {
        const icon = PS.or(s.icon, "truck");
        // mount() fills in the date; the space keeps its line.
        // A step's own icon stands in its dot.
        const own = (name) => (PS.has(s[`icon_${name}`]) && s[`icon_${name}`] !== "none" ? PS.icon(s[`icon_${name}`]) : "");
        const icons = ["ordered", "shipped", "delivered"].some(own) ? " ps-delivery__steps--icons" : "";
        const step = (name, label, cls = "") => `<li${cls}><span class="ps-delivery__dot">${own(name)}</span><span>${label ?? ""}</span><small data-ps-step="${name}">&nbsp;</small></li>`;
        // mount() writes the message; until then the fallback stands in its place, on as many lines as the message will need.
        const fallback = s.fallback_message ?? "";
        const sample = message(s, 20, 30, "Wed, Dec 30", s.transit_min === s.transit_max ? "" : "Wed, Dec 30", PS);
        const area = 'style="grid-area:1/1';
        const text = s.message ? `<span style="display:grid"><span ${area}">${fallback}</span><span ${area};visibility:hidden" aria-hidden="true">${sample}</span></span>` : fallback;
        // Without a text of its own the link is the second line itself.
        const link = PS.has(s.link_url) && PS.has(s.link_label) ? PS.linked(PS.esc(s.link_label), s.link_url, "ps-delivery__link") : "";
        const second = PS.has(s.secondary_text) ? (link ? `${s.secondary_text} ${link}` : PS.linked(s.secondary_text, s.link_url, "ps-delivery__link")) : link;
        return `<div class="ps-delivery__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
          ${icon === "none" ? "" : `<span class="ps-icon-badge">${PS.icon(icon)}</span>`}
          <div class="ps-delivery__copy">
            <p class="ps-delivery__main" data-ps-delivery-text data-template="${PS.esc(s.message)}">${text}</p>
            ${s.show_progress ? `<ol class="ps-delivery__steps${icons}" aria-label="${PS.esc(s.steps_label)}">${step("ordered", s.step_ordered, ' class="is-done"')}${step("shipped", s.step_shipped)}${step("delivered", s.step_delivered)}</ol>` : ""}
            ${second ? `<p class="ps-delivery__note ps-muted">${second}</p>` : ""}
          </div>
        </div>`;
      },
      mount,
    },
  ]);
})();
