/* Product Finder: "What's your goal?" tiles that lead to a collection, or a
   2-3 question quiz whose answers each lead to a chosen result (collection + up to 6
   products with quick add). The last quiz result is kept in localStorage. */
(window.PSQ = window.PSQ || []).push([
  "product-finder",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);
    const quiz = s.mode === "quiz";
    el.classList.add("ps-fnd", `ps-fnd--${quiz ? "quiz" : "tiles"}`, `ps-num--${s.numbering || "a"}`);
    const base = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const KEY = "elx_ps_fnd";
    let touched = false;
    const touch = () => {
      if (!touched) PS.track(data, "interact");
      touched = true;
    };
    const svg = (d) =>
      `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICONS = {
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z"/><circle cx="8.2" cy="8.2" r="1.4"/>',
      leaf: '<path d="M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
      bolt: '<path d="M13 2.8 4.8 13.5H11l-1 7.7 8.2-10.7H12z"/>',
      moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      truck: '<path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
      check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
    };
    const arrow = svg('<path d="M5 12h14M13 6l6 6-6 6"/>');
    const head = (title = s.heading, text = s.text) =>
      `<div class="ps-fnd__head"><h2 class="ps-fnd__heading ps-heading">${PS.esc(title)}</h2>${text ? `<p class="ps-fnd__text ps-muted">${PS.esc(text)}</p>` : ""}</div>`;
    const frame = (inner) => `<div class="ps-fnd__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${inner}</div>`;

    /* ---------- Goal tiles ---------- */
    if (!quiz) {
      const tiles = [1, 2, 3, 4, 5, 6]
        .map((n) => ({ label: s[`tile_${n}_label`], link: s[`tile_${n}_link`] || `${base}collections/all`, icon: s[`tile_${n}_icon`], image: s[`tile_${n}_image`] }))
        .filter((tile) => tile.label);
      if (!tiles.length) return void (el.hidden = true);
      el.innerHTML = frame(
        `${head()}<ul class="ps-fnd__tiles" role="list" data-count="${tiles.length}">${tiles
          .map(
            (tile) =>
              `<li><a class="ps-fnd__tile${tile.image ? " ps-fnd__tile--image" : ""}" href="${PS.esc(tile.link)}">${
                tile.image
                  ? `<img src="${PS.esc(tile.image)}" alt="" width="400" height="400" loading="lazy">`
                  : `<span class="ps-icon-badge ps-fnd__icon">${(PS.iconImg && PS.iconImg(tile.icon)) || svg(ICONS[tile.icon] || ICONS.sparkle)}</span>`
              }<span class="ps-fnd__label">${PS.esc(tile.label)}</span><span class="ps-fnd__go">${arrow}</span></a></li>`,
          )
          .join("")}</ul>`,
      );
      el.addEventListener("click", (event) => event.target.closest("a") && touch());
      return;
    }

    /* ---------- Quiz ---------- */
    const questions = [1, 2, 3]
      .map((n) => ({ n, q: s[`q${n}`], answers: String(s[`q${n}_answers`] || "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 4) }))
      .filter((step) => step.q && step.answers.length);
    const results = [1, 2, 3, 4].map((n) => ({
      n,
      title: s[`r${n}_title`],
      text: s[`r${n}_text`],
      link: s[`r${n}_link`],
      products: Array.isArray(s[`r${n}_products`]) ? s[`r${n}_products`] : [],
    }));
    if (!questions.length || !results.some((r) => r.title)) return void (el.hidden = true);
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
      const i = answers.length;
      if (i >= questions.length) return result(winner(), true);
      const { q, answers: options } = questions[i];
      el.innerHTML = frame(
        `${head()}<div class="ps-fnd__quiz"><div class="ps-fnd__progress" aria-hidden="true">${questions
          .map((_, n) => `<span class="${n <= i ? "is-on" : ""}"></span>`)
          .join("")}</div><p class="ps-fnd__step ps-muted">${PS.fill(s.step_format || "{step} / {total}", { step: i + 1, total: questions.length })}</p><fieldset class="ps-fnd__q"><legend class="ps-fnd__question ps-heading">${PS.esc(
          q,
        )}</legend><div class="ps-fnd__answers">${options
          .map((a, n) => `<button type="button" class="ps-fnd__answer" data-answer="${n}"><span>${PS.esc(a)}</span>${arrow}</button>`)
          .join("")}</div></fieldset>${i ? `<button type="button" class="ps-fnd__back">${PS.esc(s.back_label || "Back")}</button>` : ""}</div>`,
      );
      if (touched) el.querySelector(".ps-fnd__answer")?.focus({ preventScroll: true });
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
      if (!res) return;
      store(res.n);
      const all = res.link ? `<a class="ps-fnd__all" href="${PS.esc(res.link)}">${PS.esc(s.see_all_label || "See all")}${arrow}</a>` : "";
      el.innerHTML = frame(
        `<div class="ps-fnd__result" tabindex="-1"><p class="ps-fnd__eyebrow">${PS.esc(s.result_heading || "Your match")}</p>${head(res.title, res.text)}<ul class="ps-fnd__products" role="list"></ul><div class="ps-fnd__actions">${all}<button type="button" class="ps-fnd__restart">${PS.esc(
          s.restart_label || "Start over",
        )}</button></div><p class="ps-visually-hidden" aria-live="polite"></p></div>`,
      );
      if (fresh) el.querySelector(".ps-fnd__result").focus({ preventScroll: true });
      const items = await products(res);
      const list = el.querySelector(".ps-fnd__products");
      if (!list) return;
      list.innerHTML = items
        .map(
          (p) =>
            `<li class="ps-fnd__product"><a class="ps-fnd__media" href="${PS.esc(p.url)}" tabindex="-1" aria-hidden="true">${
              p.image ? `<img src="${PS.esc(p.image)}" alt="" width="240" height="240" loading="lazy">` : ""
            }</a><a class="ps-fnd__ptitle" href="${PS.esc(p.url)}">${PS.esc(p.title)}</a><span class="ps-fnd__price">${PS.esc(PS.money(p.price, ctx))}</span>${
              s.show_add !== false && p.variant
                ? `<button type="button" class="ps-fnd__add" data-id="${p.variant}" aria-label="${PS.esc(s.add_label || "Add")}: ${PS.esc(p.title)}">${PS.esc(s.add_label || "Add")}</button>`
                : ""
            }</li>`,
        )
        .join("");
      list.hidden = !items.length;
    }

    el.addEventListener("click", async (event) => {
      const target = event.target.closest("button, a");
      if (!target) return;
      touch();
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
    else step();
  },
]);
