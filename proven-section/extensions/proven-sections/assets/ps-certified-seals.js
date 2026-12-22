/* Certified quality seals: 1-4 certificate or award seals with a short
   caption and a "What does this mean?" explanation, or one seal with its
   story (e.g. your lab). Seals can be limited to products with a tag. */
(window.PSQ = window.PSQ || []).push([
  "certified-seals",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const text = (value) => String(value ?? "").trim();
    const tags = (ctx.product?.tags || []).map((t) => t.toLowerCase());
    const loose = PS.preview || ctx.design;
    const seals = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({ n, img: text(s[`image_${n}`]), cap: text(s[`caption_${n}`]), info: text(s[`text_${n}`]), link: text(s[`link_${n}`]), tag: text(s[`tag_${n}`]).toLowerCase() }))
      .filter((seal) => (seal.img || seal.cap) && (!seal.tag || loose || tags.includes(seal.tag)));
    if (!seals.length) {
      el.style.display = "none";
      return;
    }
    PS.tokens(el, s);
    const feature = s.layout === "feature";
    el.classList.add("ps-sea", `ps-sea--${feature ? "feature" : "row"}`);
    el.style.setProperty("--ps-sea-size", `${Number(s.size) || 56}px`);

    // A drawn rosette for seals without an image.
    let rosette = "";
    for (let i = 0; i < 24; i++) {
      const r = i % 2 ? 26.5 : 30;
      const a = (Math.PI * i) / 12;
      rosette += `${i ? "L" : "M"}${(32 + r * Math.sin(a)).toFixed(1)} ${(32 - r * Math.cos(a)).toFixed(1)}`;
    }
    // The symbol in the drawn seal (when no seal image is uploaded): the tick, another icon or your own.
    const SYM = {
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      leaf: '<path d="M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
      shield: '<path d="M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z"/>',
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
    };
    const symName = s.seal_icon || "check";
    const sym = PS.isIconUrl(symName)
      ? `<image href="${esc(symName)}" x="20" y="20" width="24" height="24"/>`
      : SYM[symName]
        ? `<svg class="ps-sea__sym" x="20" y="20" width="24" height="24" viewBox="0 0 24 24">${SYM[symName]}</svg>`
        : symName === "none"
          ? ""
          : '<path d="m23.5 32.5 5.8 5.8 11.2-11.6"/>';
    const art = (seal, big) =>
      seal.img
        ? `<img class="ps-sea__img" src="${esc(seal.img)}" alt="${esc(seal.cap)}" width="${big ? 120 : 64}" height="${big ? 120 : 64}" loading="lazy">`
        : `<svg class="ps-sea__img ps-sea__art" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="${rosette}Z"/><circle cx="32" cy="32" r="19.5"/>${sym}</svg>`;
    const id = el.id || "ps-sea";
    const more = text(s.more_label) || "What does this mean?";
    const popovers = s.popovers !== false;
    const explain = (seal) => {
      if (!seal.info && !seal.link) return "";
      const link = seal.link ? ` <a class="ps-sea__link" href="${esc(seal.link)}">${esc(text(s.link_label) || "Learn more")}</a>` : "";
      if (!popovers) return `<p class="ps-sea__info">${esc(seal.info)}${link}</p>`;
      return `<button type="button" class="ps-sea__more" aria-expanded="false" aria-controls="${id}-pop-${seal.n}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/></svg>${esc(more)}</button>`;
    };
    // The explanations open below the row (one at a time), not inside a narrow column.
    const pop = (seal) =>
      popovers && (seal.info || seal.link)
        ? `<div class="ps-sea__pop" id="${id}-pop-${seal.n}" role="note" hidden><p><strong>${esc(seal.cap)}</strong> ${esc(seal.info)}${seal.link ? ` <a class="ps-sea__link" href="${esc(seal.link)}">${esc(text(s.link_label) || "Learn more")}</a>` : ""}</p></div>`
        : "";
    const card = (seal) =>
      `<li class="ps-sea__seal">${art(seal)}<div class="ps-sea__copy">${seal.cap ? `<p class="ps-sea__cap">${esc(seal.cap)}</p>` : ""}${explain(seal)}</div></li>`;
    const heading = text(s.heading) ? `<p class="ps-sea__heading ps-heading">${esc(s.heading)}</p>` : "";
    const surface = `ps-sea__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}`;

    if (feature) {
      const [main, ...rest] = seals;
      const link = main.link ? `<a class="ps-sea__link ps-sea__cta" href="${esc(main.link)}">${esc(text(s.link_label) || "Learn more")}</a>` : "";
      el.innerHTML = `<div class="${surface}">
        <div class="ps-sea__hero">${art(main, true)}</div>
        <div class="ps-sea__story">${heading || (main.cap ? `<p class="ps-sea__heading ps-heading">${esc(main.cap)}</p>` : "")}
          <p class="ps-sea__text">${esc(text(s.story) || main.info)}</p>${link}
          ${rest.length ? `<ul class="ps-sea__chips">${rest.map((seal) => `<li>${art(seal)}<span>${esc(seal.cap)}</span></li>`).join("")}</ul>` : ""}
        </div>
      </div>`;
    } else {
      el.innerHTML = `<div class="${surface}">${heading}<ul class="ps-sea__list">${seals.map(card).join("")}</ul>${seals.map(pop).join("")}</div>`;
    }

    // Popovers: one open at a time; Escape or a click elsewhere closes it.
    const buttons = [...el.querySelectorAll(".ps-sea__more")];
    const close = (except) =>
      buttons.forEach((button) => {
        if (button === except) return;
        button.setAttribute("aria-expanded", "false");
        el.querySelector(`#${CSS.escape(button.getAttribute("aria-controls"))}`).hidden = true;
      });
    buttons.forEach((button) =>
      button.addEventListener("click", () => {
        const pop = el.querySelector(`#${CSS.escape(button.getAttribute("aria-controls"))}`);
        const open = pop.hidden;
        close(button);
        pop.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
      }),
    );
    if (buttons.length) {
      document.addEventListener("click", (event) => !el.contains(event.target) && close());
      el.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        const open = buttons.find((button) => button.getAttribute("aria-expanded") === "true");
        close();
        open?.focus();
      });
    }
    el.addEventListener("click", (event) => event.target.closest("a, button") && PS.track(data, "interact"));
  },
]);
