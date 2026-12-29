/* Sale countdown: a timer to a date (or to midnight), as boxes or inside the message. */
(() => {
  const pad = (n) => String(n).padStart(2, "0");

  /** "2026-12-31 23:59" in the shopper's local time (h:m when no time is given). */
  function when(text, h, m) {
    const match = (text || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4] ?? h), Number(match[5] ?? m), 0) : null;
  }

  function mount(el, { s, ctx }, PS) {
    const msg = el.querySelector("[data-ps-count-msg]");
    const inline = el.querySelector("[data-ps-count-inline]");
    const units = [...el.querySelectorAll("[data-u]")];
    const label = el.querySelector("[data-ps-count-label]");
    const set = (node, text) => node && node.textContent !== text && (node.textContent = text);
    const start = when(s.start_at, 0, 0);
    if (PS.previewState === "before") {
      el.classList.add("is-ended");
      el.hidden = false;
      msg.textContent = start ? `(Hidden until ${s.start_at.trim()}. Shoppers see nothing before the start.)` : "(Shown right away. Add a start date to hide it until the sale starts.)";
      return;
    }

    let demoEnd;
    const deadline = () => {
      if (s.mode === "midnight") return new Date(new Date().setHours(24, 0, 0, 0));
      const end = when(s.end_at, 23, 59);
      // Admin previews always show a running timer (a past or missing date would show nothing).
      if (PS.preview && !(end > Date.now())) return (demoEnd = demoEnd || new Date(Date.now() + ((2 * 24 + 7) * 60 + 42) * 60000));
      return end;
    };

    /** Draws the time left; false when there is nothing more to count. */
    const tick = () => {
      const end = deadline();
      if (!end) {
        // No valid end date: nothing to count down to (the theme editor shows the timer at zero).
        if (!ctx.design) el.hidden = true;
        return false;
      }
      const left = Math.max(0, end.getTime() - Date.now());
      // Editor preview "Show:": the moment after the sale ends.
      const after = PS.previewState === "ended";
      if (left === 0 || after) {
        const ended = s.ended_text || (after ? "(Hidden after the sale ends. Add an “after it ends” text to show one.)" : "");
        if (ended) {
          el.classList.add("is-ended");
          msg.textContent = ended;
        } else el.hidden = true;
        return false;
      }
      const total = Math.floor(left / 1000);
      const parts = { d: Math.floor(total / 86400), h: Math.floor((total % 86400) / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
      units.forEach((node) => set(node, pad(parts[node.dataset.u])));
      // Under a day left: the days box steps aside.
      if (units[0]) units[0].parentElement.hidden = parts.d === 0;
      if (inline) {
        const [ud = "d", uh = "h", um = "m"] = (s.short_units ?? "d h m").trim().split(/\s+/);
        set(inline, parts.d > 1
          ? `${parts.d}${ud} ${pad(parts.h)}${uh} ${pad(parts.m)}${um}`
          : `${pad(parts.d * 24 + parts.h)}:${pad(parts.m)}${s.show_seconds ? `:${pad(parts.s)}` : ""}`);
      }
      // Screen readers get a calm, minute-level label (not every tick).
      set(label, `Ends in ${parts.d ? `${parts.d} days, ` : ""}${parts.h} hours and ${parts.m} minutes`);
      return true;
    };

    const run = () => {
      // Printed hidden when a start date is set. The theme editor and previews don't wait for it.
      const wait = start && !PS.preview && !ctx.design ? start - Date.now() : 0;
      if (wait > 0) return setTimeout(run, Math.min(wait, 1e9));
      el.hidden = false;
      if (!tick()) return;
      let timer;
      let left = false; // it left the screen: what it shows is old
      PS.onScreen(el, (yes) => {
        clearInterval(timer);
        if (yes && (!left || tick())) timer = setInterval(() => tick() || clearInterval(timer), 1000);
        left = !yes;
      });
    };
    run();
  }

  (window.PSQ = window.PSQ || []).push([
    "sale-countdown",
    {
      cls: ({ s }, PS) => `ps-count ps-count--${PS.or(s.look, "classic")} ps-count--${s.style}${String(s.message ?? "").includes("{timer}") ? " ps-count--inline-timer" : ""}`,
      attrs: ({ s }, PS) => ({
        "data-mode": s.mode ?? "",
        "data-end": s.end_at ?? "",
        "data-start": PS.has(s.start_at) ? s.start_at : null,
        hidden: PS.has(s.start_at),
        "data-units": s.short_units ?? "",
        "data-sep": s.separator,
        "data-seconds": String(s.show_seconds ?? ""),
        "data-ended": s.ended_text ?? "",
      }),
      html({ s }, PS) {
        const icon = PS.or(s.icon, "clock");
        const [before, after] = PS.esc(s.message).split("{timer}");
        const inline = after != null;
        // The sign between the boxes (Tiles layout).
        const sep = s.separator == null ? "" : ` data-sep="${PS.esc(s.separator)}"`;
        const unit = (key, label, attr = "") => `<span class="ps-count__unit"${sep}${attr}><b data-u="${key}">00</b><small>${label ?? ""}</small></span>`;
        return `<div class="ps-count__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
          ${icon === "none" ? "" : `<span class="ps-count__icon ps-icon-badge">${PS.icon(icon)}</span>`}
          <div class="ps-count__copy">
            ${PS.has(s.eyebrow) ? `<span class="ps-count__eyebrow">${s.eyebrow}</span>` : ""}
            <p class="ps-count__msg" data-ps-count-msg>${before}${inline ? `<strong class="ps-count__inline" data-ps-count-inline aria-hidden="true">--:--:--</strong>${after}` : ""}</p>
            <span class="ps-visually-hidden" data-ps-count-label></span>
          </div>
          ${inline ? "" : `<div class="ps-count__timer" aria-hidden="true">${unit("d", s.days_label, s.mode === "midnight" ? " hidden" : "")}${unit("h", s.hours_label)}${unit("m", s.minutes_label)}${s.show_seconds ? unit("s", s.seconds_label) : ""}</div>`}${PS.has(s.button_label) && PS.has(s.button_link) ? `<a class="ps-count__btn" href="${PS.esc(s.button_link)}">${PS.esc(s.button_label)}</a>` : ""}
        </div>`;
      },
      mount,
    },
  ]);
})();
