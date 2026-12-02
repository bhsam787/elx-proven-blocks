/* Option Guide: a "best for…" line for the selected option value (size, pack,
   firmness…) that follows the shopper's choice, plus an optional "Help me
   choose" list of every value with its note. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "option-guide",
  (el, data, PS) => {
    const { s, ctx } = data;
    const product = ctx.product;
    PS.tokens(el, s);
    el.classList.add("ps-optg");
    if (!product?.variants?.length) return;

    const ICONS = {
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.3-2.7 7-7.3z"/>',
      check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    };
    const svg = (path, cls = "ps-icon") =>
      `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    const low = (v) => String(v ?? "").trim().toLowerCase();

    // Which option to describe: the one named in the settings, else the first.
    const names = (product.options || []).map(low);
    let index = names.indexOf(low(s.option_name));
    // A named option this product doesn't have: show nothing on the store (the
    // notes are about that option, e.g. pack sizes, not shoe sizes). Previews
    // fall back to the first option so the look is clear.
    if (index < 0) {
      if (s.option_name && !PS.preview) return;
      index = 0;
    }
    const key = `option${index + 1}`;
    const values = [];
    product.variants.forEach((v) => v[key] != null && !values.includes(v[key]) && values.push(v[key]));
    // Nothing to choose between: one value, or Shopify's "Default Title".
    if (values.length < 2 || values.some((v) => low(v) === "default title")) return;

    // Notes: "Value: note" lines match a value by name; other lines go to the
    // values in order. A product metafield proven.options (JSON object or the
    // same lines) replaces the widget's notes for that product.
    const notes = {};
    const own = product.mf?.options;
    let lines = String(s.notes || "").split("\n");
    if (own && typeof own === "object" && !Array.isArray(own)) {
      Object.entries(own).forEach(([k, v]) => (notes[low(k)] = String(v)));
      lines = [];
    } else if (own) lines = String(own).split("\n");
    let position = 0;
    lines.map((l) => l.trim()).filter(Boolean).forEach((line) => {
      const cut = line.indexOf(":");
      const name = cut > 0 ? low(line.slice(0, cut)) : "";
      if (name && values.some((v) => low(v) === name)) notes[name] = line.slice(cut + 1).trim();
      else if (position < values.length) notes[low(values[position++])] ??= line;
    });
    if (!values.some((v) => notes[low(v)])) return;

    const popular = low(s.popular_value);
    const icon = ICONS[s.icon] || ICONS.sparkle;
    const listId = `${el.id}-list`;
    let current = null;
    let open = !!s.help_open;
    let used = false;
    const use = () => {
      if (used || PS.preview || ctx.design) return;
      used = true;
      PS.track(data, "interact");
    };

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
      const match =
        product.variants.find((v) => low(v[key]) === want && ["option1", "option2", "option3"].every((k) => k === key || v[k] === now[k])) ||
        product.variants.find((v) => low(v[key]) === want);
      if (!match) return;
      const field = [...document.querySelectorAll('form[action*="/cart/add"] [name="id"]')].find((f) => !f.closest(".ps"));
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

    function draw(id) {
      const focused = el.contains(document.activeElement) ? document.activeElement : null;
      const refocus = focused && (focused.dataset.value ? `.ps-optg__opt[data-value="${CSS.escape(focused.dataset.value)}"]` : ".ps-optg__toggle");
      const variant = PS.variant(ctx, id);
      current = variant ? variant[key] : values[0];
      const note = notes[low(current)];
      const rows = values
        .filter((v) => notes[low(v)])
        .map((v) => {
          const on = low(v) === low(current);
          return `<li><button type="button" class="ps-optg__opt${on ? " is-on" : ""}" data-value="${PS.esc(v)}" aria-pressed="${on}">
            <span class="ps-optg__dot" aria-hidden="true"></span>
            <span class="ps-optg__opt-main"><span class="ps-optg__opt-name">${PS.esc(v)}${
              popular && low(v) === popular && s.popular_label ? ` <em class="ps-optg__tag">${PS.esc(s.popular_label)}</em>` : ""
            }</span><span class="ps-optg__opt-note">${PS.esc(notes[low(v)])}</span></span></button></li>`;
        })
        .join("");
      const showAll = s.show_all !== false && rows && values.length > 1;
      el.innerHTML = `<div class="ps-optg__box ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">
        ${s.heading ? `<p class="ps-optg__heading ps-heading">${PS.esc(s.heading)}</p>` : ""}
        <div class="ps-optg__now" aria-live="polite">
          <span class="ps-icon-badge">${svg(icon)}</span>
          <p class="ps-optg__text">${
            note
              ? `<strong class="ps-optg__value">${PS.esc(current)}</strong><span class="ps-optg__sep" aria-hidden="true"> · </span>${PS.esc(note)}`
              : `<span class="ps-muted">${PS.esc(s.empty_text || "")}</span>`
          }</p>
        </div>
        ${
          showAll
            ? `<button type="button" class="ps-optg__toggle" aria-expanded="${open}" aria-controls="${listId}">${PS.esc(s.help_label || "Help me choose")}${svg(
                '<path d="m6 9 6 6 6-6"/>',
                "ps-icon ps-optg__chev",
              )}</button>
        <ul class="ps-optg__list" id="${listId}"${open ? "" : " hidden"}>${rows}</ul>`
            : ""
        }
      </div>`;
      if (!note && !showAll) el.innerHTML = "";
      if (refocus) el.querySelector(refocus)?.focus();
    }

    el.addEventListener("click", (event) => {
      const toggle = event.target.closest(".ps-optg__toggle");
      if (toggle) {
        open = !open;
        toggle.setAttribute("aria-expanded", open);
        el.querySelector(".ps-optg__list").hidden = !open;
        use();
        return;
      }
      const opt = event.target.closest(".ps-optg__opt");
      if (opt) {
        use();
        choose(opt.dataset.value);
      }
    });

    draw();
    PS.onVariantChange((id) => el.isConnected && draw(id));
  },
]);
