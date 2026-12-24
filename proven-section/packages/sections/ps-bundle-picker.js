/* Bundle picker (retired, replaced by Bundles; sections made before still work): quantity steps
   with their price, which set the quantity of the theme's product form. */
(() => {
  /** The theme's quantity input: inside the form, or linked with form="…" (Dawn). */
  function quantityInputs(form) {
    const inputs = [...form.querySelectorAll('[name="quantity"]')];
    // getAttribute: form.id would return an <input name="id"> inside the form.
    const formId = form.getAttribute("id");
    if (formId) inputs.push(...document.querySelectorAll(`[name="quantity"][form="${CSS.escape(formId)}"]`));
    if (!inputs.length) {
      const hidden = document.createElement("input");
      hidden.type = "hidden";
      hidden.name = "quantity";
      hidden.dataset.psBundle = "1";
      form.appendChild(hidden);
      inputs.push(hidden);
    }
    return inputs;
  }

  function nearBuyButton(el) {
    const button = [...document.querySelectorAll('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]')].find((node) => !node.closest(".ps"));
    if (!button) return false;
    const a = el.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    return Math.abs(a.top - b.top) < 600 && Math.abs(a.left - b.left) < 700;
  }

  /** What a step costs: all, without the discount, and each. */
  const prices = (price, qty, discount) => {
    const total = Math.round(((100 - discount) * price * qty) / 100);
    return { full: price * qty, total, each: Math.round(total / qty) };
  };

  function mount(el, { ctx }, PS) {
    const reprice = (id) => {
      const price = ctx.product?.variants.find((variant) => variant.id === id)?.price;
      if (!price) return;
      el.querySelectorAll(".ps-bundle__tier").forEach((tier) => {
        for (const [key, cents] of Object.entries(prices(price, Number(tier.dataset.qty), Number(tier.dataset.discount)))) {
          const node = tier.querySelector(`[data-ps-${key}]`);
          if (node) node.textContent = PS.money(cents, ctx);
        }
      });
    };
    const apply = () => {
      const checked = el.querySelector("input:checked");
      const form = PS.productForm();
      if (!checked || !form) return;
      quantityInputs(form).forEach((input) => {
        input.value = checked.value;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    el.addEventListener("change", (event) => {
      // The choice shows first: the theme's own work on a new quantity can be heavy.
      if (event.target.matches('input[type="radio"]')) requestAnimationFrame(() => setTimeout(apply));
    });
    // Pre-selecting a bigger step changes the quantity: only do that where
    // shoppers can see it, right by the buy button. Elsewhere the picker
    // starts at the step matching the quantity already shown.
    if (PS.preview || nearBuyButton(el)) apply();
    else {
      const field = [...document.querySelectorAll('[name="quantity"]')].find((node) => !node.closest(".ps"));
      const qty = String(Number(field?.value) || 1);
      const match = [...el.querySelectorAll('input[type="radio"]')].find((input) => input.value === qty);
      if (match) match.checked = true;
    }
    PS.onVariantChange(reprice);
    // The browser may have restored another choice than the one the page was printed with.
    if (PS.variantId() !== ctx.product?.variant) reprice(PS.variantId());
  }

  (window.PSQ = window.PSQ || []).push([
    "bundle-picker",
    {
      cls: () => "ps-bundle",
      html({ s, id, ctx }, PS) {
        const { product } = ctx;
        const price = product?.variants.find((variant) => variant.id === product.variant)?.price || product?.price || 0;
        // Prepared in the app there is no price yet: the amounts keep their place, unseen.
        const unseen = ctx.currency ? "" : ' style="visibility:hidden"';
        const money = (tag, key, cents, cls = "") => `<${tag}${cls} data-ps-${key}${unseen}>${PS.esc(PS.money(cents, ctx))}</${tag}>`;
        let tiers = "";
        for (let i = 1; i <= 12; i++) {
          const qty = Number(s[`qty_${i}`]) || 0, label = s[`label_${i}`], badge = s[`badge_${i}`], discount = Number(s[`discount_${i}`]) || 0;
          if (!PS.has(label) || qty <= 0) continue;
          const cost = prices(price, qty, discount);
          tiers += `<label class="ps-bundle__tier${PS.has(badge) ? " has-badge" : ""}" data-qty="${qty}" data-discount="${discount}">
            <input class="ps-visually-hidden" type="radio" name="${id}-tier" value="${qty}"${i === Number(s.default_tier) ? " checked" : ""}>
            ${PS.has(badge) ? `<span class="ps-bundle__badge">${badge}</span>` : ""}
            <span class="ps-bundle__radio" aria-hidden="true"></span>
            <span class="ps-bundle__main">
              <span class="ps-bundle__title"><strong class="ps-bundle__label">${label}</strong>${discount > 0 ? `<span class="ps-bundle__save">${String(s.save_text ?? "").split("{percent}").join(discount)}</span>` : ""}</span>
              <span class="ps-bundle__each ps-muted">${money("span", "each", cost.each)} ${s.each_text ?? ""}</span>
            </span>
            <span class="ps-bundle__price">
              ${money("strong", "total", cost.total)}
              ${discount > 0 ? money("s", "full", cost.full, ' class="ps-muted"') : ""}
            </span>
          </label>`;
        }
        const rule = '<span class="ps-bundle__rule" aria-hidden="true"></span>';
        return `${PS.has(s.heading) ? `<p class="ps-bundle__heading">${rule}<span>${s.heading}</span>${rule}</p>` : ""}
          <div class="ps-bundle__tiers" role="radiogroup" aria-label="${PS.esc(PS.or(s.heading, "Quantity"))}">${tiers}</div>`;
      },
      mount,
    },
  ]);
})();
