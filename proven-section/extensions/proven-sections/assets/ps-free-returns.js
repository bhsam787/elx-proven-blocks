/* Free returns note: a high-contrast "free returns" block (or one line) with
   optional 3 return steps and a policy link. Settings only, no data calls. */
(window.PSQ = window.PSQ || []).push([
  "free-returns",
  (el, data, PS) => {
    const { s, ctx } = data;
    const ICONS = {
      return: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
      box: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
      shield: '<path d="M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z"/><path d="m8.8 12 2.3 2.3 4.2-4.4"/>',
    };
    const svg = (paths) =>
      `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
    const safeUrl = (url) => (/^(https?:\/\/|\/(?!\/)|#)/i.test(String(url || "").trim()) ? String(url).trim() : "");
    PS.tokens(el, s);
    const line = s.layout === "line";
    el.classList.add("ps-ret", line ? "ps-ret--line" : "ps-ret--block");
    const img = PS.iconImg(s.icon);
    const icon = img || ICONS[s.icon] ? `<span class="ps-icon-badge ps-ret__badge">${img || svg(ICONS[s.icon])}</span>` : "";
    const href = safeUrl(s.link_url);
    const link =
      s.link_label && href
        ? `<a class="ps-ret__link" href="${PS.esc(href)}">${PS.esc(s.link_label)}${s.link_arrow === false ? "" : '<svg class="ps-ret__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 12h15M13.5 6l6 6-6 6"/></svg>'}</a>`
        : "";
    const steps = !line && s.show_steps ? Array.from({ length: 12 }, (_, i) => s[`step_${i + 1}`]).filter((step) => String(step || "").trim()) : [];
    const text = s.text ? `<p class="ps-ret__text">${PS.esc(s.text)}</p>` : "";
    // Nothing to say: no empty box.
    if (!s.headline && !text && !steps.length && !link) return void (el.hidden = true);
    el.innerHTML = `<div class="ps-ret__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
<div class="ps-ret__top">${icon}<div class="ps-ret__copy">${s.headline ? `<p class="ps-ret__title ps-heading">${PS.esc(s.headline)}</p>` : ""}${text}</div>${line ? link : ""}</div>
${steps.length ? `<ol class="ps-ret__steps">${steps.map((step, i) => `<li class="ps-ret__step">${s.numbering === "none" ? "" : `<span class="ps-ret__num" aria-hidden="true">${s.numbering === "01" && i < 9 ? "0" : ""}${i + 1}</span>`}<span class="ps-ret__label">${PS.esc(step)}</span></li>`).join("")}</ol>` : ""}
${line ? "" : link}</div>`;
    el.querySelector(".ps-ret__link")?.addEventListener("click", () => {
      if (!PS.preview && !ctx.design) PS.track(data, "interact");
    });
  },
]);
