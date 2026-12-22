/* Discount Applied Banner: shoppers who arrive through a discount link
   (/discount/CODE, ?discount=CODE or your own ?code=) see that their code is
   active, on every page of the visit, until they close it. */
(window.PSQ = window.PSQ || []).push([
  "discount-applied",
  (el, data, PS) => {
    const { s, ctx } = data;
    const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const instant = ctx.design || PS.preview;
    const KEY = "elx_ps_dsc";
    PS.tokens(el, s);
    el.classList.add("ps-dsc");

    // "SAVE15 = 15% off" lines → { SAVE15: "15% off" }
    const offers = {};
    String(s.offers || "")
      .split(/\n/)
      .forEach((line) => {
        const match = line.match(/^\s*([^=:]+?)\s*[=:]\s*(.+?)\s*$/);
        if (match) offers[match[1].toUpperCase()] = match[2];
      });
    const session = () => {
      try {
        return window.sessionStorage;
      } catch {
        return null;
      }
    };
    const cookie = () => {
      try {
        // Sandboxed frames throw on document.cookie.
        const match = document.cookie.match(/(?:^|;\s*)discount_code=([^;]+)/);
        return match ? decodeURIComponent(match[1]) : "";
      } catch {
        return "";
      }
    };

    // Where the code comes from: the URL now, else Shopify's cookie, else
    // what this visit already showed.
    const params = new URLSearchParams(location.search);
    const custom = s.url_param ? params.get(s.url_param) : "";
    const fromUrl = (params.get("discount") || custom || "").trim();
    let code = fromUrl || cookie() || session()?.getItem(KEY) || "";
    code = code.split(",")[0].trim().slice(0, 60).toUpperCase();
    // Editor preview "Show:": a code that isn't on the list (the fallback offer text; hidden when only listed codes show).
    const other = PS.previewState === "other";
    if (other) code = "SPRING20";
    // With "Only show for codes in the list" on, the store shows nothing: say so in the preview.
    const hiddenNote = other && s.only_listed && !(code in offers);
    if (instant && !code) code =Object.keys(offers)[0] || "SAVE15";
    // Your own parameter (?code=SAVE15): apply it the way Shopify's discount links do.
    if (custom && !instant) fetch(`${root}discount/${encodeURIComponent(custom.trim())}`, { credentials: "same-origin" }).catch(() => {});

    const upper = code.toUpperCase();
    const listed = upper in offers;
    const store = session();
    const fresh = !!code && store?.getItem(KEY) !== code;
    if (!instant) {
      if (!code || (s.only_listed && !listed)) return;
      if (ctx.page === "cart" && !s.show_on_cart) return;
      if (store?.getItem(`${KEY}_x`) === code) return; // closed this visit
      store?.setItem(KEY, code);
    }

    const message = hiddenNote
      ? "(Hidden for codes that aren't in your list. Turn off “Only show for codes in the list” to show it with your fallback text.)"
      : PS.fill(s.message || "Your code {code} is active: {offer} at checkout.", {
      code,
      offer: listed ? offers[upper] : s.fallback_offer || "your discount applies",
    }).replace(PS.esc(code), `<b class="ps-dsc__code">${PS.esc(code)}</b>`);
    const ICONS = {
      tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
      gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    };
    const iconName = s.icon || "tag";
    const icon = PS.iconImg(iconName) || (ICONS[iconName] ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[iconName]}</svg>` : "");
    const toast = s.style === "toast";
    const target = toast && !PS.preview ? PS.portal(el, `ps-dsc ps-dsc--toast${s.look ? ` ps-look--${s.look}` : ""}`) : el;
    if (toast) el.classList.add("ps-dsc--toast");
    target.innerHTML = `<div class="ps-dsc__bar${fresh || instant ? " is-new" : ""}" role="status">
${icon ? `<span class="ps-dsc__icon" aria-hidden="true">${icon}</span>` : ""}
<p class="ps-dsc__text">${message}</p>
<button type="button" class="ps-dsc__x" aria-label="${PS.esc(s.close_label || "Close")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
    const bar = target.querySelector(".ps-dsc__bar");
    const close = () => {
      bar.classList.add("is-closing");
      setTimeout(() => (target === el ? (el.hidden = true) : target.remove()), 220);
    };
    target.querySelector(".ps-dsc__x").addEventListener("click", () => {
      if (!instant) {
        PS.track(data, "interact");
        store?.setItem(`${KEY}_x`, code);
      }
      close();
    });
    // A toast steps aside after a few seconds; the banner stays.
    if (toast && !instant && Number(s.toast_seconds) > 0) setTimeout(close, Number(s.toast_seconds) * 1000);
  },
]);
