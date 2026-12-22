/* Care & Use Guide: 3 to 12 numbered steps with icons ("Rinse warm · No
   dishwasher · Dry fully"), or a row of how-to-use facts. Starts as a closed
   dropdown by default (what won). Per product, the proven.care metafield
   ([{ icon, title, text }]) wins. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "care-guide",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const P = {
      "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      leaf: '<path d="M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
      shield: '<path d="M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z"/><path d="m8.8 12 2.3 2.3 4.2-4.4"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      bolt: '<path d="M13 2.8 4.8 13.5H11l-1 7.7 8.2-10.7H12z"/>',
      box: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
      truck: '<path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
      return: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
      award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
      drop: '<path d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.2 5.5-10.2Z"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
      moon: '<path d="M19.5 14.5A7.8 7.8 0 0 1 9.5 4.5a7.8 7.8 0 1 0 10 10Z"/>',
      hand: '<path d="M4 12.5h16a8 8 0 0 1-16 0Z"/><path d="M12 3.5c1.4 1.8 2.3 3 2.3 4.2a2.3 2.3 0 0 1-4.6 0c0-1.2.9-2.4 2.3-4.2Z"/>',
      wind: '<path d="M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5M3.5 13h15a2.5 2.5 0 1 1-2.5 2.5M3.5 17h7"/>',
      spoon: '<ellipse cx="8" cy="8" rx="4" ry="4.6" transform="rotate(-45 8 8)"/><path d="m10.8 10.8 8.7 8.7"/>',
      thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a3.8 3.8 0 1 0 4 0Z"/><path d="M12 9v7.5"/>',
      no: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
      lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/>',
      globe: '<circle cx="12" cy="12" r="8.7"/><path d="M3.3 12h17.4M12 3.3c2.4 2.5 3.5 5.4 3.5 8.7s-1.1 6.2-3.5 8.7c-2.4-2.5-3.5-5.4-3.5-8.7s1.1-6.2 3.5-8.7Z"/>',
      users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.3" r="2.6"/><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2"/>',
      tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z"/><circle cx="8.2" cy="8.2" r="1.4"/>',
      ruler: '<rect x="2.8" y="8" width="18.4" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4.2M13.5 8v3M17 8v4.2"/>',
      info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
    };
    const icon = (name) =>
      PS.iconImg(name) ||
      `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${
        P[name] || P["check-circle"]
      }</svg>`;

    let meta = ctx.product?.mf?.care;
    if (typeof meta === "string") {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = null;
      }
    }
    const steps = (
      Array.isArray(meta)
        ? meta.map((m) => (typeof m === "string" ? { title: m } : m))
        : Array.from({ length: 12 }, (_, i) => i + 1).map((i) => ({ icon: s[`icon_${i}`], title: s[`title_${i}`], text: s[`text_${i}`], marker: s[`marker_${i}`] }))
    )
      .filter((m) => m && m.title)
      .slice(0, 12);
    if (!steps.length) return;

    PS.tokens(el, s);
    const mode = s.mode === "dosage" ? "dosage" : "steps";
    const display = ["open", "always"].includes(s.display) ? s.display : "closed";
    el.classList.add("ps-care", `ps-care--${mode}`, `ps-care--${display}`);
    const numbers = s.show_numbers !== false && mode === "steps";
    const body = `${s.intro ? `<p class="ps-care__intro">${esc(s.intro)}</p>` : ""}<ol class="ps-care__list" role="list">${steps
      .map(
        (m, i) => `<li class="ps-care__step"${numbers && m.marker ? ` data-m="${esc(m.marker)}"` : ""}><span class="ps-care__icon">${icon(m.icon)}${
          numbers ? `<b class="ps-care__num" aria-hidden="true">${esc(m.marker || i + 1)}</b>` : ""
        }</span><span class="ps-care__copy"><b class="ps-care__title">${numbers ? `<span class="ps-visually-hidden">${i + 1}. </span>` : ""}${esc(
          m.title,
        )}</b>${m.text ? `<span class="ps-care__text">${esc(m.text)}</span>` : ""}</span></li>`,
      )
      .join("")}</ol>`;
    const title = `${s.title_icon === "none" ? "" : `<span class="ps-care__badge">${icon(!s.title_icon || s.title_icon === "auto" ? (mode === "dosage" ? "clock" : "sparkle") : s.title_icon)}</span>`}<span class="ps-care__heading ps-heading">${esc(
      s.title || "",
    )}</span>`;
    const box = `ps-care__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}`;

    if (display === "always") {
      el.innerHTML = `<div class="${box}"><h3 class="ps-care__summary">${title}</h3><div class="ps-care__body">${body}</div></div>`;
      return;
    }
    el.innerHTML = `<details class="${box}"${display === "open" || PS.previewState === "open" ? " open" : ""}><summary class="ps-care__summary">${title}<svg class="ps-care__chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9.5 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="ps-care__body">${body}</div></details>`;
    const details = el.querySelector("details");
    let used = false;
    details.addEventListener("toggle", () => {
      if (!details.open || used || PS.preview || ctx.design) return;
      used = true;
      PS.track(data, "interact");
    });
  },
]);
