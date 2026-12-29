/* Option Guide: a "best for…" line for the selected option value (size, pack,
   firmness…) that follows the shopper's choice, plus an optional "Help me
   choose" list of every value with its note. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const ICONS = {
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.3-2.7 7-7.3z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
    star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  };
  const svg = (path, cls = "ps-icon") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const low = (v) => String(v ?? "").trim().toLowerCase();
  const linesOf = (s) => String(s.notes || "").split("\n").map((line) => line.trim()).filter(Boolean);
  /** The app knows no product yet: it prints an invisible frame of the likely size, one value per note. */
  const frameProduct = (s) => ({
    options: [s.option_name],
    variants: [...linesOf(s), ""].map((line, i) => ({ option1: line.includes(":") ? line.slice(0, line.indexOf(":")) : `– ${i}` })),
  });

  /** What this product's option needs: its key on a variant, its values and their notes. Null = nothing to show. */
  function guideOf({ s, ctx }, PS) {
    const product = ctx.page ? ctx.product : frameProduct(s);
    if (!product?.variants?.length) return null;
    // Which option to describe: the one named in the settings, else the first.
    let index = (product.options || []).map(low).indexOf(low(s.option_name));
    // A named option this product doesn't have: show nothing on the store (the
    // notes are about that option, e.g. pack sizes, not shoe sizes). Previews
    // fall back to the first option so the look is clear.
    if (index < 0) {
      if (s.option_name && !PS.preview) return null;
      index = 0;
    }
    const key = `option${index + 1}`;
    const values = [...new Set(product.variants.map((v) => v[key]).filter((v) => v != null))];
    // Nothing to choose between: one value, or Shopify's "Default Title".
    if (values.length < 2 || values.some((v) => low(v) === "default title")) return null;

    // Notes: "Value: note" lines match a value by name; other lines go to the
    // values in order.
    const notes = {};
    let position = 0;
    linesOf(s).forEach((line) => {
      const cut = line.indexOf(":");
      const name = cut > 0 ? low(line.slice(0, cut)) : "";
      if (name && values.some((v) => low(v) === name)) notes[name] = line.slice(cut + 1).trim();
      else if (position < values.length) notes[low(values[position++])] ??= line;
    });
    return values.some((v) => notes[low(v)]) ? { key, values, notes } : null;
  }

  function view({ s, id }, { values, notes }, current, open, PS) {
    const esc = PS.esc;
    const note = notes[low(current)];
    const popular = low(s.popular_value);
    const rows = values
      .filter((v) => notes[low(v)])
      .map((v) => {
        const on = low(v) === low(current);
        return `<li><button type="button" class="ps-optg__opt${on ? " is-on" : ""}" data-value="${esc(v)}" aria-pressed="${on}">
            <span class="ps-optg__dot" aria-hidden="true"></span>
            <span class="ps-optg__opt-main"><span class="ps-optg__opt-name">${esc(v)}${
              popular && low(v) === popular && s.popular_label ? ` <em class="ps-optg__tag">${esc(s.popular_label)}</em>` : ""
            }</span><span class="ps-optg__opt-note">${esc(notes[low(v)])}</span></span></button></li>`;
      })
      .join("");
    const showAll = s.show_all !== false;
    if (!note && !showAll) return "";
    return `<div class="ps-optg__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">
        ${s.heading ? `<p class="ps-optg__heading ps-heading">${esc(s.heading)}</p>` : ""}
        <div class="ps-optg__now" aria-live="polite">
          <span class="ps-icon-badge">${PS.iconImg(s.icon) || svg(ICONS[s.icon] || ICONS.sparkle)}</span>
          <p class="ps-optg__text">${
            note
              ? `<strong class="ps-optg__value">${esc(current)}</strong><span class="ps-optg__sep" aria-hidden="true"> ${esc(s.separator ?? "·")} </span>${esc(note)}`
              : `<span class="ps-muted">${esc(s.empty_text)}</span>`
          }</p>
        </div>
        ${
          showAll
            ? `<button type="button" class="ps-optg__toggle" aria-expanded="${open}" aria-controls="${id}-list">${esc(s.help_label || "Help me choose")}${svg(
                '<path d="m6 9 6 6 6-6"/>',
                "ps-icon ps-optg__chev",
              )}</button>
        <ul class="ps-optg__list" id="${id}-list"${open ? "" : " hidden"}>${rows}</ul>`
            : ""
        }${PS.has(s.guide_label) && PS.has(s.guide_link) ? PS.linked(esc(s.guide_label), s.guide_link, "ps-optg__guide") : ""}
      </div>`;
  }
  /** The option value of the selected variant (or of the one with this id). */
  const valueOf = ({ ctx }, guide, PS, id) => (PS.variant(ctx, id) || {})[guide.key] ?? guide.values[0];

  function mount(el, data, PS) {
    const guide = guideOf(data, PS);
    if (!guide) return;
    const { s, ctx } = data;
    const { key } = guide;
    let open = !!s.help_open;

    function draw(id) {
      const focused = el.contains(document.activeElement) ? document.activeElement : null;
      const refocus = focused && (focused.dataset.value ? `.ps-optg__opt[data-value="${CSS.escape(focused.dataset.value)}"]` : ".ps-optg__toggle");
      el.innerHTML = view(data, guide, valueOf(data, guide, PS, id), open, PS);
      if (refocus) el.querySelector(refocus)?.focus();
    }

    // Select a value in the theme's picker (radio, select), else set the variant id.
    function choose(value) {
      const want = low(value);
      const scopes = [...document.querySelectorAll('variant-picker, variant-selects, variant-radios, [data-variant-picker], form[action*="/cart/add"]')].filter((n) => !n.closest(".ps"));
      for (const scope of scopes) {
        const radio = [...scope.querySelectorAll('input[type="radio"]')].find((r) => low(r.value) === want);
        if (radio) {
          if (!radio.checked) radio.click();
          return;
        }
        for (const select of scope.querySelectorAll("select")) {
          const option = [...select.options].find((o) => low(o.value) === want);
          if (option) {
            select.value = option.value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
            return;
          }
        }
      }
      const now = PS.variant(ctx) || {};
      const variants = ctx.product.variants.filter((v) => low(v[key]) === want);
      const match = variants.find((v) => ["option1", "option2", "option3"].every((k) => k === key || v[k] === now[k])) || variants[0];
      if (!match) return;
      const field = PS.productForm()?.querySelector('[name="id"]');
      if (field) {
        field.value = match.id;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }
      try {
        const url = new URL(location.href);
        url.searchParams.set("variant", match.id);
        history.replaceState(history.state, "", url);
      } catch {}
      if (PS.preview || !field) draw(match.id);
    }

    el.addEventListener("click", (event) => {
      const toggle = event.target.closest(".ps-optg__toggle");
      if (toggle) {
        open = !open;
        toggle.setAttribute("aria-expanded", open);
        el.querySelector(".ps-optg__list").hidden = !open;
        return;
      }
      const opt = event.target.closest(".ps-optg__opt");
      if (!opt) return;
      // Mark the tapped value first: the theme's own work on a variant change can take a while.
      el.querySelectorAll(".ps-optg__opt").forEach((other) => {
        other.classList.toggle("is-on", other === opt);
        other.setAttribute("aria-pressed", other === opt);
      });
      requestAnimationFrame(() => setTimeout(() => {
        choose(opt.dataset.value);
        // The theme may refuse it (a combination that doesn't exist): then show what is really selected.
        setTimeout(() => {
          const on = el.querySelector(".ps-optg__opt.is-on");
          if (el.isConnected && on && low(on.dataset.value) !== low(valueOf(data, guide, PS))) draw();
        }, 3000);
      }));
    });
    PS.onVariantChange((id) => el.isConnected && draw(id));
  }

  (window.PSQ = window.PSQ || []).push([
    "option-guide",
    {
      cls: () => "ps-optg",
      style: ({ s, ctx }, PS) => PS.style(s) + (ctx.page ? "" : "visibility: hidden"),
      html(data, PS) {
        const guide = guideOf(data, PS);
        return guide ? view(data, guide, valueOf(data, guide, PS), !!data.s.help_open, PS) : "";
      },
      mount,
    },
  ]);
})();
