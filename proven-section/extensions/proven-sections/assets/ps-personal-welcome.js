/* Personal Welcome: greets logged-in customers by first name ("Welcome back,
   Anna!") in a slim strip or a small toast. Only the first name from the
   customer's account is used, nothing else. */
(window.PSQ = window.PSQ || []).push([
  "personal-welcome",
  (el, data, PS) => {
    const { s, ctx } = data;
    const instant = ctx.design || PS.preview;
    PS.tokens(el, s);
    el.classList.add("ps-hey");
    const name = (ctx.customer?.first_name || (instant ? "Anna" : "")).trim();
    const template = name ? s.message : s.guest_message;
    if (!template) return;
    const toast = s.style === "toast";
    const key = `elx_ps_hey_${data.code}`;
    if (toast && !instant && s.once) {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {}
    }

    const wave =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
    const link =
      s.link_label && s.link_url ? `<a class="ps-hey__link" href="${PS.esc(s.link_url)}">${PS.esc(s.link_label)}<span aria-hidden="true"> →</span></a>` : "";
    const close = toast
      ? `<button type="button" class="ps-hey__x" aria-label="${PS.esc(s.close_label || "Close")}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`
      : "";
    const target = toast && !PS.preview ? PS.portal(el, `ps-hey ps-hey--toast ps-look--${s.look || "classic"}`) : el;
    if (toast) el.classList.add("ps-hey--toast");
    target.innerHTML = `<div class="ps-hey__bar" role="status"><span class="ps-hey__icon">${wave}</span><p class="ps-hey__text"><span class="ps-hey__msg">${PS.fill(template, { first_name: name, name })}</span>${s.subline ? ` <span class="ps-hey__sub">${PS.esc(s.subline)}</span>` : ""}${link ? ` ${link}` : ""}</p>${close}</div>`;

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
      ["mouseleave", "focusout"].forEach((type) => bar.addEventListener(type, () => (timer = setTimeout(hide, 3000))));
    }
  },
]);
