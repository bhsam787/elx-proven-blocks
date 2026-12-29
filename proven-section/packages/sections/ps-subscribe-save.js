/* Subscribe & Save: two cards, "Subscribe & save 15%" and "One-time
   purchase", each with a "best for" line; the subscription card lists its
   benefits and the delivery frequency. Choosing a card sets selling_plan in
   the theme's product form. Only real selling plans: the plans and prices come
   from /products/<handle>.js; without a plan the section hides (or shows an
   explanatory note with a link). Contract: docs/SECTION_CONTRACT.md */
(() => {
  async function mount(el, data, PS) {
    const { s, ctx } = data;
    const product = ctx.product;
    if (!product) return;
    const svg = (path, cls = "ps-icon") =>
      `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    const IC = {
      check: "m5 12.5 4.2 4.2L19 7",
      star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z",
      heart: "M12 19s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 8.2a3.7 3.7 0 0 1 6.5 2.2C18.5 15 12 19 12 19Z",
      bolt: "M13 4 6 13h5l-1 7 7-9h-5z",
      return: "M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5",
      truck: "M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7M7 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6ZM17.5 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z",
      clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2",
      gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1",
    };
    const ico = (v, d) => (v === "none" ? "" : PS.iconImg(v) || svg(`<path d="${IC[v] || IC[d]}"/>`));
    const CHECK = ico(s.benefit_icon, "check");
    const REPEAT = ico(s.hint_icon, "return");

    // Selling plans: the store's product JSON (the preview makes a sample plan).
    let full = null;
    if (PS.preview) {
      const off = Math.min(50, Math.max(1, Number(s.preview_discount) || 15));
      const plans = [30, 60, 90].map((days, i) => ({ id: i + 1, name: (s.preview_plan || "Every {days} days").replace("{days}", days) }));
      full = {
        selling_plan_groups: [{ selling_plans: plans }],
        variants: product.variants.map((v) => ({
          id: v.id,
          price: v.price,
          selling_plan_allocations: plans.map((p) => ({ selling_plan_id: p.id, price: Math.round((v.price * (100 - off)) / 100) })),
        })),
      };
    } else {
      try {
        const res = await fetch(`${ctx.routes.products}/${encodeURIComponent(product.handle)}.js`, { headers: { Accept: "application/json" } });
        full = res.ok ? await res.json() : null;
      } catch {}
    }
    const plans = (full?.selling_plan_groups || []).flatMap((g) => g.selling_plans || []);
    if (!plans.length) {
      const callout = s.no_plan === "callout" && s.callout_heading;
      if (callout) {
        el.innerHTML = `<div class="ps-sub__callout ps-surface${s.show_border !== false ? " ps-surface--bordered" : ""}">${REPEAT && `<span class="ps-icon-badge">${REPEAT}</span>`}<div>
          <p class="ps-sub__callout-title">${PS.esc(s.callout_heading)}</p>${s.callout_text ? `<p class="ps-sub__callout-text ps-muted">${PS.esc(s.callout_text)}</p>` : ""}
          ${s.callout_link && s.callout_link_label ? `<a class="ps-sub__callout-link" href="${PS.esc(s.callout_link)}">${PS.esc(s.callout_link_label)}</a>` : ""}</div></div>`;
      } else if (ctx.design) {
        el.innerHTML = `<p class="ps-sub__empty ps-muted">${PS.esc(s.empty_note || "This product has no subscription plan, so the section is hidden for shoppers.")}</p>`;
      }
      return;
    }

    const byVariant = (id) => full.variants?.find((v) => v.id === Number(id));
    const allocFor = (v, planId) => v?.selling_plan_allocations?.find((a) => a.selling_plan_id === Number(planId));
    const benefits = String(s.benefits || "")
      .split("\n")
      .map((b) => b.trim())
      .filter(Boolean);
    const name = `${el.id}-mode`;
    let mode = s.default_choice === "once" && !full.requires_selling_plan ? "once" : "sub";
    let planId = plans[0].id;
    let variantId = PS.variantId() || product.variant;
    let offered = true; // false: this variant has no plan

    // The theme's product form (not ours), and its selling_plan field.
    let waiting = false;
    function apply() {
      waiting = false;
      const form = PS.productForm();
      if (!form) return;
      const value = mode === "sub" && offered ? String(planId) : "";
      const fields = [...form.elements].filter((f) => f.name === "selling_plan"); // also those linked with form="…"
      const radios = fields.filter((f) => f.type === "radio");
      if (radios.length) {
        const radio = radios.find((r) => r.value === value);
        if (radio && !radio.checked) {
          radio.checked = true;
          radio.dispatchEvent(new Event("change", { bubbles: true }));
        }
        return;
      }
      let field = fields.find((f) => f.tagName === "SELECT") || fields[0];
      if (!field) {
        field = Object.assign(document.createElement("input"), { type: "hidden", name: "selling_plan" });
        field.dataset.psSub = "1";
        form.appendChild(field);
      }
      field.value = value;
      // An empty hidden field we added stays out of the request.
      if (field.dataset.psSub) field.disabled = !value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // After a tap: the card's new look first, the theme's own work on the change after that paint.
    const applySoon = () => {
      waiting = true;
      requestAnimationFrame(() => setTimeout(() => waiting && apply()));
    };

    function draw() {
      const variant = byVariant(variantId) || full.variants?.[0];
      const price = variant?.price ?? product.price;
      const alloc = allocFor(variant, planId) || variant?.selling_plan_allocations?.[0];
      offered = !!alloc;
      if (!alloc) {
        el.innerHTML = "";
        return;
      }
      planId = alloc.selling_plan_id;
      const saved = Math.max(0, price - alloc.price);
      const pct = price ? Math.round((saved / price) * 100) : 0;
      const saving = saved ? (s.savings_style === "amount" ? PS.money(saved) : `${pct}%`) : "";
      const subTitle = saving ? PS.fill(s.sub_title || "Subscribe & save {saving}", { saving }) : PS.esc(s.sub_title_plain || "Subscribe");
      const card = (key, title, best, priceHtml, extra = "") => `<label class="ps-sub__card${mode === key ? " is-on" : ""}">
        <input type="radio" class="ps-visually-hidden" name="${name}" value="${key}"${mode === key ? " checked" : ""}>
        <span class="ps-sub__radio" aria-hidden="true"></span>
        <span class="ps-sub__main"><span class="ps-sub__title">${title}</span>${best ? `<span class="ps-sub__best">${PS.esc(best)}</span>` : ""}</span>
        <span class="ps-sub__price">${priceHtml}</span>${extra}</label>`;
      const freq =
        plans.length > 1
          ? `<label class="ps-sub__freq"><span>${PS.esc(s.frequency_label || "Delivery")}</span><select class="ps-sub__select">${plans
              .filter((p) => allocFor(variant, p.id))
              .map((p) => `<option value="${p.id}"${p.id === planId ? " selected" : ""}>${PS.esc(p.name)}</option>`)
              .join("")}</select></label>`
          : `<p class="ps-sub__freq-one ps-muted">${PS.esc(plans[0].name)}</p>`;
      const details =
        mode === "sub"
          ? `<span class="ps-sub__more">${benefits.length ? `<ul class="ps-sub__benefits">${benefits.map((b) => `<li>${CHECK}<span>${PS.esc(b)}</span></li>`).join("")}</ul>` : ""}${freq}</span>`
          : "";
      const sub = card(
        "sub",
        `${subTitle}${saving && s.badge ? ` <em class="ps-sub__badge">${PS.fill(s.badge, { saving })}</em>` : ""}`,
        s.sub_best,
        `<strong>${PS.esc(PS.money(alloc.price))}</strong>${saved ? `<s>${PS.esc(PS.money(price))}</s>` : ""}${s.per_delivery ? `<small>${PS.esc(s.per_delivery)}</small>` : ""}`,
        details,
      );
      const once = full.requires_selling_plan
        ? ""
        : card("once", PS.esc(s.once_title || "One-time purchase"), s.once_best, `<strong>${PS.esc(PS.money(price))}</strong>`);
      el.innerHTML = `<div class="ps-sub__box">${s.heading ? `<p class="ps-sub__heading ps-heading">${PS.esc(s.heading)}</p>` : ""}
        <div class="ps-sub__cards" role="radiogroup"${s.heading ? ` aria-label="${PS.esc(s.heading)}"` : ""}>${s.order === "once_first" ? once + sub : sub + once}</div>
        ${mode === "once" && saved && s.once_hint ? `<p class="ps-sub__hint">${REPEAT}<span>${PS.fill(s.once_hint, { amount: PS.money(saved), saving })}</span></p>` : ""}${s.info_label && s.info_link ? `<a class="ps-sub__info" href="${PS.esc(s.info_link)}">${PS.esc(s.info_label)}</a>` : ""}</div>`;
    }

    el.addEventListener("change", (event) => {
      const t = event.target;
      if (t.name === name) mode = t.value;
      else if (t.classList.contains("ps-sub__select")) planId = Number(t.value);
      else return;
      const focus = t.name === name ? `input[value="${mode}"]` : ".ps-sub__select";
      draw();
      el.querySelector(focus)?.focus();
      applySoon();
      PS.track(data, "interact");
    });
    PS.onVariantChange((id) => {
      if (!el.isConnected) return;
      variantId = id;
      draw();
      apply();
    });
    // A theme that re-renders its form after a variant change drops our field: put it back before the add.
    // Also for a tap on Add to cart before applySoon ran.
    document.addEventListener(
      "submit",
      (event) => {
        if (el.isConnected && event.target === PS.productForm() && (waiting || (mode === "sub" && offered && !new FormData(event.target).has("selling_plan")))) apply();
      },
      true,
    );
    draw();
    apply();
  }
  (window.PSQ = window.PSQ || []).push([
    "subscribe-save",
    {
      interact: false, // choosing a card or a frequency only
      cls: ({ s }) => `ps-sub${s.show_border === false ? " ps-sub--flat" : ""}`,
      html: () => "", // without a selling plan there is no section, and only the product's JSON knows
      mount: (el, data, PS) => mount(el, data, PS).catch((error) => console.error("[ELX Proven Section] subscribe-save failed", error)),
    },
  ]);
})();
