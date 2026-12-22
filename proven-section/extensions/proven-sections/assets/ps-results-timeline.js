/* Results Timeline: 3 to 5 milestones ("Day 1 · Feel the difference" …),
   across on wide columns, top to bottom on narrow ones. Per product, the
   proven.timeline metafield ([{ label, title, text }]) wins over the
   widget's settings. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "results-timeline",
  (el, data, PS) => {
    const { s, ctx } = data;
    let meta = ctx.product?.mf?.timeline;
    if (typeof meta === "string") {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = null;
      }
    }
    let steps = Array.isArray(meta)
      ? meta.map((m) => ({ label: m.label || m.when || "", title: m.title || "", text: m.text || "" }))
      : Array.from({ length: 12 }, (_, i) => i + 1).map((i) => ({ label: s[`label_${i}`] || "", title: s[`title_${i}`] || "", text: s[`text_${i}`] || "", mark: s[`marker_${i}`] || "" }));
    steps = steps.filter((m) => m.label || m.title).slice(0, 12);
    if (!steps.length) return;

    PS.tokens(el, s);
    const dir = ["vertical", "horizontal"].includes(s.orientation) ? s.orientation : "auto";
    el.classList.add("ps-tml", `ps-tml--${dir}`);
    const esc = PS.esc;
    const IC = {
      check: "m6.5 12.4 3.6 3.6 7.4-7.6",
      star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z",
      heart: "M12 19s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 8.2a3.7 3.7 0 0 1 6.5 2.2C18.5 15 12 19 12 19Z",
      bolt: "M13 4 6 13h5l-1 7 7-9h-5z",
    };
    const tick =
      PS.iconImg(s.marker_icon) ||
      `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${IC[s.marker_icon] || IC.check}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const dot = (i) => (steps[i].mark ? esc(steps[i].mark) : s.marker === "check" ? tick : s.marker === "plain" ? "" : String(i + 1));

    const buyButton = () =>
      [...document.querySelectorAll('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]')].find(
        (node) => !node.closest(".ps"),
      );
    let action = "";
    if (s.button_label && s.button_link) action = `<a class="ps-tml__btn" href="${esc(s.button_link)}">${esc(s.button_label)}</a>`;
    else if (s.button_label && (buyButton() || PS.preview)) action = `<button type="button" class="ps-tml__btn">${esc(s.button_label)}</button>`;

    el.innerHTML = `<div class="ps-tml__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
${
  s.eyebrow || s.heading || s.subheading
    ? `<div class="ps-tml__head">${s.eyebrow ? `<p class="ps-tml__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
        s.heading ? `<h3 class="ps-tml__heading ps-heading">${esc(s.heading)}</h3>` : ""
      }${s.subheading ? `<p class="ps-tml__sub">${esc(s.subheading)}</p>` : ""}</div>`
    : ""
}
<ol class="ps-tml__list" style="--ps-n:${steps.length}">${steps
      .map(
        (m, i) => `<li class="ps-tml__step${i === steps.length - 1 ? " is-goal" : ""}" style="--ps-i:${i}">
<span class="ps-tml__dot" aria-hidden="true">${dot(i)}</span>
<span class="ps-tml__copy">${m.label ? `<span class="ps-tml__label">${esc(m.label)}</span>` : ""}${
          m.title ? `<b class="ps-tml__title">${esc(m.title)}</b>` : ""
        }${m.text ? `<span class="ps-tml__text">${esc(m.text)}</span>` : ""}</span>
</li>`,
      )
      .join("")}</ol>
${s.note || action ? `<div class="ps-tml__foot">${s.note ? `<p class="ps-tml__note">${esc(s.note)}</p>` : ""}${action}</div>` : ""}
</div>`;

    // Auto: across when the column is wide enough for the milestones, else
    // down. Across: always across; a narrow column (product buy box, phone)
    // gets a sideways scroll strip (classic look only, looks set their own).
    const min = Math.max(560, steps.length * 150);
    const strip = dir === "horizontal" && (!s.look || s.look === "classic");
    const fit = () => {
      const wide = el.clientWidth >= min;
      const across = dir === "horizontal" ? strip || el.clientWidth >= 480 : dir === "auto" && wide;
      el.classList.toggle("is-row", across);
      el.classList.toggle("is-scroll", strip && !wide);
    };
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(el);

    // The line fills in once the timeline is on screen.
    const list = el.querySelector(".ps-tml__list");
    if (PS.reducedMotion() || PS.preview) list.classList.add("is-in");
    else {
      list.classList.add("is-armed");
      PS.inView(list, () => list.classList.add("is-in"), { threshold: 0.35 });
    }

    const btn = el.querySelector(".ps-tml__btn");
    btn?.addEventListener("click", () => {
      if (!PS.preview && !ctx.design) PS.track(data, "interact");
      if (btn.tagName !== "BUTTON") return;
      const target = buyButton();
      if (!target) return;
      target.scrollIntoView({ behavior: PS.reducedMotion() ? "auto" : "smooth", block: "center" });
      setTimeout(() => target.focus({ preventScroll: true }), 450);
    });
  },
]);
