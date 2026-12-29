/* Free returns note: a high-contrast "free returns" block (or one line) with
   optional return steps and a policy link. Settings only, no script on the page. */
(() => {
  const isLine = (s) => s.layout === "line";

  function render({ s }, PS) {
    const line = isLine(s);
    const icon = s.icon && s.icon !== "none" ? `<span class="ps-icon-badge ps-ret__badge">${PS.icon(s.icon)}</span>` : "";
    const url = String(s.link_url || "").trim();
    const link =
      s.link_label && /^(https?:\/\/|\/(?!\/)|#)/i.test(url)
        ? `<a class="ps-ret__link" href="${PS.esc(url)}">${PS.esc(s.link_label)}${s.link_arrow === false ? "" : '<svg class="ps-ret__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 12h15M13.5 6l6 6-6 6"/></svg>'}</a>`
        : "";
    const steps = !line && s.show_steps ? Array.from({ length: 12 }, (_, i) => ({ label: s[`step_${i + 1}`], text: s[`step_text_${i + 1}`], icon: s[`step_icon_${i + 1}`], url: s[`step_link_${i + 1}`] })).filter((step) => PS.has(step.label)) : [];
    const text = s.text ? `<p class="ps-ret__text">${PS.esc(s.text)}</p>` : "";
    // Nothing to say: no empty box.
    if (!s.headline && !text && !steps.length && !link) return "";
    const number = (i, own) => (own && own !== "none" ? `<span class="ps-ret__num is-icon" aria-hidden="true">${PS.icon(own)}</span>` : s.numbering === "none" ? "" : `<span class="ps-ret__num" aria-hidden="true">${s.numbering === "01" && i < 9 ? "0" : ""}${i + 1}</span>`);
    return `<div class="ps-ret__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
<div class="ps-ret__top">${icon}<div class="ps-ret__copy">${s.headline ? `<p class="ps-ret__title ps-heading">${PS.esc(s.headline)}</p>` : ""}${text}</div>${line ? link : ""}</div>
${steps.length ? `<ol class="ps-ret__steps">${steps.map((step, i) => `<li class="ps-ret__step">${number(i, step.icon)}<span class="ps-ret__label">${PS.linked(PS.esc(step.label), step.url)}${PS.has(step.text) ? `<span class="ps-ret__note">${PS.esc(step.text)}</span>` : ""}</span></li>`).join("")}</ol>` : ""}
${line ? "" : link}</div>`;
  }

  (window.PSQ = window.PSQ || []).push([
    "free-returns",
    {
      cls: ({ s }) => `ps-ret ps-ret--${isLine(s) ? "line" : "block"}`,
      attrs: (data, PS) => ({ hidden: !render(data, PS) }),
      html: render,
    },
  ]);
})();
