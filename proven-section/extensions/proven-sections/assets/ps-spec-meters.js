/* Spec Meters: 1 to 4 labelled 5-step scales ("Support ●●●●○ Strong") and
   key-fact chips. Per product, the proven.specs metafield (a list
   [{ label, value, low, high, word }] or { "Support": 4 }) and proven.facts
   win, so one widget serves the whole catalogue. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "spec-meters",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const read = (key) => {
      let v = ctx.product?.mf?.[key];
      if (typeof v === "string" && /^\s*[[{]/.test(v)) {
        try {
          v = JSON.parse(v);
        } catch {}
      }
      return v;
    };
    const specs = read("specs");
    let meters;
    if (Array.isArray(specs)) meters = specs;
    else if (specs && typeof specs === "object") meters = Object.entries(specs).map(([label, value]) => ({ label, value }));
    else
      meters = Array.from({ length: 12 }, (_, i) => i + 1).map((i) => ({
        label: s[`label_${i}`],
        value: s[`value_${i}`],
        low: s[`low_${i}`],
        high: s[`high_${i}`],
        word: s[`word_${i}`],
      }));
    meters = meters
      .map((m) => ({ ...m, value: Math.min(5, Math.max(1, Math.round(Number(m.value) || 0))) }))
      .filter((m) => m.label && Number(m.value))
      .slice(0, 12);
    let facts = read("facts") ?? s.facts ?? "";
    facts = (Array.isArray(facts) ? facts : String(facts).split(/\n|\s·\s|\|/))
      .map((f) => String(f).trim())
      .filter(Boolean)
      .slice(0, 6);
    if (!meters.length && !facts.length) return;

    PS.tokens(el, s);
    const style = ["slider", "dots", "drops"].includes(s.style) ? s.style : "segments";
    el.classList.add("ps-mtr", `ps-mtr--${style}`);
    if (s.compact) el.classList.add("ps-mtr--compact");
    const words = String(s.levels || "")
      .split(",")
      .map((w) => w.trim());
    const DROP =
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3c3.4 4.2 5.8 7.5 5.8 10.6a5.8 5.8 0 0 1-11.6 0C6.2 10.5 8.6 7.2 12 3Z"/></svg>';

    const scale = (v) => {
      if (style === "slider")
        return `<span class="ps-mtr__track"><span class="ps-mtr__fill" style="width:${(v - 1) * 25}%"></span><span class="ps-mtr__thumb" style="left:${(v - 1) * 25}%"></span></span>`;
      return [1, 2, 3, 4, 5]
        .map((k) => `<span class="ps-mtr__cell${k <= v ? " is-on" : ""}">${style === "drops" ? DROP : ""}</span>`)
        .join("");
    };

    el.innerHTML = `<div class="ps-mtr__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
${s.heading && !s.compact ? `<h3 class="ps-mtr__heading ps-heading">${esc(s.heading)}</h3>` : ""}
${
  meters.length
    ? `<ul class="ps-mtr__list" role="list">${meters
        .map((m) => {
          const word = m.word || words[m.value - 1] || "";
          const label = `${m.label}: ${m.value}/5${word ? `, ${word}` : ""}`;
          return `<li class="ps-mtr__row"><span class="ps-mtr__label">${esc(m.label)}</span>${
            word ? `<span class="ps-mtr__word">${esc(word)}</span>` : ""
          }<span class="ps-mtr__scale" role="img" aria-label="${esc(label)}">${scale(m.value)}</span>${
            s.show_ends && (m.low || m.high)
              ? `<span class="ps-mtr__ends" aria-hidden="true"><span>${esc(m.low || "")}</span><span>${esc(m.high || "")}</span></span>`
              : ""
          }</li>`;
        })
        .join("")}</ul>`
    : ""
}
${facts.length ? `<ul class="ps-mtr__facts" role="list">${facts.map((f) => `<li class="ps-mtr__fact">${esc(f)}</li>`).join("")}</ul>` : ""}
</div>`;
  },
]);
