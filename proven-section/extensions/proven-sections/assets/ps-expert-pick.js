/* Expert Pick: a named expert (face, credential, quote) as a card, or one
   "Recommended by" line for under the buy button. Per product, the
   proven.expert metafield ({ name, credential, quote, image }) wins over the
   widget's settings. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "expert-pick",
  (el, data, PS) => {
    const { s, ctx } = data;
    let meta = ctx.product?.mf?.expert;
    if (typeof meta === "string") {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = null;
      }
    }
    if (!meta || typeof meta !== "object") meta = {};
    // A product's own expert replaces the widget's expert as a whole.
    const own = !!meta.name;
    const pick = (key, alt) => (own ? meta[key] : s[alt || key]) || "";
    const name = pick("name");
    const cred = own ? meta.credential || meta.role || "" : s.credential || "";
    const quote = pick("quote");
    const image = pick("image", "portrait");
    if (!name && !quote) return;
    // The sample expert never goes live: shoppers only see a real person.
    const sample = !own && name === "Dr. Lena Weber";
    if (sample && !PS.preview && !ctx.design) return;

    PS.tokens(el, s);
    const compact = s.layout === "compact";
    el.classList.add("ps-expert", `ps-expert--${compact ? "compact" : "card"}`);

    const TICKS = {
      shield: "M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z",
      star: "m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z",
      award: "M12 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8.6 13.4l-1.6 7.1 5-2.6 5 2.6-1.6-7.1",
      heart: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z",
    };
    const check =
      PS.iconImg(s.badge_icon, "ps-expert__tick") ||
      `<svg class="ps-expert__tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${TICKS[s.badge_icon] || "m6.5 12.4 3.6 3.6 7.4-7.6"}" fill="none" stroke="currentColor" stroke-width="${TICKS[s.badge_icon] ? 2 : 2.6}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    // Quote marks: CSS draws curly ones unless the merchant picked others.
    const Q = { low: "„“", angle: "«»", straight: '""', none: "" }[s.quote_marks];
    if (Q != null) ["--ps-qo", "--ps-qc"].forEach((v, i) => el.style.setProperty(v, JSON.stringify(Q[i] || "")));
    const initials = name
      .split(/\s+/)
      .filter((part) => /^\p{L}/u.test(part))
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
    const size = compact ? 80 : 192;
    const face = `<span class="ps-expert__face">${
      image
        ? `<img class="ps-expert__img" src="${PS.esc(image)}" alt="${PS.esc(name)}" width="${size}" height="${size}" loading="lazy">`
        : `<span class="ps-expert__initials" aria-hidden="true">${PS.esc(initials || "★")}</span>`
    }${s.show_badge ? `<span class="ps-expert__badge" title="${PS.esc(s.badge_label)}">${check}</span>` : ""}</span>`;
    const logo = s.logo
      ? `<img class="ps-expert__logo" src="${PS.esc(s.logo)}" alt="${PS.esc(s.logo_alt || "")}" width="160" height="48" loading="lazy">`
      : "";

    // The button scrolls to the theme's Add to cart, or opens a page.
    const buyButton = () =>
      [...document.querySelectorAll('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]')].find(
        (node) => !node.closest(".ps"),
      );
    let action = "";
    if (s.button_label && s.button_link) {
      action = `<a class="ps-expert__btn" href="${PS.esc(s.button_link)}">${PS.esc(s.button_label)}</a>`;
    } else if (s.button_label && (buyButton() || PS.preview)) {
      action = `<button type="button" class="ps-expert__btn">${PS.esc(s.button_label)}</button>`;
    }

    if (compact) {
      const line = PS.fill(s.compact_text || "Recommended by {name}", { name: "\u0001" }).replace(
        "\u0001",
        `<b>${PS.esc(name)}</b>`,
      );
      el.innerHTML = `<div class="ps-expert__line ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${face}<p class="ps-expert__text"><span>${line}</span>${
        cred ? `<span class="ps-expert__cred">${PS.esc(cred)}</span>` : ""
      }</p>${logo}</div>`;
    } else {
      el.innerHTML = `<figure class="ps-expert__card ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
${face}
<div class="ps-expert__body">
${s.eyebrow ? `<p class="ps-expert__eyebrow">${PS.esc(s.eyebrow)}</p>` : ""}
${quote ? `<blockquote class="ps-expert__quote ps-heading"><p>${PS.esc(quote)}</p></blockquote>` : ""}
<figcaption class="ps-expert__by"><span class="ps-expert__name">${PS.esc(name)}${
        s.show_badge && s.badge_label ? ` <span class="ps-expert__verified">${PS.esc(s.badge_label)}</span>` : ""
      }</span>${cred ? `<span class="ps-expert__cred">${PS.esc(cred)}</span>` : ""}</figcaption>
${action || logo ? `<div class="ps-expert__foot">${action}${logo}</div>` : ""}
</div>
</figure>`;
    }

    if (sample && ctx.design) {
      el.insertAdjacentHTML(
        "beforeend",
        '<p class="ps-expert__note">Sample expert: shoppers won\'t see this until you enter a real expert in the ELX - Proven Section app.</p>',
      );
    }

    const btn = el.querySelector(".ps-expert__btn");
    if (!btn) return;
    btn.addEventListener("click", () => {
      if (!PS.preview && !ctx.design) PS.track(data, "interact");
      if (btn.tagName !== "BUTTON") return;
      const target = buyButton();
      if (!target) return;
      target.scrollIntoView({ behavior: PS.reducedMotion() ? "auto" : "smooth", block: "center" });
      setTimeout(() => target.focus({ preventScroll: true }), 450);
    });
  },
]);
