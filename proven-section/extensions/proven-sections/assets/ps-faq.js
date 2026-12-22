/* FAQ Section: up to 12 Q&As by topic, live search, accordion, deep links
   (#<block id>-q3), FAQPage JSON-LD. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "faq",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const items = [];
    // Content source "Product metafield": proven.faq, one "Question | Answer" per line.
    const mf = s.source === "mf" && String(ctx.product?.mf?.faq || "").trim();
    if (mf)
      mf.split(/\r?\n/).forEach((line, i) => {
        const [q, ...a] = line.split("|");
        if (q.trim()) items.push({ q: q.trim(), a: a.join("|").trim(), t: "", m: s[`marker_${i + 1}`] });
      });
    else
      for (let i = 1; i <= 12; i++) {
        const q = String(s[`question_${i}`] || "").trim();
        const a = String(s[`answer_${i}`] || "").trim();
        if (q && a) items.push({ q, a, t: String(s[`topic_${i}`] || "").trim(), m: s[`marker_${i}`] });
      }
    if (!items.length) return;
    PS.tokens(el, s);
    const id = el.id || `ps-faq-${data.block}`;
    const live = !PS.preview && !ctx.design;

    // Answers: plain text with paragraphs, line breaks, [links](url) and **bold**.
    const safeUrl = (u) => (/^(https?:|mailto:|tel:|\/|#)/i.test(u) ? u : "#");
    const rx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rich = (text) =>
      esc(text)
        .split(/\n\s*\n/)
        .map(
          (p) =>
            `<p>${p
              .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${safeUrl(u.replace(/&amp;/g, "&"))}">${t}</a>`)
              .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
              .replace(/\n/g, "<br>")}</p>`,
        )
        .join("");
    const plain = (text) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*/g, "");

    const topics = [...new Set(items.map((m) => m.t).filter(Boolean))];
    const style = topics.length ? s.topic_style || "tabs" : "none";
    const filter = style === "tabs" || style === "pills";
    const allLabel = String(s.all_label || "").trim();
    let topic = filter && !allLabel ? topics[0] : "";
    let query = "";
    const many = s.open_mode === "many";
    const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const icon = svg(s.icon_style === "chevron" ? '<path d="m6 9 6 6 6-6"/>' : '<path d="M5 12h14"/><path class="ps-faq__v" d="M12 5v14"/>');
    const linkIcon = svg('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>');

    const cl = (on, c) => on && el.classList.add(`ps-faq--${c}`);
    el.classList.add("ps-faq");
    cl(1, s.item_style === "cards" ? "cards" : "lines");
    cl(1, s.icon_style === "chevron" ? "chevron" : "plus");
    cl(s.head_position === "side", "side");
    cl(s.align === "center" && s.head_position !== "side", "center");
    cl(s.columns === "2", "two");
    cl(s.image_position === "right", "img-right");
    cl(s.numbering, `n-${s.numbering}`);
    if (s.tile_symbol) el.style.setProperty("--ps-faq-q", JSON.stringify(String(s.tile_symbol)));

    const head =
      s.eyebrow || s.heading || s.subheading
        ? `<div class="ps-faq__head">${s.eyebrow ? `<p class="ps-faq__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
            s.heading ? `<h2 class="ps-faq__heading ps-heading">${esc(s.heading)}</h2>` : ""
          }${s.subheading ? `<p class="ps-faq__sub">${esc(s.subheading)}</p>` : ""}</div>`
        : "";
    const chips = filter
      ? `<div class="ps-faq__topics ps-faq__topics--${style}" role="group" aria-label="Topics">${(allLabel ? [["", allLabel]] : [])
          .concat(topics.map((t) => [t, t]))
          .map(([v, l]) => `<button type="button" class="ps-faq__topic" data-t="${esc(v)}" aria-pressed="false">${esc(l)}</button>`)
          .join("")}</div>`
      : "";
    const ph = esc(s.search_placeholder || "Search questions");
    const search = s.search
      ? `<div class="ps-faq__search">${svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>')}<input class="ps-faq__input" type="search" placeholder="${ph}" aria-label="${ph}" aria-controls="${id}-list" autocomplete="off"></div>`
      : "";
    const cta = s.cta_heading
      ? `<div class="ps-faq__cta"><div class="ps-faq__cta-copy"><p class="ps-faq__cta-title ps-heading">${esc(s.cta_heading)}</p>${
          s.cta_text ? `<p class="ps-faq__cta-text">${esc(s.cta_text)}</p>` : ""
        }</div>${s.button_label && s.button_link ? `<a class="ps-faq__btn" href="${esc(s.button_link)}">${esc(s.button_label)}</a>` : ""}</div>`
      : "";
    const img = s.image
      ? `<div class="ps-faq__media"><img class="ps-faq__img" src="${esc(s.image)}" alt="${esc(s.image_alt || "")}" width="800" height="1000" loading="lazy"></div>`
      : "";

    el.innerHTML = `<div class="ps-faq__wrap ps-surface${img ? " has-media" : ""}">${img}<div class="ps-faq__main">${head}<div class="ps-faq__body">${
      chips || search ? `<div class="ps-faq__tools">${chips}${search}</div>` : ""
    }<div class="ps-faq__list" id="${id}-list"></div><p class="ps-faq__empty" hidden></p><p class="ps-visually-hidden" aria-live="polite"></p>${cta}</div></div></div>`;

    const list = el.querySelector(".ps-faq__list");
    const empty = el.querySelector(".ps-faq__empty");
    const status = empty.nextElementSibling;
    const copyL = esc(s.copy_label || "Copy link");
    const nodes = items.map((m, i) => {
      const n = i + 1;
      const node = document.createElement("div");
      node.className = "ps-faq__item";
      node.id = `${id}-q${n}`;
      node.innerHTML = `<h3 class="ps-faq__q"><button type="button" class="ps-faq__toggle" id="${id}-b${n}"${m.m ? ` data-n="${esc(m.m)}"` : ""} aria-expanded="false" aria-controls="${id}-a${n}"><span class="ps-faq__qtext"></span><span class="ps-faq__icon">${icon}</span></button></h3><div class="ps-faq__panel" id="${id}-a${n}" role="region" aria-labelledby="${id}-b${n}"><div class="ps-faq__inner"><div class="ps-faq__a">${rich(
        m.a,
      )}</div>${
        s.show_links ? `<button type="button" class="ps-faq__copy" data-n="${n}" aria-label="${copyL}">${linkIcon}<span>${copyL}</span></button>` : ""
      }</div></div>`;
      [node.btn, node.qtext] = node.querySelectorAll("button, span");
      node.panel = node.lastChild;
      node.t = m.t;
      node.q = m.q;
      node.hay = `${m.q} ${plain(m.a)} ${m.t}`.toLowerCase();
      return node;
    });
    const set = (node, open) => {
      node.classList.toggle("is-open", open);
      node.btn.setAttribute("aria-expanded", String(open));
      node.panel.inert = !open;
    };
    nodes.forEach((node) => set(node, false));

    const draw = () => {
      const q = query.toLowerCase();
      const shown = nodes.filter((node) => (q ? node.hay.includes(q) : !topic || node.t === topic));
      el.querySelectorAll(".ps-faq__topic").forEach((b) => b.setAttribute("aria-pressed", String(!q && b.dataset.t === topic)));
      const hit = q && new RegExp(`(${rx(esc(query))})`, "gi");
      nodes.forEach((node) => (node.qtext.innerHTML = hit ? esc(node.q).replace(hit, "<mark>$1</mark>") : esc(node.q)));
      if (style === "headings" && !q) shown.sort((a, b) => (topics.indexOf(a.t) + 1 || 99) - (topics.indexOf(b.t) + 1 || 99));
      list.textContent = "";
      const cols = s.columns === "2" && shown.length > 1 ? 2 : 1;
      const half = Math.ceil(shown.length / cols);
      for (let c = 0; c < cols; c++) {
        const col = document.createElement("div");
        col.className = "ps-faq__col";
        let last = null;
        shown.slice(c * half, (c + 1) * half).forEach((node) => {
          if (style === "headings" && !q && node.t && node.t !== last) {
            const h = document.createElement("p");
            h.className = "ps-faq__group ps-heading";
            h.textContent = node.t;
            col.append(h);
          }
          last = node.t;
          col.append(node);
        });
        list.append(col);
      }
      empty.hidden = !!shown.length;
      if (!shown.length) empty.textContent = (s.no_results || "No results for {query}").replace("{query}", query);
      status.textContent = q ? `${shown.length} ${shown.length === 1 ? "answer" : "answers"}` : "";
    };

    const open = (node, on = !node.classList.contains("is-open")) => {
      if (on && !many) nodes.forEach((other) => other !== node && set(other, false));
      set(node, on);
    };
    if (s.first_open) set(nodes[0], true);
    draw();

    // Edge fades on a topic row that scrolls sideways (RTL: scrollLeft runs 0 → -max, the sides swap).
    const strip = el.querySelector(".ps-faq__topics");
    if (strip) {
      const fade = () => {
        const max = strip.scrollWidth - strip.clientWidth;
        const x = Math.abs(strip.scrollLeft);
        const rtl = getComputedStyle(strip).direction === "rtl";
        const before = x > 2;
        const after = max > 2 && x < max - 2;
        strip.classList.toggle("is-fade-l", rtl ? after : before);
        strip.classList.toggle("is-fade-r", rtl ? before : after);
      };
      strip.addEventListener("scroll", fade, { passive: true });
      if (window.ResizeObserver) new ResizeObserver(fade).observe(strip);
      fade();
    }

    const input = el.querySelector(".ps-faq__input");
    const reset = (t) => {
      topic = t;
      query = "";
      if (input) input.value = "";
      draw();
    };
    list.addEventListener("click", (event) => {
      const copy = event.target.closest(".ps-faq__copy");
      if (copy) {
        const url = `${location.href.split("#")[0]}#${id}-q${copy.dataset.n}`;
        const label = copy.lastChild;
        navigator.clipboard?.writeText(url).catch(() => {});
        label.textContent = s.copied_label || "Link copied";
        return setTimeout(() => (label.textContent = s.copy_label || "Copy link"), 1800);
      }
      const btn = event.target.closest(".ps-faq__toggle");
      if (!btn) return;
      open(btn.closest(".ps-faq__item"));
      if (live) PS.track(data, "interact");
    });
    el.querySelector(".ps-faq__topics")?.addEventListener("click", (event) => {
      const b = event.target.closest(".ps-faq__topic");
      if (!b) return;
      reset(b.dataset.t);
      if (live) PS.track(data, "interact");
    });
    input?.addEventListener("input", () => {
      query = input.value.trim();
      draw();
    });
    input?.addEventListener("change", () => live && query && PS.track(data, "interact"));

    // Deep links: #<block id>-q3 opens question 3 (on load and on hash change).
    const fromHash = () => {
      const m = location.hash.match(new RegExp(`^#${rx(id)}-q(\\d+)$`));
      const node = m && nodes[m[1] - 1];
      if (!node) return;
      reset(filter && allLabel ? "" : node.t || topic);
      open(node, true);
      node.scrollIntoView({ behavior: PS.reducedMotion() ? "auto" : "smooth", block: "center" });
      node.btn.focus({ preventScroll: true });
    };
    if (!PS.preview) {
      fromHash();
      window.addEventListener("hashchange", fromHash);
    }

    // FAQPage structured data from the questions shown here (storefront only).
    if (s.schema && !PS.preview && !ctx.design) {
      const ld = document.createElement("script");
      ld.type = "application/ld+json";
      ld.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: items.map((m) => ({ "@type": "Question", name: m.q, acceptedAnswer: { "@type": "Answer", text: plain(m.a) } })),
      }).replace(/</g, "\\u003c");
      el.append(ld);
    }
  },
]);
