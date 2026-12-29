/* Sale & promo banner: heading, button, a code to copy and the time left, with a photo or a big sign. */
(() => {
  /** "2026-12-31 23:59" in the shopper's local time (h:min when no time is given). */
  function when(text, h, min) {
    const match = (text || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return match ? new Date(+match[1], match[2] - 1, +match[3], +(match[4] ?? h), +(match[5] ?? min), 0) : null;
  }

  /** "2d 4h", "4h 12m" or "12m 05s": short and calm. */
  function format(ms, units) {
    const [ud = "d", uh = "h", um = "m", us = "s"] = (units || "d h m s").trim().split(/\s+/);
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d) return `${d}${ud} ${h}${uh}`;
    if (h) return `${h}${uh} ${m}${um}`;
    return `${m}${um} ${String(s % 60).padStart(2, "0")}${us}`;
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

  function bindCopy(el) {
    const button = el.querySelector("[data-ps-copy]");
    if (!button) return;
    const label = button.querySelector(".ps-promo__cp");
    const status = el.querySelector("[aria-live]");
    const idle = label.textContent;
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
      label.textContent = done;
      status.textContent = `${code}: ${done}`;
      clearTimeout(reset);
      reset = setTimeout(() => {
        button.classList.remove("is-copied");
        label.textContent = idle;
        status.textContent = "";
      }, 2200);
    });
  }

  /** The "Ends in" line, updated while on screen. Past the end date the banner hides itself (not in the theme editor). */
  function countdown(el, { s, ctx }, PS) {
    const line = el.querySelector(".ps-promo__timer");
    const end = when(s.end_at, 23, 59);
    if (!line) return;
    if (!end) return void (line.hidden = true);
    const text = line.querySelector("strong");
    const tick = () => {
      const left = end - Date.now();
      if (left <= 0) {
        line.hidden = true;
        if (s.hide_after_end && !ctx.design) el.hidden = true;
        return false;
      }
      const next = format(left, s.time_units);
      if (text.textContent !== next) text.textContent = next;
      return true;
    };
    const running = tick();
    line.removeAttribute("style");
    if (!running) return;
    let timer;
    PS.onScreen(el, (yes) => {
      clearInterval(timer);
      if (yes && tick()) timer = setInterval(() => tick() || clearInterval(timer), 1000);
    });
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const start = when(s.start_at, 0, 0);
    if (PS.previewState === "before") {
      const note = document.createElement("p");
      note.className = "ps-promo__text";
      note.textContent = start ? `(Hidden until ${s.start_at.trim()}. Shoppers see nothing before the sale starts.)` : "(Shown right away. Add a start date to hide it until the sale starts.)";
      el.querySelector(".ps-promo__box").replaceChildren(note);
      el.hidden = false;
      return;
    }
    bindCopy(el);
    const show = () => {
      // Printed hidden when a start date is set. The theme editor and previews don't wait for it.
      const wait = start && !PS.preview && !ctx.design ? start - Date.now() : 0;
      if (wait > 0) return setTimeout(show, Math.min(wait, 1e9));
      el.hidden = false;
      countdown(el, data, PS);
    };
    show();
  }

  (window.PSQ = window.PSQ || []).push([
    "promo-banner",
    {
      cls: ({ s }, PS) => `ps-promo ps-promo--${s.layout} ps-promo--${s.image_side} ps-promo--${s.heading_size} ps-promo--${PS.or(s.look, "classic")}`,
      attrs: ({ s }, PS) => ({
        "data-end": s.end_at ?? "",
        "data-hide": String(s.hide_after_end ?? ""),
        "data-u": s.time_units ?? "",
        "data-start": PS.has(s.start_at) ? s.start_at : null,
        hidden: PS.has(s.start_at),
      }),
      html({ s }, PS) {
        const { esc, has, or } = PS;
        const icon = (name, fallback) => (or(name, fallback) === "none" ? "" : PS.icon(or(name, fallback)));
        // Texts may hold the merchant's HTML: printed as they are.
        const text = (desktop, phone) => (has(phone) ? `<span class="ps-pd">${desktop ?? ""}</span><span class="ps-pm">${phone}</span>` : (desktop ?? ""));
        const phone = has(s.image) && has(s.image_mobile);
        const media = has(s.image)
          ? `${phone ? `<picture><source media="(max-width: 749px)" srcset="${esc(PS.sized(s.image_mobile, 1100))}">` : ""}<img class="ps-promo__img" src="${esc(PS.sized(s.image, 1800))}" width="1200" height="900" alt="${esc(s.image_alt)}" loading="lazy">${phone ? "</picture>" : ""}`
          : `<span class="ps-promo__art" aria-hidden="true">${or(or(s.art_text, s.badge), "%")}</span>`;
        return `<div class="ps-promo__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
          ${s.layout === "split" || s.look === "poster" ? `<div class="ps-promo__media">${media}</div>` : ""}
          <div class="ps-promo__copy">
            ${has(s.badge) ? `<span class="ps-promo__badge">${s.badge}</span>` : ""}
            <h2 class="ps-promo__heading ps-heading">${text(s.heading, s.heading_mobile)}</h2>
            ${has(s.new_text) ? `<p class="ps-promo__new">${icon(s.new_icon, "sparkle")}<span>${s.new_text}</span></p>` : ""}
            ${has(s.text) ? `<p class="ps-promo__text">${text(s.text, s.text_mobile)}</p>` : ""}
            <div class="ps-promo__actions">
              ${has(s.button_label) ? `<a class="ps-promo__btn" href="${esc(or(s.button_link, "/collections/all"))}">${s.button_label}${icon(s.button_icon, "arrow-right")}</a>` : ""}${has(s.button2_label) ? `<a class="ps-promo__btn ps-promo__btn--2" href="${esc(or(s.button2_link, "/collections/all"))}">${s.button2_label}</a>` : ""}
              ${has(s.promo_code) ? `<button type="button" class="ps-promo__code" data-ps-copy="${esc(s.promo_code)}" data-done="${esc(s.copied_label)}">${has(s.code_label) ? `<span class="ps-promo__lbl">${s.code_label}</span>` : ""}<b>${s.promo_code}</b><span class="ps-promo__cp">${s.copy_label ?? ""}</span></button>` : ""}
            </div>
            ${/* Keeps its line until mount() knows the time left. */ has(s.end_at) ? `<p class="ps-promo__timer" style="visibility:hidden">${icon(s.timer_icon, "clock")}<span>${s.ends_label ?? ""} <strong></strong></span></p>` : ""}
            <span class="ps-visually-hidden" aria-live="polite"></span>
          </div>
        </div>`;
      },
      mount,
    },
  ]);
})();
