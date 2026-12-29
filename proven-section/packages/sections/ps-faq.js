/* FAQ Section: up to 12 Q&As by topic, live search, accordion, deep links
   (#<block id>-q3), FAQPage JSON-LD. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const trim = (value) => String(value || "").trim();
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const LINK = svg('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>');
  // Answers: plain text with paragraphs, line breaks, [links](url) and **bold**.
  const safeUrl = (u) => (/^(https?:|mailto:|tel:|\/|#)/i.test(u) ? u : "#");
  const rich = (html) =>
    html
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
  const rx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /** The questions (n = 1, 2, 3… of those filled in) and how they are grouped. */
  function read(s) {
    const items = [];
    for (let i = 1; i <= 12; i++) {
      const q = trim(s[`question_${i}`]);
      const a = trim(s[`answer_${i}`]);
      if (q && a) items.push({ n: items.length + 1, q, a, t: trim(s[`topic_${i}`]), m: s[`marker_${i}`], url: s[`link_${i}`], more: s[`link_label_${i}`] });
    }
    const topics = [...new Set(items.map((m) => m.t).filter(Boolean))];
    const style = topics.length ? s.topic_style || "tabs" : "none";
    const filter = style === "tabs" || style === "pills";
    const all = trim(s.all_label);
    // What shows now: the picked topic, the search text, the open questions.
    const state = { topic: filter && !all ? topics[0] : "", query: "", open: new Set(s.first_open ? [1] : []) };
    return { items, topics, style, filter, all, state };
  }

  function visible({ items, topics, style, state }) {
    const q = state.query.toLowerCase();
    const shown = items.filter((m) => (q ? `${m.q} ${plain(m.a)} ${m.t}`.toLowerCase().includes(q) : !state.topic || m.t === state.topic));
    if (style === "headings" && !q) shown.sort((a, b) => (topics.indexOf(a.t) + 1 || 99) - (topics.indexOf(b.t) + 1 || 99));
    return shown;
  }

  /** The list's markup: one or two columns of questions. */
  function list({ s, id }, PS, faq, shown) {
    const { style, state } = faq;
    const esc = PS.esc;
    const icon = svg(s.icon_style === "chevron" ? '<path d="m6 9 6 6 6-6"/>' : '<path d="M5 12h14"/><path class="ps-faq__v" d="M12 5v14"/>');
    const copy = esc(s.copy_label || "Copy link");
    const hit = state.query && new RegExp(`(${rx(state.query)})`, "gi");
    const item = ({ n, q, a, m, url, more }) => {
      const open = state.open.has(n);
      return `<div class="ps-faq__item${open ? " is-open" : ""}" id="${id}-q${n}"><h3 class="ps-faq__q"><button type="button" class="ps-faq__toggle" id="${id}-b${n}"${
        m ? ` data-n="${esc(m)}"` : ""
      } aria-expanded="${open}" aria-controls="${id}-a${n}"><span class="ps-faq__qtext">${
        hit ? q.split(hit).map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part))).join("") : esc(q)
      }</span><span class="ps-faq__icon">${icon}</span></button></h3><div class="ps-faq__panel" id="${id}-a${n}" role="region" aria-labelledby="${id}-b${n}"${
        open ? "" : " inert"
      }><div class="ps-faq__inner"><div class="ps-faq__a">${rich(esc(a))}${PS.has(url) ? `<p>${PS.linked(esc(more || "Learn more"), url, "ps-faq__more")}</p>` : ""}</div>${
        s.show_links ? `<button type="button" class="ps-faq__copy" data-n="${n}" aria-label="${copy}">${LINK}<span>${copy}</span></button>` : ""
      }</div></div></div>`;
    };
    const half = Math.ceil(shown.length / (s.columns === "2" && shown.length > 1 ? 2 : 1));
    return [shown.slice(0, half), shown.slice(half)]
      .filter((col, c) => !c || col.length)
      .map((col) => {
        let last = null;
        return `<div class="ps-faq__col">${col
          .map((m) => {
            const title = style === "headings" && !state.query && m.t && m.t !== last ? `<p class="ps-faq__group ps-heading">${esc(m.t)}</p>` : "";
            last = m.t;
            return title + item(m);
          })
          .join("")}</div>`;
      })
      .join("");
  }

  function html(data, PS) {
    const { s, id } = data;
    const esc = PS.esc;
    const faq = read(s);
    const { items, topics, style, filter, all, state } = faq;
    if (!items.length) return "";
    const head =
      s.eyebrow || s.heading || s.subheading
        ? `<div class="ps-faq__head">${s.eyebrow ? `<p class="ps-faq__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
            s.heading ? `<h2 class="ps-faq__heading ps-heading">${esc(s.heading)}</h2>` : ""
          }${s.subheading ? `<p class="ps-faq__sub">${esc(s.subheading)}</p>` : ""}</div>`
        : "";
    const chips = filter
      ? `<div class="ps-faq__topics ps-faq__topics--${style}" role="group" aria-label="Topics">${(all ? [["", all]] : [])
          .concat(topics.map((t) => [t, t]))
          .map(([v, l]) => `<button type="button" class="ps-faq__topic" data-t="${esc(v)}" aria-pressed="${v === state.topic}">${esc(l)}</button>`)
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
      ? `<div class="ps-faq__media"><img class="ps-faq__img" src="${esc(PS.sized(s.image, 1200))}" alt="${esc(s.image_alt || "")}" width="800" height="1000" loading="lazy"></div>`
      : "";
    // FAQPage structured data from the questions shown here.
    const schema = s.schema
      ? `<script type="application/ld+json">${JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: items.map((m) => ({ "@type": "Question", name: m.q, acceptedAnswer: { "@type": "Answer", text: plain(m.a) } })),
        }).replace(/</g, "\\u003c")}</${"script"}>`
      : "";
    return `<div class="ps-faq__wrap ps-surface${img ? " has-media" : ""}">${img}<div class="ps-faq__main">${head}<div class="ps-faq__body">${
      chips || search ? `<div class="ps-faq__tools">${chips}${search}</div>` : ""
    }<div class="ps-faq__list" id="${id}-list">${list(data, PS, faq, visible(faq))}</div><p class="ps-faq__empty" hidden></p><p class="ps-visually-hidden" aria-live="polite"></p>${cta}</div></div></div>${schema}`;
  }

  function mount(el, data, PS) {
    const { s, id } = data;
    const faq = read(s);
    const { items, filter, all, state } = faq;
    if (!items.length) return;
    const $ = (name) => el.querySelector(`.ps-faq__${name}`);
    const listEl = $("list"), empty = $("empty"), strip = $("topics"), input = $("input");
    const draw = () => {
      const q = state.query;
      const shown = visible(faq);
      listEl.innerHTML = list(data, PS, faq, shown);
      strip?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(!q && b.dataset.t === state.topic)));
      empty.hidden = !!shown.length;
      if (!shown.length) empty.textContent = (s.no_results || "No results for {query}").replace("{query}", q);
      empty.nextElementSibling.textContent = q ? `${shown.length} ${shown.length === 1 ? "answer" : "answers"}` : "";
    };
    const set = (n, open) => {
      state.open[open ? "add" : "delete"](n);
      const node = document.getElementById(`${id}-q${n}`);
      if (!node) return;
      node.classList.toggle("is-open", open);
      node.querySelector("button").setAttribute("aria-expanded", String(open));
      node.lastChild.inert = !open;
    };
    const open = (n, on) => {
      if (on && s.open_mode !== "many") state.open.forEach((other) => other !== n && set(other, false));
      set(n, on);
    };
    const reset = (topic) => {
      state.topic = topic;
      state.query = "";
      if (input) input.value = "";
      draw();
    };
    const use = () => PS.track(data, "interact");

    if (strip) {
      // Edge fades on a topic row that scrolls sideways (RTL: scrollLeft runs 0 → -max, the sides swap).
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
      new ResizeObserver(fade).observe(strip); // also once at the start
      strip.addEventListener("click", (event) => {
        const b = event.target.closest("button");
        if (!b) return;
        reset(b.dataset.t);
        use();
      });
    }
    listEl.addEventListener("click", (event) => {
      const btn = event.target.closest("button");
      if (!btn) return;
      if (btn.matches(".ps-faq__copy")) {
        const label = btn.lastChild;
        navigator.clipboard?.writeText(`${location.href.split("#")[0]}#${id}-q${btn.dataset.n}`).catch(() => {});
        label.textContent = s.copied_label || "Link copied";
        return setTimeout(() => (label.textContent = s.copy_label || "Copy link"), 1800);
      }
      const n = Number(btn.id.slice(id.length + 2));
      open(n, !state.open.has(n));
      use();
    });
    if (input) {
      const find = () => {
        state.query = input.value.trim();
        draw();
      };
      input.addEventListener("input", find);
      input.addEventListener("change", () => state.query && use());
      if (input.value) find(); // typed before this ran
    }

    // Deep links: #<block id>-q3 opens question 3 (on load and on hash change).
    if (PS.preview) return;
    const fromHash = () => {
      const m = location.hash.match(new RegExp(`^#${rx(id)}-q(\\d+)$`));
      const item = m && el.isConnected && items[m[1] - 1];
      if (!item) return;
      reset(filter && all ? "" : item.t || state.topic);
      open(item.n, true);
      const btn = document.getElementById(`${id}-b${item.n}`);
      PS.scrollTo(btn.closest(".ps-faq__item"));
      btn.focus({ preventScroll: true });
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
  }

  (window.PSQ = window.PSQ || []).push([
    "faq",
    {
      interact: false, // see mount(): not the links in the answers
      cls: ({ s }) =>
        read(s).items.length
          ? `ps-faq ps-faq--${s.item_style === "cards" ? "cards" : "lines"} ps-faq--${s.icon_style === "chevron" ? "chevron" : "plus"}${
              s.head_position === "side" ? " ps-faq--side" : s.align === "center" ? " ps-faq--center" : ""
            }${s.columns === "2" ? " ps-faq--two" : ""}${s.image_position === "right" ? " ps-faq--img-right" : ""}${s.numbering ? ` ps-faq--n-${s.numbering}` : ""}`
          : "",
      style: ({ s }, PS) => PS.style(s) + (s.tile_symbol ? `--ps-faq-q: ${JSON.stringify(String(s.tile_symbol))}; ` : ""),
      attrs: ({ s }) => (read(s).items.length ? null : { style: null }),
      html,
      mount,
    },
  ]);
})();
