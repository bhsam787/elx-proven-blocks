/* Compatibility Checker: "Does it fit my …?" The shopper types a model and
   gets a clear yes (with the matching model) or no (with a link to find the
   right product). Models: product metafield proven.fits, tags "fits:…", else
   the widget's list. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "compatibility-check",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);
    el.classList.add("ps-chk");
    const split = (v) => (Array.isArray(v) ? v : String(v ?? "").split(/\n|;|,(?!\d)/)).map((m) => String(m).trim()).filter(Boolean);
    const own = ctx.product?.mf?.fits;
    const tags = (ctx.product?.tags || []).filter((t) => /^fits:/i.test(t)).map((t) => t.slice(5).trim());
    const models = [...new Set(own ? split(own) : tags.length ? tags : split(s.models))];
    if (!models.length) {
      if (ctx.design) el.innerHTML = `<p class="ps-chk__empty ps-muted">${PS.esc(s.empty_note || "Add the compatible models to show this section.")}</p>`;
      return;
    }

    const svg = (path, cls = "ps-icon") =>
      `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    const I = {
      search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
      yes: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
      no: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
      check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
      plug: '<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4"/>',
      phone: '<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4"/><path d="M10.5 18h3"/>',
      desktop: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>',
      bolt: '<path d="M13 2.8 4.8 13.5H11l-1 7.7 8.2-10.7H12z"/>',
      "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
      arrow: '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    };
    const ic = (name, fallback) => PS.iconImg(name || fallback) || (I[name || fallback] ? svg(I[name || fallback]) : "");
    const headIcon = ic(s.icon, "plug");
    const whyIcon = ic(s.why_icon, "check");
    const norm = (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, "");
    const index = models.map((m) => [m, norm(m)]);
    const find = (query) => {
      const q = norm(query);
      if (q.length < 2) return null;
      return index.filter(([, n]) => n.includes(q) || (n.length >= 3 && q.includes(n))).map(([m]) => m);
    };
    const why = Array.from({ length: 12 }, (_, n) => s[`why_${n + 1}`]).filter(Boolean);
    const fieldId = `${el.id}-q`;
    let used = false;

    el.innerHTML = `<div class="ps-chk__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">
      <div class="ps-chk__head">${headIcon ? `<span class="ps-icon-badge">${headIcon}</span>` : ""}<div>
        <label class="ps-chk__label ps-heading" for="${fieldId}">${PS.esc(s.heading || "Does it fit your device?")}</label>
        ${s.subheading ? `<p class="ps-chk__sub ps-muted">${PS.fill(s.subheading, { count: models.length })}</p>` : ""}
      </div></div>
      <div class="ps-chk__form" role="search">
        <span class="ps-chk__field">${svg(I.search)}<input id="${fieldId}" class="ps-chk__input" type="search" autocomplete="off" spellcheck="false" placeholder="${PS.esc(s.placeholder || "")}"></span>
        <button type="button" class="ps-chk__btn">${PS.esc(s.button_label || "Check")}</button>
      </div>
      <div class="ps-chk__result" aria-live="polite"></div>
      ${why.length ? `<div class="ps-chk__why">${s.why_heading ? `<p class="ps-chk__why-title">${PS.esc(s.why_heading)}</p>` : ""}<ul>${why.map((w) => `<li>${whyIcon}<span>${PS.esc(w)}</span></li>`).join("")}</ul></div>` : ""}
      ${s.show_list !== false ? `<details class="ps-chk__list"><summary>${PS.fill(s.list_label || "All compatible models ({count})", { count: models.length })}${svg('<path d="m6 9 6 6 6-6"/>', "ps-icon ps-chk__chev")}</summary><ul>${models.map((m) => `<li>${PS.esc(m)}</li>`).join("")}</ul></details>` : ""}
    </div>`;

    const input = el.querySelector(".ps-chk__input");
    const result = el.querySelector(".ps-chk__result");
    const link = (query) => {
      const href = String(s.not_listed_link || "").replace("{query}", encodeURIComponent(query));
      return href && s.not_listed_label ? ` <a class="ps-chk__link" href="${PS.esc(href)}">${PS.esc(s.not_listed_label)}</a>` : "";
    };
    function check(final) {
      const query = input.value.trim();
      const hits = find(query);
      if (!hits) {
        result.innerHTML = final && query ? `<p class="ps-chk__msg ps-muted">${PS.esc(s.short_text || "Type a bit more of your model name.")}</p>` : "";
        result.className = "ps-chk__result";
        return;
      }
      if (hits.length) {
        const more = hits.length > 1 ? PS.fill(s.more_text || "+{count} more", { count: hits.length - 1 }) : "";
        result.className = "ps-chk__result is-yes";
        result.innerHTML = `<p class="ps-chk__msg">${svg(I.yes)}<span><strong>${PS.fill(s.yes_text || "Yes, it fits your {model}", { model: hits[0] })}</strong>${
          more ? ` <span class="ps-muted">${more}</span>` : ""
        }</span></p>`;
      } else if (final || query.length >= 4) {
        result.className = "ps-chk__result is-no";
        result.innerHTML = `<p class="ps-chk__msg">${svg(I.no)}<span><strong>${PS.fill(s.no_text || "We couldn't find “{query}” for this product.", { query })}</strong>${link(query)}</span></p>`;
      } else result.innerHTML = "";
      if (!used && !PS.preview && !ctx.design) {
        used = true;
        PS.track(data, "interact");
      }
    }
    let wait;
    input.addEventListener("input", () => {
      clearTimeout(wait);
      wait = setTimeout(() => check(false), 250);
    });
    // Not a <form>: the block may sit inside the theme's product form, where
    // Enter would otherwise add to cart.
    const submit = () => {
      clearTimeout(wait);
      check(true);
    };
    el.querySelector(".ps-chk__btn").addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
    // Editor preview "Show:": a search that fits (part of the first model), one that doesn't, one too short.
    const st = PS.previewState;
    const demo = { fits: models[0].slice(0, Math.max(2, Math.ceil(models[0].length * 0.7))), nofit: "XQ-9000", short: models[0].charAt(0) }[st];
    if (demo) {
      input.value = demo;
      check(true);
    }
  },
]);
