/* Discount Applied Banner: shoppers who arrive through a discount link
   (/discount/CODE, ?discount=CODE or your own ?code=) see that their code is
   active, on every page of the visit, until they close it. */
(window.PSQ = window.PSQ || []).push([
  "discount-applied",
  {
    interact: false, // only the link and the close button, also when they sit in the toast
    cls: () => "ps-dsc",
    html: () => "", // the code is in the page's URL or cookie
    mount(el, data, PS) {
      const { s, ctx } = data;
      const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
      const instant = ctx.design || PS.preview;
      const KEY = "elx_ps_dsc";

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
      if (instant && !code) code = Object.keys(offers)[0] || "SAVE15";
      // Your own parameter (?code=SAVE15): apply it the way Shopify's discount links do.
      if (custom && !instant) fetch(`${root}discount/${encodeURIComponent(custom.trim())}`, { credentials: "same-origin" }).catch(() => {});

      const listed = code in offers;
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
            offer: listed ? offers[code] : s.fallback_offer || "your discount applies",
          }).replace(PS.esc(code), (text) => `<b class="ps-dsc__code">${text}</b>`);
      const link = !hiddenNote && PS.has(s.link_label) && PS.has(s.link_url) ? ` <a class="ps-dsc__link" href="${PS.esc(s.link_url)}">${PS.esc(s.link_label)}</a>` : "";
      const TAG = '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>';
      const name = s.icon || "tag";
      const svg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
      // Core's shapes (its sparkle without the small second star); the tag is this section's own.
      const icon = name === "none" ? "" : name === "tag" ? `${svg}${TAG}</svg>` : PS.icon(name).replace(/<svg.*?>/, svg).replace(/(<path[^>]*>)<path[^>]*>/, "$1");
      const toast = s.style === "toast";
      const target = toast && !PS.preview ? PS.portal(el, `ps-dsc ps-dsc--toast${s.look ? ` ps-look--${s.look}` : ""}`) : el;
      if (toast) el.classList.add("ps-dsc--toast");
      target.innerHTML = `<div class="ps-dsc__bar${fresh || instant ? " is-new" : ""}" role="status">
  ${icon ? `<span class="ps-dsc__icon" aria-hidden="true">${icon}</span>` : ""}
  <p class="ps-dsc__text">${message}${link}</p>
  <button type="button" class="ps-dsc__x" aria-label="${PS.esc(s.close_label || "Close")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
      const bar = target.querySelector(".ps-dsc__bar");
      const close = () => {
        bar.classList.add("is-closing");
        setTimeout(() => (target === el ? (el.hidden = true) : target.remove()), 220);
      };
      if (!instant) target.querySelector(".ps-dsc__link")?.addEventListener("click", () => PS.track(data, "interact"));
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
  },
]);
