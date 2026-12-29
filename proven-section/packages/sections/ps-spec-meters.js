/* Spec Meters: 1 to 4 labelled 5-step scales ("Support ●●●●○ Strong") and
   key-fact chips, all from the section's settings. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const styleOf = (s) => (["slider", "dots", "drops"].includes(s.style) ? s.style : "segments");
  const metersOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((i) => ({
        label: s[`label_${i}`],
        value: Math.min(5, Math.max(1, Math.round(Number(s[`value_${i}`]) || 0))),
        low: s[`low_${i}`],
        high: s[`high_${i}`],
        word: s[`word_${i}`],
        icon: s[`icon_${i}`],
        text: s[`text_${i}`],
      }))
      .filter((m) => m.label);
  const factsOf = (s) =>
    String(s.facts ?? "")
      .split(/\n|\s·\s|\|/)
      .map((f) => String(f).trim())
      .filter(Boolean)
      .slice(0, 6);
  const empty = (s) => !metersOf(s).length && !factsOf(s).length;
  const IC = {
    drop: "M12 3c3.4 4.2 5.8 7.5 5.8 10.6a5.8 5.8 0 0 1-11.6 0C6.2 10.5 8.6 7.2 12 3Z",
    star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z",
    heart: "M12 20.5S3.5 15.4 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4c0 6-8.5 11.1-8.5 11.1Z",
    bolt: "M13.5 2 5 13.5h6L10 22l9-12h-6z",
    leaf: "M20 4C9 4 4 9.5 4 16c0 1.4.3 2.7.8 4 2-5 5.6-8 10.2-9.5C11 12.6 8 15.6 6.6 20 15 20 20 14 20 4Z",
  };

  function html({ s }, PS) {
    if (empty(s)) return "";
    const esc = PS.esc;
    const meters = metersOf(s);
    const facts = factsOf(s);
    const style = styleOf(s);
    const words = String(s.levels || "")
      .split(",")
      .map((w) => w.trim());
    const DROP =
      PS.iconImg(s.cell_icon) ||
      `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${IC[s.cell_icon] || IC.drop}"/></svg>`;

    const scale = (v) => {
      if (style === "slider")
        return `<span class="ps-mtr__track"><span class="ps-mtr__fill" style="width:${(v - 1) * 25}%"></span><span class="ps-mtr__thumb" style="left:${(v - 1) * 25}%"></span></span>`;
      return [1, 2, 3, 4, 5]
        .map((k) => `<span class="ps-mtr__cell${k <= v ? " is-on" : ""}">${style === "drops" ? DROP : ""}</span>`)
        .join("");
    };

    return `<div class="ps-mtr__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
${s.heading && !s.compact ? `<h3 class="ps-mtr__heading ps-heading">${esc(s.heading)}</h3>` : ""}
${
  meters.length
    ? `<ul class="ps-mtr__list" role="list">${meters
        .map((m) => {
          const word = m.word || words[m.value - 1] || "";
          const label = `${m.label}: ${m.value}/5${word ? `, ${word}` : ""}`;
          return `<li class="ps-mtr__row"><span class="ps-mtr__label">${m.icon && m.icon !== "none" ? PS.icon(m.icon) : ""}${esc(m.label)}</span>${
            word ? `<span class="ps-mtr__word">${esc(word)}</span>` : ""
          }<span class="ps-mtr__scale" role="img" aria-label="${esc(label)}">${scale(m.value)}</span>${
            s.show_ends && (m.low || m.high)
              ? `<span class="ps-mtr__ends" aria-hidden="true"><span>${esc(m.low || "")}</span><span>${esc(m.high || "")}</span></span>`
              : ""
          }${m.text ? `<span class="ps-mtr__note">${esc(m.text)}</span>` : ""}</li>`;
        })
        .join("")}</ul>`
    : ""
}
${facts.length ? `<ul class="ps-mtr__facts" role="list">${facts.map((f) => `<li class="ps-mtr__fact">${esc(f)}</li>`).join("")}</ul>` : ""}
</div>`;
  }

  (window.PSQ = window.PSQ || []).push([
    "spec-meters",
    {
      cls: ({ s }) => (empty(s) ? "" : `ps-mtr ps-mtr--${styleOf(s)}${s.compact ? " ps-mtr--compact" : ""}`),
      attrs: ({ s }) => (empty(s) ? { style: null } : null),
      html,
    },
  ]);
})();
