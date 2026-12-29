/* Store rating badge: the shop's overall score ("4.8 ★★★★★ Excellent ·
   12,400 reviews on Trustpilot"), typed in by the merchant. Modes: badge
   (below Add to cart, with up to 12 reviews), wide strip, or a floating tab in
   the bottom corner of every page that opens the reviews (PS.portal). */
(() => {
  const text = (value) => String(value ?? "").trim();
  const modeOf = (s) => (["strip", "floating"].includes(s.mode) ? s.mode : "inline");
  /** The floating tab's own classes (on its page-level layer; in the preview on the section itself). */
  const floating = (s) => `ps-rtg ps-rtg-float ps-rtg-float--${s.side === "left" ? "left" : "right"}${s.hide_mobile ? " ps-rtg-float--hide-mobile" : ""}`;

  /** The markup: the badge or strip, and the floating tab with its panel. */
  function parts({ s, id: root }, PS) {
    const esc = PS.esc;
    const score = Math.max(0, Math.min(5, parseFloat(text(s.score).replace(",", ".")) || 0));
    const quotes = Array.from({ length: 12 }, (_, n) => [text(s[`quote_${n + 1}`]), text(s[`name_${n + 1}`]), s[`stars_${n + 1}`] ?? 5, s[`avatar_${n + 1}`], s[`link_${n + 1}`]]).filter(([q]) => q);
    const STAR = {
      heart: '<path d="M12 20.5s-8.5-5.1-8.5-11.2A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.5 2.9c0 6.1-8.5 11.2-8.5 11.2Z"/>',
      circle: '<circle cx="12" cy="12" r="8"/>',
    }[s.star_icon] || '<path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>';
    const stars = (value, size = "", label = `${text(s.score) || value} / 5`) => {
      const row = (cls) =>
        `<span class="${cls}">${'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'.concat(STAR, "</svg>").repeat(5)}</span>`;
      return `<span class="ps-rtg__stars ${size}" role="img" aria-label="${esc(label)}">${row("ps-rtg__stars-base")}<span class="ps-rtg__stars-fill" style="width:${(value / 5) * 100}%">${row("ps-rtg__stars-on")}</span></span>`;
    };
    const source = () => {
      if (s.source_logo) return `<img class="ps-rtg__logo" src="${esc(PS.sized(s.source_logo, 360))}" alt="${esc(text(s.source) || "Reviews")}" width="88" height="20" loading="lazy">`;
      return text(s.source) ? `<b class="ps-rtg__source">${esc(s.source)}</b>` : "";
    };
    // No review count typed in: "{count} reviews on X" reads "Reviews on X".
    const fillCount = (t) => {
      if (!text(s.count)) t = t.replace(/\{count\}\s*/g, "").trim().replace(/^./, (c) => c.toUpperCase());
      return PS.fill(t, { count: text(s.count), source: "\u0001" });
    };
    const summary = () => {
      let template = text(s.summary) || "{count}";
      const src = source();
      if (!src) template = template.replace(/\s*\S*\s*\{source\}/, "");
      return fillCount(template).replace("\u0001", () => src);
    };
    const link = () =>
      text(s.link_label) && text(s.link_url)
        ? `<a class="ps-rtg__link" href="${esc(s.link_url)}">${esc(s.link_label)}${s.link_arrow === false ? "" : '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.5 12h15M13.5 6l6 6-6 6"/></svg>'}</a>`
        : "";
    // No rating typed in: the store leaves the score and stars out; the editor preview says what's missing.
    const hasScore = score > 0;
    const scoreHtml = hasScore
      ? `<span class="ps-rtg__score">${esc(text(s.score))}</span>`
      : PS.preview
        ? `<span class="ps-rtg__score ps-rtg__score--missing">[Add your rating]</span>`
        : "";
    const head = () => `<div class="ps-rtg__head">
        ${scoreHtml}
        <span class="ps-rtg__meta">
          <span class="ps-rtg__line">${text(s.rating_label) ? `<strong class="ps-rtg__word">${esc(s.rating_label)}</strong>` : ""}${hasScore ? stars(score) : ""}</span>
          <span class="ps-rtg__count">${summary()}</span>
        </span>
      </div>`;
    // The review's link is on the name; without a name, on the review itself.
    const quote = ([q, name, n, face, link]) =>
      `<figure class="ps-rtg__quote">${Number(n) > 0 ? stars(Math.min(5, Number(n)), "ps-rtg__stars--sm", `${n} / 5`) : ""}<blockquote>${PS.linked(esc(q), name ? "" : link)}</blockquote>${name || face ? `<figcaption${face ? ' class="has-face"' : ""}>${face ? `<img class="ps-rtg__face" src="${esc(PS.sized(face, 120))}" alt="" width="32" height="32" loading="lazy">` : ""}${PS.linked(esc(name), name && link)}</figcaption>` : ""}</figure>`;

    const claim = text(s.claim) ? `<p class="ps-rtg__claim">${esc(s.claim)}</p>` : "";
    const box = () => {
      const showQuotes = s.show_quotes !== false && quotes.length;
      return `<div class="ps-rtg__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">
        <div class="ps-rtg__top">${head()}${claim}${link()}</div>
        ${showQuotes ? `<div class="ps-rtg__quotes" tabindex="0" role="group" aria-label="${esc(text(s.rating_label) || "Reviews")}">${quotes.map(quote).join("")}</div>` : ""}
      </div>`;
    };
    const tab = () => {
      const id = `${root || "ps-rtg"}-panel`;
      return `<div class="ps-rtg__panel" id="${id}" role="dialog" aria-label="${esc(text(s.rating_label) || "Reviews")}" hidden>
        <button type="button" class="ps-rtg__close" aria-label="${esc(text(s.close_label) || "Close")}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>
        ${head()}
        ${claim}
        ${quotes.length ? `<div class="ps-rtg__slides" aria-live="polite">${quotes.map(quote).join("")}</div>` : ""}
        ${quotes.length > 1 ? `<div class="ps-rtg__dots">${quotes.map((_, i) => `<button type="button" aria-label="${i + 1} / ${quotes.length}"></button>`).join("")}</div>` : ""}
        ${link()}
      </div>
      <button type="button" class="ps-rtg__tab" aria-expanded="false" aria-controls="${id}">
        ${hasScore ? `${stars(score, "ps-rtg__stars--sm")}<span class="ps-rtg__tab-score">${esc(text(s.score))}</span>` : ""}<span class="ps-rtg__tab-count">${fillCount(text(s.summary).replace(/\s*\S*\s*\{source\}/, "") || "{count}")}</span>
      </button>`;
    };
    return { box, tab };
  }

  function openable(layer, PS) {
    const panel = layer.querySelector(".ps-rtg__panel");
    const tab = layer.querySelector(".ps-rtg__tab");
    const slides = [...layer.querySelectorAll(".ps-rtg__quote")];
    const dots = [...layer.querySelectorAll(".ps-rtg__dots button")];
    let current = 0;
    let timer = null;
    const show = (index) => {
      current = (index + slides.length) % slides.length;
      slides.forEach((slide, i) => (slide.hidden = i !== current));
      dots.forEach((dot, i) => dot.setAttribute("aria-current", i === current ? "true" : "false"));
    };
    const stop = () => clearInterval(timer);
    const start = () => {
      stop();
      if (slides.length > 1 && !PS.reducedMotion()) timer = setInterval(() => show(current + 1), 10000);
    };
    const open = (yes, focus = true) => {
      panel.hidden = !yes;
      tab.setAttribute("aria-expanded", String(yes));
      layer.classList.toggle("is-open", yes);
      if (yes) {
        start();
        if (focus) panel.querySelector(".ps-rtg__close").focus();
      } else {
        stop();
        if (focus) tab.focus();
      }
    };
    if (slides.length) show(0);
    dots.forEach((dot, i) => dot.addEventListener("click", () => (show(i), start())));
    panel.addEventListener("mouseenter", stop);
    panel.addEventListener("mouseleave", () => !panel.hidden && start());
    tab.addEventListener("click", () => open(panel.hidden));
    panel.querySelector(".ps-rtg__close").addEventListener("click", () => open(false));
    layer.addEventListener("keydown", (event) => event.key === "Escape" && !panel.hidden && open(false));
    document.addEventListener("click", (event) => {
      if (!panel.hidden && !layer.contains(event.target) && !PS.preview) open(false, false);
    });
    if (PS.preview) open(true, false);
  }

  (window.PSQ = window.PSQ || []).push([
    "store-rating",
    {
      interact: false, // links and buttons only, see mount()
      cls: ({ s }, PS) => {
        const mode = modeOf(s);
        if (mode !== "floating") return `ps-rtg ps-rtg--${mode}`;
        return PS.preview ? `${floating(s)} ps-rtg-float--preview` : "ps-rtg";
      },
      style({ s }, PS) {
        let css = PS.style(s);
        if (s.star_color) css += `--ps-rtg-star: ${s.star_color}; `;
        // Quote marks and the dash before the name (Capsule layout): CSS defaults unless changed.
        const marks = { low: "„“", angle: "«»", straight: '""', none: "" }[s.quote_marks];
        if (marks != null) css += `--ps-qo: ${JSON.stringify(marks[0] || "")}; --ps-qc: ${JSON.stringify(marks[1] || "")}; `;
        if (s.name_prefix != null && s.name_prefix !== "—") css += `--ps-np: ${JSON.stringify(text(s.name_prefix) ? `${text(s.name_prefix)}\u00a0` : "")}; `;
        return css;
      },
      html(data, PS) {
        if (modeOf(data.s) !== "floating") return parts(data, PS).box();
        // The floating tab is a page-level layer (mount). In the admin preview it sits in the block, opened.
        if (PS.preview) return parts(data, PS).tab();
        return data.ctx.design ? '<p class="ps-rtg__note">Store rating: the floating tab shows in the bottom corner of the page.</p>' : "";
      },
      mount(el, data, PS) {
        let layer = el;
        if (modeOf(data.s) === "floating") {
          // One per page.
          if (!PS.preview && document.querySelector('.ps-portal[data-ps-type="store-rating"]')) return;
          if (!PS.preview) {
            layer = PS.portal(el, floating(data.s));
            layer.innerHTML = parts(data, PS).tab();
          }
          openable(layer, PS);
        }
        layer.addEventListener("click", (event) => {
          if (event.target.closest("a, button")) PS.track(data, "interact");
        });
      },
    },
  ]);
})();
