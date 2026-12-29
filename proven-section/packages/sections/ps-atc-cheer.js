/* Add-to-Cart Cheer: after a successful add to cart, a short "Great choice!"
   message right at the theme's Add to cart button. It stays until the
   shopper does something else, and can hold the theme's cart drawer back
   for a moment so the message is seen. */
(window.PSQ = window.PSQ || []).push([
  "atc-cheer",
  {
    interact: false, // the layer's own controls only, see mount()
    cls: () => "ps-cheer-mount",
    html: () => "", // a page-level layer; previews draw it in place (mount)
    mount(el, data, PS) {
      const { s, ctx } = data;
      const bus = (window.__psAtc = window.__psAtc || {});
      const name = ctx.customer?.first_name || (ctx.design || PS.preview ? "Anna" : "");
      const anim = s.animation || "check";
      // The icon in the circle: a built-in one, an uploaded one, or none.
      const P = {
        check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
        heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
        star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
        sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
        cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
      };
      const iconName = s.icon || "check";
      const check =
        PS.iconImg(iconName, "ps-cheer__check") ||
        (P[iconName] ? `<svg class="ps-cheer__check" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[iconName]}</svg>` : "");

      /** The message for an added item (escaped HTML). */
      function text(item) {
        const product = item?.product_title || item?.title || ctx.product?.title || "";
        const template = name && s.message_named ? s.message_named : s.message || "Great choice!";
        return PS.fill(template, { first_name: name, name, product });
      }
      // Shared with the Added-to-Cart Popup: if it is on the page, it shows
      // this message inside the popup and this cheer stands down.
      if (!bus.cheerText) bus.cheerText = text;

      const sub = s.subline ? `<span class="ps-cheer__sub">${PS.esc(s.subline)}</span>` : "";
      const link = PS.has(s.link_label) ? `<a class="ps-cheer__link" href="${PS.esc(PS.or(s.link_url, ctx.routes.cart || "/cart"))}">${PS.esc(s.link_label)}</a>` : "";
      const confetti = () =>
        anim === "confetti" && !PS.reducedMotion()
          ? `<span class="ps-cheer__burst" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg;--d:${34 + (i % 3) * 12}px"></i>`).join("")}</span>`
          : "";
      const pill = (item) =>
        `<div class="ps-cheer__pill ps-cheer--${PS.esc(anim)}">${check ? `<span class="ps-cheer__icon">${check}</span>` : ""}<span class="ps-cheer__text"><b class="ps-cheer__msg">${text(item)}</b>${sub}${link}</span>${confetti()}</div>`;

      // One cheer per page, even with two blocks of this type.
      if (!ctx.design && !PS.preview) {
        if (bus.cheerOwner?.isConnected && bus.cheerOwner !== el) return;
        bus.cheerOwner = el;
      }
      // Previews: the message in place, above a stand-in button.
      if (PS.preview) {
        el.classList.add("ps-cheer", "ps-cheer--inline");
        const slotHtml = `<div class="ps-cheer__slot" role="status">${pill(null)}</div>`;
        const demo = `<div class="ps-cheer__demo" aria-hidden="true">${PS.esc(s.demo_button || "Add to cart")}</div>`;
        // "Show: After add to cart": the message as it appears on the store (above or below the button, entrance played).
        const after = PS.previewState === "added";
        el.innerHTML = after && s.position === "below" ? demo + slotHtml : slotHtml + demo;
        if (after) requestAnimationFrame(() => el.classList.add("is-shown"));
        return;
      }

      const SUBMIT = 'form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]';
      function themeButton() {
        const buttons = [...document.querySelectorAll(SUBMIT)].filter((b) => !b.closest(".ps"));
        return buttons.find((b) => b.offsetParent !== null) || buttons[0] || null;
      }
      // The button's own row: climb out of side-by-side layouts (quantity +
      // button) so the message gets a full line of its own.
      function rowOf(button) {
        let row = button;
        while (row.parentElement && row.parentElement !== document.body && !row.parentElement.matches("form")) {
          const css = getComputedStyle(row.parentElement);
          const sideBySide =
            (css.display.includes("flex") && !css.flexDirection.startsWith("column")) ||
            (css.display.includes("grid") && css.gridTemplateColumns.trim().split(/\s+/).length > 1);
          if (!sideBySide) break;
          row = row.parentElement;
        }
        return row;
      }

      let slot = null;
      function place() {
        const button = themeButton();
        if (!slot || (slot === el && button)) {
          slot = button ? PS.portal(el, `ps-cheer ps-look--${s.look || "classic"} ps-cheer--${s.position}`) : el;
          slot.classList.add("ps-cheer");
          slot.setAttribute("role", "status");
          if (link) slot.addEventListener("click", (event) => event.target.closest(".ps-cheer__link") && PS.track(data, "interact"));
        }
        if (button && slot !== el) {
          const row = rowOf(button);
          if (s.position === "below") row.after(slot);
          else row.before(slot);
          // In themes where the form itself is the row (Horizon: quantity + button),
          // take a whole line so the button isn't pushed onto a new one.
          const parent = slot.parentElement && getComputedStyle(slot.parentElement);
          if (parent && parent.display.includes("flex") && !parent.flexDirection.startsWith("column")) {
            slot.style.flex = "0 0 100%";
            slot.style.order = s.position === "below" ? "99" : "-1";
            if (parent.flexWrap === "nowrap") slot.parentElement.style.flexWrap = "wrap";
          } else if (parent && parent.display.includes("grid")) slot.style.gridColumn = "1 / -1";
        }
        return slot;
      }

      let hideTimer = null;
      let armed = false;
      function hide() {
        if (!slot || !slot.classList.contains("is-shown")) return;
        slot.classList.remove("is-shown");
        setTimeout(() => {
          if (!slot.classList.contains("is-shown")) slot.innerHTML = "";
        }, 220);
      }
      function show(item) {
        const target = place();
        target.innerHTML = pill(item);
        target.classList.remove("is-shown");
        void target.offsetWidth;
        target.classList.add("is-shown");
        clearTimeout(hideTimer);
        armed = false;
        // It stays until the next interaction (another size, colour…), as in
        // the winning test, or for the time set.
        setTimeout(() => (armed = true), 600);
        if (Number(s.hide_after) > 0) hideTimer = setTimeout(hide, Number(s.hide_after) * 1000);
      }

      if (ctx.design) {
        requestAnimationFrame(() => show(null));
        return;
      }

      // Hold the theme's cart drawer back for a moment so the cheer is seen.
      const delay = Number(s.delay_ms) || 0;
      let holdTimer = null;
      const hold = (ms) => {
        document.documentElement.classList.add("ps-cheer-hold");
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => document.documentElement.classList.remove("ps-cheer-hold"), ms);
      };
      const popupOn = () => typeof bus.popup === "function" && bus.popup();
      document.addEventListener(
        "click",
        (event) => {
          const hit = event.target.closest?.(SUBMIT);
          if (bus.cheerOwner === el && hit && !hit.closest(".ps") && delay && !popupOn()) hold(delay + 4000);
        },
        true,
      );
      ["change", "click"].forEach((type) =>
        document.addEventListener(type, (event) => {
          if (armed && !event.target.closest?.(".ps-cheer")) hide();
        }),
      );

      // The live region exists before its message, so screen readers announce it.
      requestAnimationFrame(place);
      PS.onAddToCart(({ source, item }) => {
        // Another owner: a newer copy of this block (the theme drew its section again) has taken over.
        if (bus.cheerOwner !== el || source === "form" || popupOn()) return;
        const added = item?.items ? item.items[0] : item;
        show(added);
        if (delay) hold(delay);
      });
    },
  },
]);
