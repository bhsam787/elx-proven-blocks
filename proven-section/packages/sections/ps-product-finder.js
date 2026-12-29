/* Product Finder: "What's your goal?" tiles that lead to a collection, or a
   2-3 question quiz whose answers each lead to a chosen result (collection + up to 6
   products with quick add). The last quiz result is kept in localStorage. */
(() => {
  const KEY = "elx_ps_fnd";
  const isQuiz = (s) => s.mode === "quiz";
  const baseOf = (ctx) => (ctx.routes?.root || "/").replace(/\/?$/, "/");
  const svg = (d) =>
    `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ARROW = svg('<path d="M5 12h14M13 6l6 6-6 6"/>');
  // Drawn differently in ps-core.js, or not at all.
  const ICONS = {
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
  };
  const icon = (name, PS) =>
    PS.iconImg(name) ||
    svg(ICONS[name] || (["heart", "gift", "tag", "leaf", "bolt", "star", "truck"].includes(name) ? PS.icon(name).replace(/<\/?svg[^>]*>/g, "") : ICONS.sparkle));

  const tilesOf = (s) =>
    [1, 2, 3, 4, 5, 6].map((n) => ({ label: s[`tile_${n}_label`], link: s[`tile_${n}_link`], icon: s[`tile_${n}_icon`], image: s[`tile_${n}_image`] })).filter((tile) => tile.label);
  const questionsOf = (s) =>
    [1, 2, 3]
      .map((n) => ({ n, q: s[`q${n}`], answers: String(s[`q${n}_answers`] || "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 4) }))
      .filter((step) => step.q && step.answers.length);
  const resultsOf = (s) => [1, 2, 3, 4].map((n) => ({ n, title: s[`r${n}_title`], image: s[`r${n}_image`], text: s[`r${n}_text`], link: s[`r${n}_link`], products: Array.isArray(s[`r${n}_products`]) ? s[`r${n}_products`] : [] }));
  const isEmpty = (s) => (isQuiz(s) ? !questionsOf(s).length || !resultsOf(s).some((r) => r.title) : !tilesOf(s).length);

  const frame = (s, inner) => `<div class="ps-fnd__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${inner}</div>`;
  const head = (title, text, PS) =>
    `<div class="ps-fnd__head"><h2 class="ps-fnd__heading ps-heading">${PS.esc(title)}</h2>${text ? `<p class="ps-fnd__text ps-muted">${PS.esc(text)}</p>` : ""}</div>`;

  function tilesHtml({ s, ctx }, PS) {
    const tiles = tilesOf(s);
    const tile = (t) =>
      `<li><a class="ps-fnd__tile${t.image ? " ps-fnd__tile--image" : ""}" href="${PS.esc(t.link || `${baseOf(ctx)}collections/all`)}">${
        t.image
          ? `<img src="${PS.esc(PS.sized(t.image, 800))}" alt="" width="400" height="400" loading="lazy">`
          : `<span class="ps-icon-badge ps-fnd__icon">${icon(t.icon, PS)}</span>`
      }<span class="ps-fnd__label">${PS.esc(t.label)}</span><span class="ps-fnd__go">${ARROW}</span></a></li>`;
    return frame(s, `${head(s.heading, s.text, PS)}<ul class="ps-fnd__tiles" role="list" data-count="${tiles.length}">${tiles.map(tile).join("")}</ul>`);
  }
  /** Question number i (from 0) of the quiz. */
  function questionHtml(s, i, PS) {
    const questions = questionsOf(s);
    const { q, answers } = questions[i];
    return frame(
      s,
      `${head(s.heading, s.text, PS)}<div class="ps-fnd__quiz"><div class="ps-fnd__progress" aria-hidden="true">${questions
        .map((_, n) => `<span class="${n <= i ? "is-on" : ""}"></span>`)
        .join("")}</div><p class="ps-fnd__step ps-muted">${PS.fill(s.step_format || "{step} / {total}", { step: i + 1, total: questions.length })}</p><fieldset class="ps-fnd__q"><legend class="ps-fnd__question ps-heading">${PS.esc(
        q,
      )}</legend><div class="ps-fnd__answers">${answers
        .map((a, n) => `<button type="button" class="ps-fnd__answer" data-answer="${n}"><span>${PS.esc(a)}</span>${ARROW}</button>`)
        .join("")}</div></fieldset>${i ? `<button type="button" class="ps-fnd__back">${PS.esc(s.back_label || "Back")}</button>` : ""}</div>`,
    );
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    if (!isQuiz(s) || isEmpty(s)) return;
    const esc = PS.esc;
    const base = baseOf(ctx);
    const questions = questionsOf(s);
    const results = resultsOf(s);
    const store = (value) => {
      try {
        const all = JSON.parse(localStorage.getItem(KEY) || "{}");
        if (value === undefined) return all[data.code];
        if (value === null) delete all[data.code];
        else all[data.code] = value;
        localStorage.setItem(KEY, JSON.stringify(all));
      } catch {}
    };
    let answers = [];

    /** Most answers wins; a tie goes to the answer of question 1. */
    function winner() {
      const votes = {};
      answers.forEach((a) => (votes[a] = (votes[a] || 0) + 1));
      const best = Math.max(...Object.values(votes));
      const pick = [answers[0], ...answers].find((a) => votes[a] === best);
      return results[pick]?.title ? results[pick] : results.find((r) => r.title);
    }
    function step() {
      if (answers.length >= questions.length) return result(winner(), true);
      el.innerHTML = questionHtml(s, answers.length, PS);
      el.querySelector(".ps-fnd__answer").focus({ preventScroll: true });
    }

    const cents = (value) => (typeof value === "string" ? Math.round(parseFloat(value) * 100) : Number(value) || 0);
    const norm = (p) => {
      const variants = (p.variants || []).filter((v) => v.available !== false);
      const src = p.featured_image || p.image || "";
      return {
        title: p.title,
        url: p.url || `${base}products/${p.handle}`,
        price: p.price_min ?? cents(p.price),
        image: PS.preview || !src ? src : `${src}${src.includes("?") ? "&" : "?"}width=300`,
        variant: p.variant_id || (p.variants?.length === 1 && variants[0]?.id) || null,
        available: p.available !== false && (p.variant_id || variants.length),
      };
    };
    async function products(res) {
      if (PS.preview && !res.products.length) return (window.PS_PREVIEW_DATA?.recommendations || []).slice(0, 3).map(norm);
      const list = await Promise.all(
        res.products.slice(0, 6).map((handle) =>
          fetch(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
            .then((r) => (r.ok ? r.json() : null))
            .then((p) => p && norm(p))
            .catch(() => null),
        ),
      );
      return list.filter((p) => p && p.available);
    }

    async function result(res, fresh) {
      const all = res.link ? `<a class="ps-fnd__all" href="${esc(res.link)}">${esc(s.see_all_label || "See all")}${ARROW}</a>` : "";
      el.innerHTML = frame(
        s,
        `<div class="ps-fnd__result" tabindex="-1"><p class="ps-fnd__eyebrow">${esc(s.result_heading || "Your match")}</p>${res.image ? `<img class="ps-fnd__photo" src="${esc(PS.sized(res.image, 1000))}" alt="" width="800" height="450">` : ""}${head(res.title, res.text, PS)}<ul class="ps-fnd__products" role="list"></ul><div class="ps-fnd__actions">${all}<button type="button" class="ps-fnd__restart">${esc(
          s.restart_label || "Start over",
        )}</button></div><p class="ps-visually-hidden" aria-live="polite"></p></div>`,
      );
      if (fresh) el.querySelector(".ps-fnd__result").focus({ preventScroll: true });
      store(res.n);
      const list = el.querySelector(".ps-fnd__products");
      const items = await products(res);
      if (!list.isConnected) return; // started over meanwhile
      const add = esc(s.add_label || "Add");
      list.innerHTML = items
        .map(
          (p) =>
            `<li class="ps-fnd__product"><a class="ps-fnd__media" href="${esc(p.url)}" tabindex="-1" aria-hidden="true">${
              p.image ? `<img src="${esc(p.image)}" alt="" width="240" height="240" loading="lazy">` : ""
            }</a><a class="ps-fnd__ptitle" href="${esc(p.url)}">${esc(p.title)}</a>${s.show_price === false ? "" : `<span class="ps-fnd__price">${esc(PS.money(p.price, ctx))}</span>`}${
              s.show_add !== false && p.variant ? `<button type="button" class="ps-fnd__add" data-id="${p.variant}" aria-label="${add}: ${esc(p.title)}">${add}</button>` : ""
            }</li>`,
        )
        .join("");
      list.hidden = !items.length;
    }

    el.addEventListener("click", async (event) => {
      const target = event.target.closest("button");
      if (!target) return;
      if (target.matches(".ps-fnd__answer")) {
        // Each answer's "leads to" result (default: the same number).
        const a = +target.dataset.answer + 1;
        answers.push((+s[`q${questions[answers.length].n}_to_${a}`] || a) - 1);
        step();
      } else if (target.matches(".ps-fnd__back")) {
        answers.pop();
        step();
      } else if (target.matches(".ps-fnd__restart")) {
        answers = [];
        store(null);
        step();
      } else if (target.matches(".ps-fnd__add") && !target.disabled) {
        target.disabled = true;
        try {
          await PS.addToCart({ id: Number(target.dataset.id), quantity: 1 });
          PS.track(data, "add_to_cart");
          target.textContent = s.added_label || "Added";
          target.classList.add("is-added");
          el.querySelector("[aria-live]").textContent = s.added_label || "Added";
        } catch {
          target.disabled = false;
        }
      }
    });

    const saved = !ctx.design && !PS.preview && results.find((r) => r.n === store() && r.title);
    // "Show: Result": the result for everyone's first answer.
    if (PS.previewState === "result") {
      answers = questions.map((q) => (+s[`q${q.n}_to_1`] || 1) - 1);
      result(winner());
    } else if (saved) result(saved);
  }

  (window.PSQ = window.PSQ || []).push([
    "product-finder",
    {
      cls: ({ s }) => `ps-fnd ps-fnd--${isQuiz(s) ? "quiz" : "tiles"} ps-num--${s.numbering || "a"}`,
      attrs: ({ s }) => ({ hidden: isEmpty(s) }),
      html(data, PS) {
        const { s } = data;
        if (isEmpty(s)) return "";
        return isQuiz(s) ? questionHtml(s, 0, PS) : tilesHtml(data, PS);
      },
      mount,
    },
  ]);
})();
