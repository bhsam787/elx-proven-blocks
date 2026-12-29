/* Personal Welcome: greets logged-in customers by first name ("Welcome back,
   Anna!") in a slim strip or a small toast. Only the first name from the
   customer's account is used, nothing else. */
(() => {
  const isToast = (s) => s.style === "toast";
  /** What to say: { template, name }. Guests have a text of their own; previews and the theme editor greet Anna. */
  function greeting({ s, ctx }, PS) {
    const name = (ctx.customer?.first_name || ((ctx.design || PS.preview) && PS.previewState !== "guest" ? "Anna" : "")).trim();
    return { name, template: name ? s.message : s.guest_message };
  }

  function barHtml(data, PS) {
    const { s } = data;
    const { name, template } = greeting(data, PS);
    if (!template) return "";
    const toast = isToast(s);
    const ICONS = {
      sparkle: "M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z",
      star: "m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z",
      gift: "M3.5 8.5h17v4h-17zM5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12",
    };
    const wave =
      s.icon === "none"
        ? ""
        : PS.iconImg(s.icon) ||
          `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${
            ICONS[s.icon] || "M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"
          }"/></svg>`;
    const arrow = String(s.link_arrow ?? "→").trim();
    // Shoppers who aren't logged in can have their own second line and link.
    const own = (key) => (!name && PS.has(s[`guest_${key}`]) && s[`guest_${key}`]) || s[key];
    const subline = own("subline"), label = own("link_label"), url = own("link_url");
    const link =
      label && url ? `<a class="ps-hey__link" href="${PS.esc(url)}">${PS.esc(label)}${arrow ? `<span aria-hidden="true"> ${PS.esc(arrow)}</span>` : ""}</a>` : "";
    const close = toast
      ? `<button type="button" class="ps-hey__x" aria-label="${PS.esc(s.close_label || "Close")}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`
      : "";
    return `<div class="ps-hey__bar" role="status">${wave ? `<span class="ps-hey__icon">${wave}</span>` : ""}<p class="ps-hey__text"><span class="ps-hey__msg">${PS.fill(template, { first_name: name, name })}</span>${subline ? ` <span class="ps-hey__sub">${PS.esc(subline)}</span>` : ""}${link ? ` ${link}` : ""}</p>${close}</div>`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    if (!greeting(data, PS).template) return;
    const instant = ctx.design || PS.preview;
    const toast = isToast(s);
    const key = `elx_ps_hey_${data.code}`;
    if (toast && !instant && s.once) {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {}
    }
    const target = toast && !PS.preview ? PS.portal(el, `ps-hey ps-hey--toast ps-look--${s.look || "classic"}`) : el;
    if (target !== el) target.innerHTML = barHtml(data, PS);
    const bar = target.querySelector(".ps-hey__bar");
    const link_ = target.querySelector(".ps-hey__link");
    if (link_ && !instant) link_.addEventListener("click", () => PS.track(data, "interact"));
    const hide = () => {
      bar.classList.add("is-closing");
      setTimeout(() => (target === el ? (el.hidden = true) : target.remove()), 220);
    };
    target.querySelector(".ps-hey__x")?.addEventListener("click", hide);
    if (toast && !instant && Number(s.toast_seconds) > 0) {
      let timer = setTimeout(hide, Number(s.toast_seconds) * 1000);
      // Pause while the shopper points at or tabs into it.
      ["mouseenter", "focusin"].forEach((type) => bar.addEventListener(type, () => clearTimeout(timer)));
      ["mouseleave", "focusout"].forEach((type) => bar.addEventListener(type, () => {
        clearTimeout(timer);
        timer = setTimeout(hide, 3000);
      }));
    }
  }

  (window.PSQ = window.PSQ || []).push([
    "personal-welcome",
    {
      interact: false, // the link only, see mount()
      cls: (data, PS) => `ps-hey${isToast(data.s) && greeting(data, PS).template ? " ps-hey--toast" : ""}`,
      // The toast is a page-level layer (mount); the admin preview shows it in place.
      html: (data, PS) => (isToast(data.s) && !PS.preview ? "" : barHtml(data, PS)),
      mount,
    },
  ]);
})();
