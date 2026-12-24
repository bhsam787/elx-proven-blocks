/* Certified quality seals: up to 12 certificate or award seals with a short
   caption and a "What does this mean?" explanation, or one seal with its
   story (e.g. your lab). Seals can be limited to products with a tag. */
(() => {
  const text = (value) => String(value ?? "").trim();

  /** The seals this product shows. Previews and the theme editor also show the ones limited to a tag. */
  function sealsOf({ s, ctx }, PS) {
    const allowed = (tag) => !tag || PS.preview || ctx.design || (ctx.product?.tags || []).some((t) => t.toLowerCase() === tag);
    return Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({ n, img: text(s[`image_${n}`]), cap: text(s[`caption_${n}`]), info: text(s[`text_${n}`]), link: text(s[`link_${n}`]), tag: text(s[`tag_${n}`]).toLowerCase() }))
      .filter((seal) => (seal.img || seal.cap) && allowed(seal.tag));
  }

  // A drawn rosette for seals without an image.
  let rosette = "";
  for (let i = 0; i < 24; i++) {
    const r = i % 2 ? 26.5 : 30;
    const a = (Math.PI * i) / 12;
    rosette += `${i ? "L" : "M"}${(32 + r * Math.sin(a)).toFixed(1)} ${(32 - r * Math.cos(a)).toFixed(1)}`;
  }
  /** The symbol in the drawn seal: the tick, another icon or an uploaded one. */
  function symbol(name, PS) {
    if (name === "none") return "";
    if (PS.isIconUrl(name)) return `<image href="${PS.esc(name)}" x="20" y="20" width="24" height="24"/>`;
    if (!["star", "leaf", "shield", "heart", "award"].includes(name)) return '<path d="m23.5 32.5 5.8 5.8 11.2-11.6"/>';
    // The shield without the tick that ps-core.js draws in it.
    const paths = name === "shield" ? '<path d="M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z"/>' : PS.icon(name).replace(/<\/?svg[^>]*>/g, "");
    return `<svg class="ps-sea__sym" x="20" y="20" width="24" height="24" viewBox="0 0 24 24">${paths}</svg>`;
  }

  function html(data, PS) {
    const { s, id } = data;
    const esc = PS.esc;
    const seals = sealsOf(data, PS);
    if (!seals.length) return "";
    const sym = symbol(s.seal_icon, PS);
    const art = (seal, size = 64) =>
      seal.img
        ? `<img class="ps-sea__img" src="${esc(PS.sized(seal.img, 360))}" alt="${esc(seal.cap)}" width="${size}" height="${size}" loading="lazy">`
        : `<svg class="ps-sea__img ps-sea__art" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="${rosette}Z"/><circle cx="32" cy="32" r="19.5"/>${sym}</svg>`;
    const link = (seal, cls = "") => (seal.link ? `<a class="ps-sea__link${cls}" href="${esc(seal.link)}">${esc(text(s.link_label) || "Learn more")}</a>` : "");
    const popovers = s.popovers !== false;
    const explain = (seal) => {
      if (!seal.info && !seal.link) return "";
      if (!popovers) return `<p class="ps-sea__info">${esc(seal.info)} ${link(seal)}</p>`;
      return `<button type="button" class="ps-sea__more" aria-expanded="false" aria-controls="${id}-pop-${seal.n}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/></svg>${esc(text(s.more_label) || "What does this mean?")}</button>`;
    };
    // The explanations open below the row (one at a time), not inside a narrow column.
    const pop = (seal) =>
      popovers && (seal.info || seal.link)
        ? `<div class="ps-sea__pop" id="${id}-pop-${seal.n}" role="note" hidden><p><strong>${esc(seal.cap)}</strong> ${esc(seal.info)} ${link(seal)}</p></div>`
        : "";
    const card = (seal) =>
      `<li class="ps-sea__seal">${art(seal)}<div class="ps-sea__copy">${seal.cap ? `<p class="ps-sea__cap">${esc(seal.cap)}</p>` : ""}${explain(seal)}</div></li>`;
    const title = (value) => (value ? `<p class="ps-sea__heading ps-heading">${esc(value)}</p>` : "");
    const [main, ...rest] = seals;
    const inner =
      s.layout === "feature"
        ? `<div class="ps-sea__hero">${art(main, 120)}</div>
        <div class="ps-sea__story">${title(text(s.heading) || main.cap)}
          <p class="ps-sea__text">${esc(text(s.story) || main.info)}</p>${link(main, " ps-sea__cta")}
          ${rest.length ? `<ul class="ps-sea__chips">${rest.map((seal) => `<li>${art(seal)}<span>${esc(seal.cap)}</span></li>`).join("")}</ul>` : ""}
        </div>`
        : `${title(text(s.heading))}<ul class="ps-sea__list">${seals.map(card).join("")}</ul>${seals.map(pop).join("")}`;
    return `<div class="ps-sea__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">${inner}</div>`;
  }

  /** The explanations: one open at a time; Escape or a click elsewhere closes it. */
  function mount(el) {
    const buttons = [...el.querySelectorAll(".ps-sea__more")];
    if (!buttons.length) return;
    const pops = [...el.querySelectorAll(".ps-sea__pop")];
    const open = (index) =>
      buttons.forEach((button, i) => {
        button.setAttribute("aria-expanded", String(i === index));
        pops[i].hidden = i !== index;
      });
    const current = () => pops.findIndex((pop) => !pop.hidden);
    buttons.forEach((button, i) => button.addEventListener("click", () => open(current() === i ? -1 : i)));
    document.addEventListener("click", (event) => !el.contains(event.target) && current() >= 0 && open(-1));
    el.addEventListener("keydown", (event) => {
      const index = current();
      if (event.key !== "Escape" || index < 0) return;
      open(-1);
      buttons[index].focus();
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "certified-seals",
    {
      cls: (data, PS) => (sealsOf(data, PS).length ? `ps-sea ps-sea--${data.s.layout === "feature" ? "feature" : "row"}` : ""),
      style: (data, PS) => (sealsOf(data, PS).length ? `${PS.style(data.s)}--ps-sea-size: ${Number(data.s.size) || 56}px; ` : "display: none"),
      html,
      mount,
    },
  ]);
})();
