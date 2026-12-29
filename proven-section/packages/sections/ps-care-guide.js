/* Care & Use Guide: 3 to 12 numbered steps with icons ("Rinse warm · No
   dishwasher · Dry fully"), or a row of how-to-use facts. Starts as a closed
   dropdown by default (what won). Contract: docs/SECTION_CONTRACT.md */
(() => {
  // Icons PS.icon doesn't have (or draws differently).
  const P = {
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
    drop: '<path d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.2 5.5-10.2Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    moon: '<path d="M19.5 14.5A7.8 7.8 0 0 1 9.5 4.5a7.8 7.8 0 1 0 10 10Z"/>',
    hand: '<path d="M4 12.5h16a8 8 0 0 1-16 0Z"/><path d="M12 3.5c1.4 1.8 2.3 3 2.3 4.2a2.3 2.3 0 0 1-4.6 0c0-1.2.9-2.4 2.3-4.2Z"/>',
    wind: '<path d="M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5M3.5 13h15a2.5 2.5 0 1 1-2.5 2.5M3.5 17h7"/>',
    spoon: '<ellipse cx="8" cy="8" rx="4" ry="4.6" transform="rotate(-45 8 8)"/><path d="m10.8 10.8 8.7 8.7"/>',
    thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a3.8 3.8 0 1 0 4 0Z"/><path d="M12 9v7.5"/>',
    no: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  };
  const modeOf = (s) => (s.mode === "dosage" ? "dosage" : "steps");
  const displayOf = (s) => (["open", "always"].includes(s.display) ? s.display : "closed");
  const stepsOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((i) => ({ icon: s[`icon_${i}`], title: s[`title_${i}`], text: s[`text_${i}`], marker: s[`marker_${i}`], image: s[`image_${i}`], url: s[`link_${i}`] }))
      .filter((m) => m.title);

  function html({ s }, PS) {
    const esc = PS.esc;
    const icon = (name) => (P[name] ? PS.icon("check").replace(/<path.*?>/, P[name]) : PS.icon(name || "check-circle"));
    const steps = stepsOf(s);
    if (!steps.length) return "";
    const mode = modeOf(s);
    const display = displayOf(s);
    const numbers = s.show_numbers !== false && mode === "steps";
    const body = `${s.intro ? `<p class="ps-care__intro">${esc(s.intro)}</p>` : ""}<ol class="ps-care__list" role="list">${steps
      .map(
        (m, i) => `<li class="ps-care__step"${numbers && m.marker ? ` data-m="${esc(m.marker)}"` : ""}><span class="ps-care__icon">${icon(m.icon)}${
          numbers ? `<b class="ps-care__num" aria-hidden="true">${esc(m.marker || i + 1)}</b>` : ""
        }</span><span class="ps-care__copy">${
          m.image ? `<img class="ps-care__img" src="${esc(PS.sized(m.image, 800))}" alt="${esc(m.title)}" width="640" height="480" loading="lazy">` : ""
        }<b class="ps-care__title">${numbers ? `<span class="ps-visually-hidden">${i + 1}. </span>` : ""}${PS.linked(esc(m.title), m.url)}</b>${m.text ? `<span class="ps-care__text">${esc(m.text)}</span>` : ""}</span></li>`,
      )
      .join("")}</ol>`;
    const title = `${s.title_icon === "none" ? "" : `<span class="ps-care__badge">${icon(!s.title_icon || s.title_icon === "auto" ? (mode === "dosage" ? "clock" : "sparkle") : s.title_icon)}</span>`}<span class="ps-care__heading ps-heading">${esc(
      s.title || "",
    )}</span>`;
    const box = `ps-care__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}`;

    if (display === "always") return `<div class="${box}"><h3 class="ps-care__summary">${title}</h3><div class="ps-care__body">${body}</div></div>`;
    return `<details class="${box}"${display === "open" ? " open" : ""}><summary class="ps-care__summary">${title}<svg class="ps-care__chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9.5 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="ps-care__body">${body}</div></details>`;
  }

  function mount(el, data, PS) {
    const details = el.querySelector("details");
    if (!details) return;
    if (PS.previewState === "open") details.open = true;
    details.addEventListener("toggle", () => details.open && PS.track(data, "interact"));
  }

  (window.PSQ = window.PSQ || []).push([
    "care-guide",
    {
      interact: false, // opening it only, see mount()
      cls: ({ s }) => (stepsOf(s).length ? `ps-care ps-care--${modeOf(s)} ps-care--${displayOf(s)}` : ""),
      attrs: ({ s }) => (stepsOf(s).length ? null : { style: null }),
      html,
      mount,
    },
  ]);
})();
