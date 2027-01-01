/* Expert Pick: a named expert (face, credential, quote) as a card, or one
   "Recommended by" line for under the buy button. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const TICKS = {
    shield: "M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z",
    star: "m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z",
    award: "M12 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8.6 13.4l-1.6 7.1 5-2.6 5 2.6-1.6-7.1",
    heart: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z",
  };
  const isCompact = (s) => s.layout === "compact";
  // The sample expert never goes live: shoppers only see a real person.
  const isSample = (s) => s.name === "Dr. Lena Weber";
  const shows = ({ s, ctx }, PS) => !!(s.name || s.quote) && (!isSample(s) || PS.preview || !!ctx.design);
  /** The theme's Add to cart button. */
  const buyButton = () =>
    [...document.querySelectorAll('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]')].find((node) => !node.closest(".ps"));

  function html(data, PS) {
    if (!shows(data, PS)) return "";
    const { s } = data;
    const esc = PS.esc;
    const compact = isCompact(s);
    const name = s.name || "";
    const surface = `ps-surface${s.show_border ? " ps-surface--bordered" : ""}`;
    const check =
      PS.iconImg(s.badge_icon, "ps-expert__tick") ||
      `<svg class="ps-expert__tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${TICKS[s.badge_icon] || "m6.5 12.4 3.6 3.6 7.4-7.6"}" fill="none" stroke="currentColor" stroke-width="${TICKS[s.badge_icon] ? 2 : 2.6}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const initials = name
      .split(/\s+/)
      .filter((part) => /^\p{L}/u.test(part))
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
    const size = compact ? 80 : 192;
    const face = `<span class="ps-expert__face">${
      s.portrait
        ? `<img class="ps-expert__img" src="${esc(PS.sized(s.portrait, 400))}" alt="${esc(name)}" width="${size}" height="${size}" loading="lazy">`
        : `<span class="ps-expert__initials" aria-hidden="true">${esc(initials || "★")}</span>`
    }${s.show_badge ? `<span class="ps-expert__badge" title="${esc(s.badge_label)}">${check}</span>` : ""}</span>`;
    const logo = s.logo ? `<img class="ps-expert__logo" src="${esc(PS.sized(s.logo, 480))}" alt="${esc(s.logo_alt)}" width="160" height="48" loading="lazy">` : "";
    const cred = s.credential ? `<span class="ps-expert__cred">${esc(s.credential)}</span>` : "";

    if (compact) {
      const line = PS.fill(s.compact_text || "Recommended by {name}", { name: "\u0001" }).replace("\u0001", () => `<b>${PS.linked(esc(name), s.name_link)}</b>`);
      return `<div class="ps-expert__line ${surface}">${face}<p class="ps-expert__text"><span>${line}</span>${cred}</p>${logo}</div>${note(data, PS)}`;
    }
    // Opens a page, or scrolls to the theme's Add to cart (mount() takes it out where there is none).
    let action = "";
    if (s.button_label) {
      action = s.button_link
        ? `<a class="ps-expert__btn" href="${esc(s.button_link)}">${esc(s.button_label)}</a>`
        : `<button type="button" class="ps-expert__btn">${esc(s.button_label)}</button>`;
    }
    return `<figure class="ps-expert__card ${surface}">
${face}
<div class="ps-expert__body">
${s.eyebrow ? `<p class="ps-expert__eyebrow">${esc(s.eyebrow)}</p>` : ""}
${s.quote ? `<blockquote class="ps-expert__quote ps-heading"><p>${esc(s.quote)}</p></blockquote>` : ""}
<figcaption class="ps-expert__by"><span class="ps-expert__name">${PS.linked(esc(name), name && s.name_link)}${
      s.show_badge && s.badge_label ? ` <span class="ps-expert__verified">${esc(s.badge_label)}</span>` : ""
    }</span>${cred}</figcaption>
${action || logo ? `<div class="ps-expert__foot">${action}${logo}</div>` : ""}
</div>
</figure>${note(data, PS)}`;
  }
  const note = ({ s, ctx }) =>
    isSample(s) && ctx.design
      ? '<p class="ps-expert__note">Sample expert: shoppers won\'t see this until you enter a real expert in the ELX: Sections, Cart & Bundles app.</p>'
      : "";

  (window.PSQ = window.PSQ || []).push([
    "expert-pick",
    {
      cls: (data, PS) => (shows(data, PS) ? `ps-expert ps-expert--${isCompact(data.s) ? "compact" : "card"}` : ""),
      style(data, PS) {
        if (!shows(data, PS)) return "";
        // Quote marks: CSS draws curly ones unless the merchant picked others.
        const marks = { low: "„“", angle: "«»", straight: '""', none: "" }[data.s.quote_marks];
        return PS.style(data.s) + (marks == null ? "" : `--ps-qo: ${JSON.stringify(marks[0] || "")}; --ps-qc: ${JSON.stringify(marks[1] || "")}; `);
      },
      html,
      mount(el, data, PS) {
        const button = el.querySelector("button.ps-expert__btn");
        if (!button) return;
        if (!PS.preview && !buyButton()) {
          const foot = button.parentNode;
          button.remove();
          if (!foot.children.length) foot.remove();
          return;
        }
        button.addEventListener("click", () => {
          const target = buyButton();
          if (!target) return;
          PS.scrollTo(target);
          setTimeout(() => target.focus({ preventScroll: true }), 450);
        });
      },
    },
  ]);
})();
