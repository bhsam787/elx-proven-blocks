/* Size Guide Drawer: a clear "Not sure about your size?" link that opens a
   side drawer with a quick size finder (height, weight, fit) and the size
   chart (cm / in). The finder's answer can select that size in the theme's
   picker, and the link then shows "Your size: M". Contract: docs/SECTION_CONTRACT.md */
(() => {
  const svg = (path, cls = "ps-icon") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const low = (v) => String(v ?? "").trim().toLowerCase();

  /** The settings' size chart and finder ranges. */
  function parse(s) {
    const rows = (text) =>
      String(text || "")
        .split("\n")
        .map((l) => l.split("|").map((c) => c.trim()))
        .filter((r) => r.length > 1 && r[0]);
    const chart = rows(s.chart);
    const ranges = rows(s.finder_ranges)
      .map(([size, h, w]) => {
        const range = (v) => (String(v || "").match(/[\d.]+/g) || []).map(Number);
        return { size, h: range(h), w: range(w) };
      })
      .filter((r) => r.h.length || r.w.length);
    return { chart, ranges, finder: s.show_finder !== false && ranges.length > 0 };
  }

  /** The link in the section: the question, or the size the finder gave. */
  function link(s, PS, size) {
    const RULER = '<rect x="2.8" y="8" width="18.4" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4.5M13.5 8v3M17 8v4.5"/>';
    const ICONS = { ruler: RULER, search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>', sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>' };
    const iconName = s.icon || "ruler";
    const icon = PS.iconImg(iconName) || (ICONS[iconName] ? svg(ICONS[iconName]) : "");
    return `<button type="button" class="ps-size__link" aria-haspopup="dialog">
      ${icon ? `<span class="ps-size__icon">${icon}</span>` : ""}
      <span class="ps-size__text">${
        size
          ? `<strong>${PS.fill(s.result_link || "Your size: {size}", { size })}</strong> <span class="ps-size__sub">${PS.esc(s.details_label || "Details")}</span>`
          : `<strong>${PS.esc(s.link_text || "Not sure about your size?")}</strong>${s.link_sub ? ` <span class="ps-size__sub">${PS.esc(s.link_sub)}</span>` : ""}`
      }</span>${svg('<path d="m9 6 6 6-6 6"/>', "ps-icon ps-size__go")}</button>`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const product = ctx.product;
    const { chart, ranges, finder } = parse(s);
    if (!finder && chart.length < 2) return;
    const U = { cm: s.unit_cm || "cm", in: s.unit_in || "in", kg: s.unit_kg || "kg", lb: s.unit_lb || "lb" };
    // The product option that holds sizes (the one whose values include ours).
    const sizes = [...ranges.map((r) => r.size), ...chart.slice(1).map((r) => r[0])].map(low);
    const optKey = ["option1", "option2", "option3"].find((k) => product?.variants?.some((v) => sizes.includes(low(v[k]))));
    const storeKey = `elx_ps_size:${product?.id || location.pathname}`;
    const saved = () => {
      try {
        return localStorage.getItem(storeKey);
      } catch {
        return null;
      }
    };
    let unit = s.units === "in" ? "in" : "cm";
    let tab = finder ? 0 : 1;
    let layer = null;
    let used = false;
    const use = () => {
      if (used || PS.preview || ctx.design) return;
      used = true;
      PS.track(data, "interact");
    };

    // Chart cells: numbers are entered in cm and shown in inches on request.
    const cell = (value) =>
      unit === "cm" ? value : value.replace(/\d+(?:[.,]\d+)?/g, (n) => String(Math.round((parseFloat(n.replace(",", ".")) / 2.54) * 2) / 2));

    function chartHtml() {
      if (chart.length < 2) return "";
      const [head, ...body] = chart;
      const mine = low(saved());
      return `<div class="ps-size__units" role="group" aria-label="${PS.esc(s.units_label || "Units")}">${["cm", "in"]
        .map((u) => `<button type="button" data-unit="${u}" aria-pressed="${u === unit}">${PS.esc(U[u])}</button>`)
        .join("")}</div>
        <div class="ps-size__scroll" tabindex="0"><table class="ps-size__table"><thead><tr>${head.map((h) => `<th scope="col">${PS.esc(h)}</th>`).join("")}</tr></thead>
        <tbody>${body
          .map((r) => `<tr${low(r[0]) === mine ? ' class="is-mine"' : ""}><th scope="row">${PS.esc(r[0])}</th>${r.slice(1).map((c) => `<td>${PS.esc(cell(c))}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>
        ${s.chart_note ? `<p class="ps-size__note ps-muted">${PS.esc(s.chart_note)}</p>` : ""}`;
    }

    /** The merchant's own photo and link, with the chart (or the finder when there is no chart). */
    const helpHtml = () =>
      `${s.measure_image ? `<img class="ps-size__photo" src="${PS.esc(PS.sized(s.measure_image, 1000))}" alt="${PS.esc(s.measure_alt || "")}" width="800" height="600" loading="lazy">` : ""}${
        s.help_label && s.help_link ? `<a class="ps-size__help" href="${PS.esc(s.help_link)}">${PS.esc(s.help_label)}</a>` : ""
      }`;

    function finderHtml() {
      const f = (id, label, suffix) =>
        `<label class="ps-size__field"><span>${PS.esc(label)}</span><span class="ps-size__input"><input name="${id}" type="number" inputmode="decimal" min="0" step="any" required><em>${PS.esc(suffix)}</em></span></label>`;
      const fits = [s.fit_snug || "Snug", s.fit_regular || "Regular", s.fit_loose || "Loose"];
      return `<form class="ps-size__finder" novalidate>
        <div class="ps-size__fields">${f("h", s.height_label || "Height", unit === "cm" ? U.cm : U.in)}${f("w", s.weight_label || "Weight", unit === "cm" ? U.kg : U.lb)}</div>
        <fieldset class="ps-size__fit"><legend>${PS.esc(s.fit_label || "How do you like it to fit?")}</legend>
          <div>${fits.map((label, i) => `<label><input type="radio" name="fit" value="${i - 1}"${i === 1 ? " checked" : ""}><span>${PS.esc(label)}</span></label>`).join("")}</div>
        </fieldset>
        <button type="submit" class="ps-size__btn">${PS.esc(s.finder_button || "Show my size")}</button>
        <div class="ps-size__answer" aria-live="polite"></div>
      </form>`;
    }

    // Closest size by height and weight (distance outside each range), then the fit preference.
    function recommend(h, w, fit) {
      const miss = (v, r) => (!r.length || !v ? 0 : v < r[0] ? (r[0] - v) / r[0] : v > r[r.length - 1] ? (v - r[r.length - 1]) / r[r.length - 1] : 0);
      let best = 0;
      let score = Infinity;
      ranges.forEach((r, i) => {
        const d = miss(h, r.h) * 1.2 + miss(w, r.w);
        if (d < score - 1e-9) [best, score] = [i, d];
      });
      return ranges[Math.min(ranges.length - 1, Math.max(0, best + fit))].size;
    }

    function selectSize(size) {
      const want = low(size);
      const scopes = [...document.querySelectorAll('variant-picker, variant-selects, variant-radios, [data-variant-picker], form[action*="/cart/add"]')].filter((n) => !n.closest(".ps"));
      for (const scope of scopes) {
        const radio = [...scope.querySelectorAll('input[type="radio"]')].find((r) => low(r.value) === want);
        if (radio) return radio.checked || radio.click(), true;
        for (const select of scope.querySelectorAll("select")) {
          const option = [...select.options].find((o) => low(o.value) === want);
          if (option) {
            select.value = option.value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
          }
        }
      }
      const now = PS.variant(ctx) || {};
      const match =
        product.variants.find((v) => low(v[optKey]) === want && ["option1", "option2", "option3"].every((k) => k === optKey || v[k] === now[k])) ||
        product.variants.find((v) => low(v[optKey]) === want);
      const field = PS.productForm()?.querySelector('[name="id"]');
      if (!match || !field) return false;
      field.value = match.id;
      field.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }

    function drawPanel() {
      const tabs = [finder && (s.tab_finder || "Find my size"), chart.length > 1 && (s.tab_chart || "Size chart")];
      const tid = (i) => `${el.id}-tab${i}`;
      layer.querySelector(".ps-size__body").innerHTML = `${
        tabs[0] && tabs[1]
          ? `<div class="ps-size__tabs" role="tablist">${tabs
              .map((t, i) => `<button type="button" role="tab" id="${tid(i)}" aria-controls="${tid(i)}-p" aria-selected="${i === tab}" tabindex="${i === tab ? 0 : -1}">${PS.esc(t)}</button>`)
              .join("")}</div>`
          : ""
      }<div role="tabpanel" id="${tid(tab)}-p" aria-labelledby="${tid(tab)}" class="ps-size__pane">${tab === 0 ? finderHtml() : chartHtml()}${tab || !tabs[1] ? helpHtml() : ""}</div>`;
    }

    function close() {
      if (!layer || layer.hidden) return;
      layer.hidden = true;
      document.documentElement.classList.remove("ps-size-lock");
      el.querySelector(".ps-size__link")?.focus();
    }

    function open() {
      if (!layer) {
        layer = PS.portal(el, `ps-size__layer ps-look--${s.look || "classic"}`);
        // Editor preview "Show:": the preview page grows with its content, so a fixed layer would
        // span the whole page. Keep it to one phone/laptop screen around the section instead.
        if (PS.previewState) {
          const top = Math.max(0, (el.closest(".ps-highlight") || el).getBoundingClientRect().top + scrollY - 160);
          Object.assign(layer.style, { position: "absolute", top: `${top}px`, bottom: "auto", height: `${innerWidth < 750 ? 700 : 780}px` });
        }
        layer.classList.add("ps-size");
        const title = `${el.id}-title`;
        layer.innerHTML = `<div class="ps-size__backdrop" data-close></div>
          <div class="ps-size__drawer" role="dialog" aria-modal="true" aria-labelledby="${title}">
            <div class="ps-size__top"><p class="ps-size__title ps-heading" id="${title}">${PS.esc(s.drawer_title || "Find your size")}</p>
              <button type="button" class="ps-size__close" data-close aria-label="${PS.esc(s.close_label || "Close")}">${svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>')}</button></div>
            <div class="ps-size__body"></div>
          </div>`;
        layer.addEventListener("click", (event) => {
          if (event.target.closest("[data-close]")) return close();
          const tabBtn = event.target.closest('[role="tab"]');
          if (tabBtn) {
            tab = tabBtn.id.endsWith("tab0") ? 0 : 1;
            drawPanel();
            layer.querySelector('[role="tab"][aria-selected="true"]').focus();
          }
          const unitBtn = event.target.closest("[data-unit]");
          if (unitBtn) {
            unit = unitBtn.dataset.unit;
            drawPanel();
            layer.querySelector(`[data-unit="${unit}"]`).focus();
          }
          const pick = event.target.closest("[data-pick]");
          if (pick) {
            selectSize(pick.dataset.pick);
            close();
          }
        });
        layer.addEventListener("submit", (event) => {
          event.preventDefault();
          const form = event.target;
          const num = (name) => parseFloat(String(form.elements[name].value).replace(",", ".")) || 0;
          let h = num("h");
          let w = num("w");
          const answer = form.querySelector(".ps-size__answer");
          if (!h && !w) {
            answer.innerHTML = `<p class="ps-muted">${PS.esc(s.missing_text || "Enter your height or weight.")}</p>`;
            return;
          }
          if (unit === "in") [h, w] = [h * 2.54, w * 0.4536];
          const size = recommend(h, w, Number(form.elements.fit.value));
          try {
            localStorage.setItem(storeKey, size);
          } catch {}
          const canPick = s.select_size !== false && optKey && product.variants.some((v) => low(v[optKey]) === low(size));
          answer.innerHTML = `<div class="ps-size__rec"><span class="ps-muted">${PS.esc(s.result_heading || "We recommend")}</span><strong>${PS.esc(size)}</strong>${
            s.result_note ? `<p class="ps-muted">${PS.esc(s.result_note)}</p>` : ""
          }${canPick ? `<button type="button" class="ps-size__btn" data-pick="${PS.esc(size)}">${PS.fill(s.select_label || "Select size {size}", { size })}</button>` : ""}</div>`;
          el.innerHTML = link(s, PS, size);
          use();
        });
        layer.addEventListener("keydown", (event) => {
          if (event.key === "Escape") return close();
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            if (event.target.getAttribute("role") === "tab") {
              tab = 1 - tab;
              drawPanel();
              layer.querySelector('[role="tab"][aria-selected="true"]').focus();
            }
          }
          if (event.key !== "Tab") return;
          const items = [...layer.querySelectorAll('button, input, a[href], [tabindex="0"]')].filter((n) => n.offsetParent || n === document.activeElement);
          const first = items[0];
          const last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) (event.preventDefault(), last.focus());
          else if (!event.shiftKey && document.activeElement === last) (event.preventDefault(), first.focus());
        });
      }
      drawPanel();
      layer.hidden = false;
      document.documentElement.classList.add("ps-size-lock");
      layer.querySelector(".ps-size__close").focus();
      use();
    }

    const known = saved();
    if (known) el.innerHTML = link(s, PS, known);
    el.addEventListener("click", (event) => event.target.closest(".ps-size__link") && open());
    // "Show: Drawer open": the drawer over the page, as shoppers see it after a tap.
    if (PS.previewState === "open") open();
  }

  (window.PSQ = window.PSQ || []).push([
    "size-guide",
    {
      interact: false, // opening the drawer and using the finder only, see mount()
      cls: ({ s }) => `ps-size${s.show_border === false ? " ps-size--flat" : ""}`,
      html({ s }, PS) {
        const { chart, finder } = parse(s);
        return finder || chart.length > 1 ? link(s, PS) : "";
      },
      mount,
    },
  ]);
})();
