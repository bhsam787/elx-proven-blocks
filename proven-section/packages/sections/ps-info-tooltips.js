/* Info Tooltips: 2 to 5 short terms with an (i) ("3-year guarantee (i)").
   A tap (or hover on computers) opens a small popover "Term: answer".
   Disclosure pattern: buttons with aria-expanded; Escape and a click
   outside close it. Contract: docs/SECTION_CONTRACT.md */
(() => {
  // Icons PS.icon doesn't have.
  const OWN = {
    drop: '<path d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.2 5.5-10.2Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    moon: '<path d="M19.5 14.5A7.8 7.8 0 0 1 9.5 4.5a7.8 7.8 0 1 0 10 10Z"/>',
    hand: '<path d="M4 12.5h16a8 8 0 0 1-16 0Z"/><path d="M12 3.5c1.4 1.8 2.3 3 2.3 4.2a2.3 2.3 0 0 1-4.6 0c0-1.2.9-2.4 2.3-4.2Z"/>',
    wind: '<path d="M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5M3.5 13h15a2.5 2.5 0 1 1-2.5 2.5M3.5 17h7"/>',
    spoon: '<ellipse cx="8" cy="8" rx="4" ry="4.6" transform="rotate(-45 8 8)"/><path d="m10.8 10.8 8.7 8.7"/>',
    thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a3.8 3.8 0 1 0 4 0Z"/><path d="M12 9v7.5"/>',
    no: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
    plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
    question: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 16.8v.2"/>',
  };
  const icon = (PS, name, cls = "ps-icon") =>
    OWN[name]
      ? `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${OWN[name]}</svg>`
      : PS.iconImg(name, cls) || PS.icon(name || "check-circle");

  /** The terms that have a label. */
  const terms = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((i) => ({ icon: s[`icon_${i}`], label: s[`label_${i}`], text: s[`text_${i}`], link: s[`link_${i}`], more: s[`link_label_${i}`] || s.link_label }))
      .filter((m) => m.label);

  function html({ s, id }, PS) {
    const esc = PS.esc;
    const items = terms(s);
    if (!items.length) return "";
    const list = items.map((m, i) => {
      const inner = `${s.show_icons !== false ? icon(PS, m.icon) : ""}<span class="ps-tip__label">${esc(m.label)}</span>${
        m.text && s.info_icon !== "none" ? icon(PS, s.info_icon || "info", "ps-tip__i") : ""
      }`;
      return `<li class="ps-tip__item">${
        m.text
          ? `<button type="button" class="ps-tip__term" aria-expanded="false" aria-controls="${id}-tip-${i}" data-i="${i}">${inner}</button>`
          : `<span class="ps-tip__term">${inner}</span>`
      }</li>`;
    });
    const pops = items.map((m, i) => {
      if (!m.text) return "";
      const link = m.link && m.more ? ` <a class="ps-tip__link" href="${esc(m.link)}">${esc(m.more)}</a>` : "";
      return `<div class="ps-tip__pop" id="${id}-tip-${i}" hidden><p>${s.pop_term === false ? "" : `<b>${esc(m.label)}:</b> `}${esc(m.text)}${link}</p><button type="button" class="ps-tip__x" aria-label="Close">${icon(PS, "x", "ps-tip__xi")}</button></div>`;
    });
    return `${s.heading ? `<p class="ps-tip__heading ps-heading">${esc(s.heading)}</p>` : ""}<ul class="ps-tip__list" role="list">${list.join("")}</ul>${pops.join("")}`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    let current = null;
    let used = false;
    const place = (btn, pop) => {
      const box = el.getBoundingClientRect();
      const r = btn.getBoundingClientRect();
      const width = Math.min(320, box.width);
      const center = r.left + r.width / 2 - box.left;
      const left = Math.max(0, Math.min(box.width - width, center - width / 2));
      pop.style.width = `${width}px`;
      pop.style.left = `${left}px`;
      pop.style.top = `${r.bottom - box.top + 10}px`;
      pop.style.setProperty("--ps-x", `${Math.max(14, Math.min(width - 14, center - left))}px`);
    };
    const close = (focus) => {
      if (!current) return;
      const [btn, pop] = current;
      btn.setAttribute("aria-expanded", "false");
      pop.hidden = true;
      current = null;
      if (focus) btn.focus();
    };
    const open = (btn) => {
      const pop = el.querySelector(`#${CSS.escape(btn.getAttribute("aria-controls"))}`);
      if (current && current[0] === btn) return;
      close();
      btn.setAttribute("aria-expanded", "true");
      pop.hidden = false;
      place(btn, pop);
      current = [btn, pop];
      if (!used && !PS.preview && !ctx.design) {
        used = true;
        PS.track(data, "interact");
      }
    };

    el.addEventListener("click", (event) => {
      if (event.target.closest(".ps-tip__x")) return close(true);
      const btn = event.target.closest("button.ps-tip__term");
      if (!btn) return;
      if (current && current[0] === btn && !btn.dataset.hovered) close();
      else open(btn);
      delete btn.dataset.hovered;
    });
    document.addEventListener("click", (event) => {
      if (current && !el.contains(event.target)) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && current) close(el.contains(document.activeElement));
    });
    window.addEventListener("resize", () => current && place(...current), { passive: true });

    // Hover mode (mouse only): open on hover, close when the pointer leaves
    // both the term and its popover. A click then keeps it open.
    if (s.trigger === "hover") {
      let timer;
      el.addEventListener("pointerover", (event) => {
        if (event.pointerType !== "mouse") return;
        const btn = event.target.closest("button.ps-tip__term");
        if (btn) {
          clearTimeout(timer);
          if (!current || current[0] !== btn) {
            open(btn);
            btn.dataset.hovered = "1";
          }
        } else if (event.target.closest(".ps-tip__pop")) clearTimeout(timer);
      });
      el.addEventListener("pointerout", (event) => {
        if (event.pointerType !== "mouse" || !current) return;
        const to = event.relatedTarget;
        if (to && (current[0].contains(to) || current[1].contains(to))) return;
        clearTimeout(timer);
        timer = setTimeout(() => close(), 220);
      });
    }
  }

  (window.PSQ = window.PSQ || []).push([
    "info-tooltips",
    {
      interact: false, // opening an answer only, see mount()
      cls: ({ s }) => (terms(s).length ? `ps-tip ps-tip--${s.layout === "stacked" ? "stacked" : "row"}` : ""),
      attrs: ({ s }) => (terms(s).length ? null : { style: null }), // nothing to show: no margins either
      html,
      mount,
    },
  ]);
})();
