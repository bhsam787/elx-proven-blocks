/* Compatibility Checker: "Does it fit my …?" The shopper types a model and
   gets a clear yes (with the matching model) or no (with a link to find the
   right product). Models: product tags "fits:…", else the widget's list.
   Contract: docs/SECTION_CONTRACT.md */
(() => {
  const svg = (path, cls = "ps-icon") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const ICONS = {
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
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
  const icon = (name, PS) => PS.iconImg(name) || (ICONS[name] ? svg(ICONS[name]) : "");

  function modelsOf({ s, ctx }) {
    const tags = (ctx.product?.tags || []).filter((tag) => /^fits:/i.test(tag)).map((tag) => tag.slice(5));
    const list = tags.length ? tags : Array.isArray(s.models) ? s.models : String(s.models ?? "").split(/\n|;|,(?!\d)/);
    return [...new Set(list.map((model) => String(model).trim()).filter(Boolean))];
  }
  /** Only the product's tags name the models: the app, which knows no product, prints an invisible frame of the same size. */
  const isFrame = (data) => !data.ctx.page && !modelsOf(data).length;

  function html(data, PS) {
    const { s, ctx, id } = data;
    const esc = PS.esc;
    const models = isFrame(data) ? ["–"] : modelsOf(data);
    if (!models.length) return ctx.design ? `<p class="ps-chk__empty ps-muted">${esc(s.empty_note || "Add the compatible models to show this section.")}</p>` : "";
    const headIcon = icon(s.icon || "plug", PS);
    const whyIcon = icon(s.why_icon || "check", PS);
    const why = Array.from({ length: 12 }, (_, n) => [s[`why_${n + 1}`], s[`why_icon_${n + 1}`]]).filter(([text]) => text);
    const count = { count: models.length };
    return `<div class="ps-chk__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">
      <div class="ps-chk__head">${headIcon ? `<span class="ps-icon-badge">${headIcon}</span>` : ""}<div>
        <label class="ps-chk__label ps-heading" for="${id}-q">${esc(s.heading || "Does it fit your device?")}</label>
        ${s.subheading ? `<p class="ps-chk__sub ps-muted">${PS.fill(s.subheading, count)}</p>` : ""}
      </div></div>
      <div class="ps-chk__form" role="search">
        <span class="ps-chk__field">${svg(ICONS.search)}<input id="${id}-q" class="ps-chk__input" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(s.placeholder)}"></span>
        <button type="button" class="ps-chk__btn">${esc(s.button_label || "Check")}</button>
      </div>
      <div class="ps-chk__result" aria-live="polite"></div>
      ${why.length ? `<div class="ps-chk__why">${s.why_heading ? `<p class="ps-chk__why-title">${esc(s.why_heading)}</p>` : ""}<ul>${why.map(([w, own]) => `<li>${!own || own === "auto" ? whyIcon : icon(own, PS) || PS.icon(own)}<span>${esc(w)}</span></li>`).join("")}</ul></div>` : ""}
      ${s.show_list !== false ? `<details class="ps-chk__list"><summary>${PS.fill(s.list_label || "All compatible models ({count})", count)}${svg('<path d="m6 9 6 6 6-6"/>', "ps-icon ps-chk__chev")}</summary><ul>${models.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></details>` : ""}
    </div>`;
  }

  function mount(el, data, PS) {
    const { s } = data;
    const input = el.querySelector(".ps-chk__input");
    if (!input) return;
    const result = el.querySelector(".ps-chk__result");
    const models = modelsOf(data);
    const norm = (v) => String(v).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");
    let index;
    const find = (query) => {
      const q = norm(query);
      if (q.length < 2) return null;
      index ||= models.map((m) => [m, norm(m)]);
      return index.filter(([, n]) => n.includes(q) || (n.length >= 3 && q.includes(n))).map(([m]) => m);
    };
    const link = (query) => {
      const href = String(s.not_listed_link || "").replace("{query}", encodeURIComponent(query));
      return href && s.not_listed_label ? ` <a class="ps-chk__link" href="${PS.esc(href)}">${PS.esc(s.not_listed_label)}</a>` : "";
    };
    const show = (state, message) => {
      result.className = `ps-chk__result${state}`;
      result.innerHTML = message && `<p class="ps-chk__msg${state ? "" : " ps-muted"}">${message}</p>`;
    };
    function check(final) {
      const query = input.value.trim();
      const hits = find(query);
      if (!hits) return show("", final && query ? PS.esc(s.short_text || "Type a bit more of your model name.") : "");
      if (hits.length) {
        const more = hits.length > 1 ? ` <span class="ps-muted">${PS.fill(s.more_text || "+{count} more", { count: hits.length - 1 })}</span>` : "";
        show(" is-yes", `${svg(ICONS["check-circle"])}<span><strong>${PS.fill(s.yes_text || "Yes, it fits your {model}", { model: hits[0] })}</strong>${more}</span>`);
      } else if (final || query.length >= 4) {
        show(" is-no", `${svg(ICONS.no)}<span><strong>${PS.fill(s.no_text || "We couldn't find “{query}” for this product.", { query })}</strong>${link(query)}</span>`);
      } else show("", "");
      PS.track(data, "interact");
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
    const demo = { fits: models[0].slice(0, Math.max(2, Math.ceil(models[0].length * 0.7))), nofit: "XQ-9000", short: models[0].charAt(0) }[PS.previewState];
    if (demo) input.value = demo;
    // Also what a shopper typed before this was mounted.
    if (input.value) check(!!demo);
  }

  (window.PSQ = window.PSQ || []).push([
    "compatibility-check",
    {
      interact: false, // only a search, see check()
      cls: () => "ps-chk",
      style: (data, PS) => PS.style(data.s) + (isFrame(data) ? "visibility: hidden" : ""),
      html,
      mount,
    },
  ]);
})();
