/* Free gift progress: "Spend €18 more and get a beanie for free", then the
   shopper adds the gift with a tap (or it is added automatically, only for a
   real one-option gift product). The gift line carries the hidden property
   _gift; it is removed again when the cart drops below the amount. A gift the
   shopper removed is never re-added. The app's discount Function takes 100%
   off one gift unit (line property _elx_s = this section's code) while the
   rest of the cart reaches the amount. */
(window.PSQ = window.PSQ || []).push([
  "free-gift-progress",
  {
    interact: false, // the gift's own buttons only, not its link
    cls: () => "ps-gift",
    // Hidden until the gift product and the cart are known.
    style: ({ s }, PS) => `${PS.style(s)}display: none; `,
    html: () => "",
    mount(el, data, PS) {
      const { s, ctx } = data;
      const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
      const live = !PS.preview && !ctx.design;
      const onCartPage = ctx.page === "cart" || ctx.template === "cart";
      const goal = Math.round((Number(s.threshold) || 0) * 100 * Number(window.Shopify?.currency?.rate || 1));
      if (!(goal > 0)) return;
      const key = `elx_ps_gift_${data.code}`;
      // "added": we put the gift in; "declined": the shopper took it out.
      const flag = {
        get() {
          try {
            return sessionStorage.getItem(key);
          } catch {
            return "declined";
          }
        },
        set(value) {
          try {
            if (value) sessionStorage.setItem(key, value);
            else sessionStorage.removeItem(key);
          } catch {}
        },
      };
      const sized = (url) => (url ? `${url.startsWith("//") ? "https:" : ""}${url}${url.includes("?") ? "&" : "?"}width=200` : "");
      const fill = (template, values) =>
        PS.esc(template || "").replace(/\{(\w+)\}/g, (all, name) => (name in values ? values[name] : all));
      // Core's icon with a thinner line, and its sparkle without the small second star.
      const GIFT_ICON = PS.icon(s.icon || "gift")
        .replace("ps-icon", "ps-icon ps-gift__ico")
        .replace('stroke-width="1.8"', 'stroke-width="1.6"')
        .replace(/(<path[^>]*>)<path[^>]*>/, "$1");

      let gift = null;
      let picked = null;
      let busy = false;
      let pct = 0;

      async function loadGift() {
        const sample = () => {
          const r = window.PS_PREVIEW_DATA?.recommendations?.[0];
          return r ? { title: r.title, price: r.price, image: r.image, url: "", choices: [{ id: r.variant_id || 1, title: "" }] } : null;
        };
        const handle = String(s.gift_product || "").trim();
        // Previews: the picked gift (the preview knows it), else a sample.
        if (!handle) return PS.preview ? sample() : null;
        const p = await fetch(`${root}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (!p) return PS.preview ? sample() : null;
        const wanted = String(s.gift_options || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
        const choices = (p.variants || [])
          .filter((v) => v.available && (!wanted.length || [v.title, v.option1].some((t) => wanted.includes(String(t).toLowerCase()))))
          .slice(0, 3)
          .map((v) => ({ id: v.id, title: v.title === "Default Title" ? "" : v.title, price: v.price }));
        // A sold-out gift is never promised.
        if (!choices.length) return PS.preview ? sample() : null;
        return { title: p.title, price: choices[0].price ?? p.price, image: sized(p.featured_image), url: p.url || `${root}products/${handle}`, choices };
      }

      const read = (c) => {
        const lines = (c.items || []).filter((item) => item.properties?._gift);
        const giftCents = lines.reduce((sum, item) => sum + (Number(item.final_line_price) || 0), 0);
        const giftQty = lines.reduce((sum, item) => sum + item.quantity, 0);
        const others = (Number(c.item_count) || 0) - giftQty;
        const base = (Number(c.total_price) || 0) - giftCents;
        return { lines, base, others, unlocked: others > 0 && base >= goal };
      };

      // Our own cart changes: let the theme know; the cart page reloads to show its lines.
      const changed = (c) => {
        if (onCartPage) return location.reload();
        PS.cartEvents(c);
      };

      async function add(id, auto) {
        if (busy) return;
        busy = true;
        el.querySelector(".ps-gift__add")?.setAttribute("aria-busy", "true");
        try {
          if (!auto) PS.track(data, "interact");
          const c = await PS.addToCart({ id, quantity: 1, properties: { _gift: "free-gift", _elx_s: data.code } });
          if (!auto) PS.track(data, "add_to_cart");
          flag.set("added");
          if (onCartPage && !PS.preview) return location.reload();
          busy = false;
          if (PS.preview) draw({ lines: [{}], base: goal, others: 1, unlocked: true });
          else if (c) sync(c);
        } catch {
          busy = false;
          flag.set("declined");
          el.querySelector(".ps-gift__add")?.removeAttribute("aria-busy");
        }
      }

      async function sync(c) {
        if (!el.isConnected) return;
        const st = read(c);
        if (live && !busy) {
          if (!st.unlocked && st.lines.length && s.auto_remove !== false) {
            busy = true;
            try {
              const updates = Object.fromEntries(st.lines.map((line) => [line.key, 0]));
              const next = await fetch(`${root}cart/update.js`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({ updates }),
              }).then((r) => (r.ok ? r.json() : null));
              if (next) {
                if (flag.get() !== "declined") flag.set(null);
                busy = false;
                changed(next);
                return sync(next);
              }
            } catch {}
            busy = false;
          }
          if (st.unlocked && st.lines.length) flag.set("added");
          else if (st.unlocked && flag.get() === "added") flag.set("declined");
          if (st.unlocked && !st.lines.length && s.auto_add && gift.choices.length === 1 && !flag.get()) return add(gift.choices[0].id, true);
        }
        draw(st);
      }

      function draw(st) {
        const name = PS.esc(s.gift_name || gift.title);
        const added = st.unlocked && st.lines.length > 0;
        const worth = s.show_value !== false && gift.price ? fill(s.value_text || "{value}", { value: PS.esc(PS.money(gift.price, ctx)) }) : "";
        let msg;
        if (added) msg = PS.esc(s.added_text);
        else if (st.unlocked) msg = fill(s.unlocked_text, { gift: `<b>${name}</b>` });
        else if (st.others <= 0) msg = fill(s.empty_text, { gift: `<b>${name}</b>`, threshold: `<strong>${PS.esc(PS.money(goal, ctx))}</strong>` });
        else msg = fill(s.progress_text, { gift: `<b>${name}</b>`, amount: `<strong class="ps-gift__left">${PS.esc(PS.money(goal - st.base, ctx))}</strong>` });
        const next = st.unlocked ? 100 : Math.max(0, Math.min(100, (st.base / goal) * 100));
        const media = gift.image
          ? `<img class="ps-gift__img" src="${PS.esc(gift.image)}" width="72" height="72" alt="${PS.esc(gift.title)}" loading="lazy">`
          : GIFT_ICON;
        const many = gift.choices.length > 1;
        const labelId = `${el.id}-pick`;
        const pick =
          st.unlocked && !added
            ? `<div class="ps-gift__pick">${
                many
                  ? `<p class="ps-gift__choose" id="${labelId}">${PS.esc(s.choose_text)}</p><div class="ps-gift__opts" role="radiogroup" aria-labelledby="${labelId}">${gift.choices
                      .map((c) => `<button type="button" class="ps-gift__opt" role="radio" aria-checked="${c.id === picked}" data-id="${c.id}">${PS.esc(c.title)}</button>`)
                      .join("")}</div>`
                  : ""
              }<button type="button" class="ps-gift__add"${many && !picked ? " disabled" : ""}>${GIFT_ICON}<span>${PS.esc(s.button_label || "Add")}</span></button></div>`
            : "";
        el.style.display = "";
        el.innerHTML = `<div class="ps-gift__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}${st.unlocked ? " is-unlocked" : ""}${added ? " is-added" : ""}">
  ${gift.url ? `<a class="ps-gift__media" href="${PS.esc(gift.url)}">${media}</a>` : `<span class="ps-gift__media">${media}</span>`}
  <div class="ps-gift__body"><p class="ps-gift__eyebrow"><span class="ps-gift__tag">${PS.esc(s.eyebrow)}</span>${worth ? `<span class="ps-gift__worth">${worth}</span>` : ""}</p>
  <p class="ps-gift__msg" aria-live="polite">${msg}${s.shop_label && s.shop_link && !st.unlocked ? ` <a class="ps-gift__shop" href="${PS.esc(s.shop_link)}">${PS.esc(s.shop_label)}</a>` : ""}</p>
  <div class="ps-gift__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(next)}" aria-label="${PS.esc(s.eyebrow || "Free gift")}"><span class="ps-gift__fill" style="width:${pct}%"></span></div>
  ${pick}</div></div>`;
        // Animate from the last width to the new one.
        requestAnimationFrame(() => {
          const bar = el.querySelector(".ps-gift__fill");
          if (bar) bar.style.width = `${next}%`;
        });
        pct = next;
        el.querySelectorAll(".ps-gift__opt").forEach((chip) =>
          chip.addEventListener("click", () => {
            picked = Number(chip.dataset.id);
            el.querySelectorAll(".ps-gift__opt").forEach((other) => other.setAttribute("aria-checked", String(other === chip)));
            el.querySelector(".ps-gift__add")?.removeAttribute("disabled");
            PS.track(data, "interact");
          }),
        );
        el.querySelector(".ps-gift__add")?.addEventListener("click", () => add(many ? picked : gift.choices[0].id, false));
      }

      loadGift().then((g) => {
        if (!g) {
          if (ctx.design) el.style.display = "", (el.innerHTML = '<p class="ps-gift__hint">Free gift progress: choose an available gift product in the ELX app.</p>');
          return;
        }
        gift = g;
        if (s.gift_image) gift.image = PS.sized(s.gift_image, 240);
        if (PS.preview) {
          const total = Number(window.PS_PREVIEW_DATA?.cart?.total_price) || 0;
          // "Show:" in the editor: unlocked (with option chips when the gift has options), added, empty cart.
          const st = PS.previewState;
          const opts = String(s.gift_options || "").split(",").map((x) => x.trim()).filter(Boolean);
          if (st === "reached" && opts.length > 1) gift.choices = opts.slice(0, 3).map((title, i) => ({ id: i + 1, title }));
          if (st === "reached" || st === "added") return draw({ lines: st === "added" ? [{}] : [], base: goal, others: 1, unlocked: true });
          return draw(read({ item_count: st === "empty" ? 0 : 2, total_price: st === "empty" ? 0 : total, items: [] }));
        }
        PS.liveCart.on(sync, true);
      });
    },
  },
]);
