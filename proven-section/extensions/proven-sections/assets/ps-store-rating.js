/* Store rating badge: the shop's overall score ("4.8 ★★★★★ Excellent ·
   12,400 reviews on Trustpilot"), typed in by the merchant. Modes: badge
   (below Add to cart, with up to 12 reviews), wide strip, or a floating tab in
   the bottom corner of every page that opens the reviews (PS.portal). */
(window.PSQ = window.PSQ || []).push([
  "store-rating",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const text = (value) => String(value ?? "").trim();
    const score = Math.max(0, Math.min(5, parseFloat(text(s.score).replace(",", ".")) || 0));
    const quotes = Array.from({ length: 12 }, (_, n) => [text(s[`quote_${n + 1}`]), text(s[`name_${n + 1}`]), s[`stars_${n + 1}`] ?? 5]).filter(([q]) => q);
    const mode = ["strip", "floating"].includes(s.mode) ? s.mode : "inline";
    PS.tokens(el, s);
    if (s.star_color) el.style.setProperty("--ps-rtg-star", s.star_color);

    const STAR = {
      heart: '<path d="M12 20.5s-8.5-5.1-8.5-11.2A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.5 2.9c0 6.1-8.5 11.2-8.5 11.2Z"/>',
      circle: '<circle cx="12" cy="12" r="8"/>',
    }[s.star_icon] || '<path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>';
    // Quote marks and the dash before the name (Capsule layout): CSS defaults unless changed.
    const Q = { low: "„“", angle: "«»", straight: '""', none: "" }[s.quote_marks];
    if (Q != null) ["--ps-qo", "--ps-qc"].forEach((v, i) => el.style.setProperty(v, JSON.stringify(Q[i] || "")));
    if (s.name_prefix != null && s.name_prefix !== "—") el.style.setProperty("--ps-np", JSON.stringify(text(s.name_prefix) ? `${text(s.name_prefix)}\u00a0` : ""));
    const stars = (value, size = "", label = `${text(s.score) || value} / 5`) => {
      const row = (cls) =>
        `<span class="${cls}">${'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'.concat(STAR, "</svg>").repeat(5)}</span>`;
      return `<span class="ps-rtg__stars ${size}" role="img" aria-label="${esc(label)}">${row("ps-rtg__stars-base")}<span class="ps-rtg__stars-fill" style="width:${(value / 5) * 100}%">${row("ps-rtg__stars-on")}</span></span>`;
    };
    const source = () => {
      if (s.source_logo) return `<img class="ps-rtg__logo" src="${esc(s.source_logo)}" alt="${esc(text(s.source) || "Reviews")}" width="88" height="20" loading="lazy">`;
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
      return fillCount(template).replace("\u0001", src);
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
    const quote = ([q, name, n]) =>
      `<figure class="ps-rtg__quote">${Number(n) > 0 ? stars(Math.min(5, Number(n)), "ps-rtg__stars--sm", `${n} / 5`) : ""}<blockquote>${esc(q)}</blockquote>${name ? `<figcaption>${esc(name)}</figcaption>` : ""}</figure>`;
    const track = (root) =>
      root.addEventListener("click", (event) => {
        if (event.target.closest("a, button")) PS.track(data, "interact");
      });

    if (mode !== "floating") {
      el.classList.add("ps-rtg", `ps-rtg--${mode}`);
      const showQuotes = s.show_quotes !== false && quotes.length;
      el.innerHTML = `<div class="ps-rtg__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">
        <div class="ps-rtg__top">${head()}${text(s.claim) ? `<p class="ps-rtg__claim">${esc(s.claim)}</p>` : ""}${link()}</div>
        ${showQuotes ? `<div class="ps-rtg__quotes" tabindex="0" role="group" aria-label="${esc(text(s.rating_label) || "Reviews")}">${quotes.map(quote).join("")}</div>` : ""}
      </div>`;
      track(el);
      return;
    }

    /* Floating tab: one per page, in a page-level layer. In the admin preview
       it sits in the block, opened, so the merchant sees the whole thing. */
    el.classList.add("ps-rtg");
    if (!PS.preview && document.querySelector('.ps-portal[data-ps-type="store-rating"]')) return;
    if (ctx.design && !PS.preview) {
      el.innerHTML = '<p class="ps-rtg__note">Store rating: the floating tab shows in the bottom corner of the page.</p>';
    }
    const layer = PS.preview ? el : PS.portal(el, "ps-rtg ps-rtg-float");
    if (PS.preview) el.classList.add("ps-rtg-float", "ps-rtg-float--preview");
    layer.classList.add(`ps-rtg-float--${s.side === "left" ? "left" : "right"}`);
    if (s.hide_mobile) layer.classList.add("ps-rtg-float--hide-mobile");
    const id = `${el.id || "ps-rtg"}-panel`;
    layer.innerHTML = `<div class="ps-rtg__panel" id="${id}" role="dialog" aria-label="${esc(text(s.rating_label) || "Reviews")}" hidden>
        <button type="button" class="ps-rtg__close" aria-label="${esc(text(s.close_label) || "Close")}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>
        ${head()}
        ${text(s.claim) ? `<p class="ps-rtg__claim">${esc(s.claim)}</p>` : ""}
        ${quotes.length ? `<div class="ps-rtg__slides" aria-live="polite">${quotes.map(quote).join("")}</div>` : ""}
        ${quotes.length > 1 ? `<div class="ps-rtg__dots">${quotes.map((_, i) => `<button type="button" aria-label="${i + 1} / ${quotes.length}"></button>`).join("")}</div>` : ""}
        ${link()}
      </div>
      <button type="button" class="ps-rtg__tab" aria-expanded="false" aria-controls="${id}">
        ${hasScore ? `${stars(score, "ps-rtg__stars--sm")}<span class="ps-rtg__tab-score">${esc(text(s.score))}</span>` : ""}<span class="ps-rtg__tab-count">${fillCount(text(s.summary).replace(/\s*\S*\s*\{source\}/, "") || "{count}")}</span>
      </button>`;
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
    track(layer);
    if (PS.preview) open(true, false);
  },
]);
