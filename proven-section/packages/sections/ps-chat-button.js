/* WhatsApp Chat Button: a floating button (PS.portal, one per page) that opens
   a greeting card (name, photo, reply time, online/away by opening hours),
   then WhatsApp (wa.me) with a pre-filled message about the page. */
(window.PSQ = window.PSQ || []).push([
  "chat-button",
  {
    interact: false, // the layer's own controls only, see mount()
    cls: () => "ps-chat-mount",
    html: () => "", // a page-level layer; previews draw it in place (mount)
    mount(el, data, PS) {
      const { s, ctx } = data;
      const esc = PS.esc;
      const preview = PS.preview;
      const instant = preview || ctx.design;
      let digits = String(s.phone || "").replace(/\D/g, "").replace(/^00/, "");
      if (digits.length < 7) {
        if (!instant) return;
        if (ctx.design) el.innerHTML = `<p class="ps-chat__setup">Add your WhatsApp number in the ELX app. Shoppers don't see the button until then.</p>`;
        digits = "15550000000"; // sample, previews only
      }
      if (!instant) {
        if (document.querySelector('.ps-portal[data-ps-type="chat-button"]')) return;
        const key = { index: "show_home", product: "show_product", collection: "show_collection", cart: "show_cart" }[ctx.page] || "show_other";
        if (s[key] === false) return;
      }

      // Opening hours, in the store's time zone (ctx.tz, IANA; DST included). Blank (admin preview): the browser's zone.
      let online = true;
      if (s.hours_enabled) {
        const fmt = (timeZone) => new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" });
        let f;
        try { f = fmt(ctx.tz || undefined); } catch { f = fmt(); }
        const p = {};
        for (const x of f.formatToParts(new Date())) p[x.type] = x.value;
        const [d0, d1] = String(s.days || "1-5").split("-").map(Number);
        const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
        const hour = (Number(p.hour) % 24) + Number(p.minute) / 60;
        const from = Number(s.open_hour ?? 9);
        const to = Number(s.close_hour ?? 18);
        const inDays = d0 <= d1 ? day >= d0 && day <= d1 : day >= d0 || day <= d1;
        online = inDays && (from < to ? hour >= from && hour < to : hour >= from || hour < to);
      }

      const page = ctx.product?.title || document.title.split(/\s[–|-]\s/)[0] || "";
      const href = () => {
        const text = String(s.message || "").replace(/\{(product|url)\}/g, (m, k) => (k === "url" ? location.origin + location.pathname : page));
        return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
      };
      const id = `${el.id || `ps-chat-${data.code}`}-card`;
      const ICONS = {
        chat: '<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5Z"/><path d="M9 10h6M9 13.2h4"/>',
        phone: '<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4"/><path d="M10.5 18h3"/>',
        users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.3" r="2.6"/><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2"/>',
        heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      };
      const icon =
        PS.iconImg(s.icon, "ps-chat__icon") ||
        `<svg class="ps-chat__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[s.icon] || ICONS.chat}</svg>`;
      const card = s.show_card !== false;
      const reply = online ? s.reply_time || "" : "";
      const status = s.hours_enabled ? (online ? s.online_label || "Online" : s.offline_label || "Away") : "";
      const avatar = s.avatar
        ? `<img class="ps-chat__avatar" src="${esc(s.avatar)}" alt="" width="44" height="44">`
        : `<span class="ps-chat__avatar ps-chat__avatar--initial" aria-hidden="true">${esc(String(s.agent_name || "?").trim().charAt(0).toUpperCase())}</span>`;
      const cardHtml = card
        ? `<div class="ps-chat__card" id="${id}" role="dialog" aria-labelledby="${id}-name"${preview ? "" : " hidden"}>
<div class="ps-chat__head"><span class="ps-chat__who">${avatar}${status ? `<i class="ps-chat__dot${online ? "" : " is-away"}" aria-hidden="true"></i>` : ""}</span><span class="ps-chat__meta"><b class="ps-chat__name" id="${id}-name">${esc(s.agent_name || "")}</b>${
            status || reply ? `<span class="ps-chat__reply">${status ? `<span class="ps-chat__status${online ? "" : " is-away"}">${esc(status)}</span>` : ""}${status && reply ? ` ${esc(s.status_separator || "·")} ` : ""}${esc(reply)}</span>` : ""
          }</span><button type="button" class="ps-chat__close" data-close aria-label="${esc(s.close_label || "Close")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
<div class="ps-chat__body">${s.greeting ? `<p class="ps-chat__bubble">${esc(s.greeting)}</p>` : ""}${!online && s.offline_text ? `<p class="ps-chat__bubble ps-chat__bubble--away">${esc(s.offline_text)}</p>` : ""}</div>
<a class="ps-chat__start" href="${esc(href())}" target="_blank" rel="noopener">${icon}<span>${esc(s.start_label || "Start chat on WhatsApp")}</span></a>${PS.has(s.link_label) && PS.has(s.link_url) ? `<a class="ps-chat__more" href="${esc(s.link_url)}">${esc(s.link_label)}</a>` : ""}</div>`
        : "";
      const label = s.label ? `<span class="ps-chat__label">${esc(s.label)}</span>` : "";
      const aria = esc(s.aria_label || "Chat on WhatsApp");
      const button = card
        ? `<button type="button" class="ps-chat__btn" aria-expanded="${preview ? "true" : "false"}" aria-controls="${id}" aria-label="${aria}">${icon}${label}</button>`
        : `<a class="ps-chat__btn" href="${esc(href())}" target="_blank" rel="noopener" aria-label="${aria}">${icon}${label}</a>`;

      const layer = preview ? el : PS.portal(el, `ps-chat ps-look--${s.look || "classic"}`);
      if (preview) el.classList.add("ps-chat", "ps-chat--inline");
      const st = layer.style;
      st.setProperty("--chat-size", `${Number(s.size) || 56}px`);
      st.setProperty("--chat-x", `${Number(s.offset_x ?? 24)}px`);
      st.setProperty("--chat-y", `${Number(s.offset_y ?? 24)}px`);
      st.setProperty("--chat-xm", `${Number(s.offset_x_mobile ?? 16)}px`);
      st.setProperty("--chat-ym", `${Number(s.offset_y_mobile ?? 16)}px`);
      if (s.button_color) st.setProperty("--chat-btn", s.button_color);
      if (s.button_text_color) st.setProperty("--chat-ink", s.button_text_color);
      const cls = [`ps-chat--${s.position === "left" ? "left" : "right"}`, s.label ? "ps-chat--labelled" : "", s.show_desktop === false ? "ps-chat--no-desktop" : "", s.show_mobile === false ? "ps-chat--no-mobile" : ""];
      layer.classList.add(...cls.filter(Boolean));
      const inner = `<div class="ps-chat__dock">${cardHtml}${button}</div>`;
      if (preview) el.innerHTML = `<div class="ps-chat__stage">${inner}</div>`;
      else layer.innerHTML = inner;

      const btn = layer.querySelector(".ps-chat__btn");
      const cardEl = layer.querySelector(".ps-chat__card");
      const track = () => !instant && PS.track(data, "interact");
      const open = (show) => {
        if (!cardEl) return;
        cardEl.hidden = !show;
        btn.setAttribute("aria-expanded", String(show));
        layer.classList.toggle("is-open", show);
        if (show) {
          track();
          cardEl.querySelector(".ps-chat__start").focus({ preventScroll: true });
        }
      };
      if (preview) layer.classList.add("is-open");
      layer.addEventListener("click", (e) => {
        if (e.target.closest("[data-close]")) {
          open(false);
          btn.focus();
        } else if (e.target.closest("button.ps-chat__btn")) open(cardEl.hidden);
        else if (e.target.closest("a.ps-chat__btn, .ps-chat__start")) {
          // Fresh link: the page may have changed (variant, URL) since render.
          e.target.closest("a").href = href();
          track();
          if (preview) e.preventDefault();
        } else if (e.target.closest(".ps-chat__more")) track();
      });
      layer.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && cardEl && !cardEl.hidden) {
          open(false);
          btn.focus();
        }
      });

      // Show after a delay or a scroll depth (at once in previews / the theme editor).
      const reveal = () => layer.classList.add("is-shown");
      const delay = Number(s.delay) || 0;
      const depth = Number(s.scroll) || 0;
      if (instant || (!delay && !depth)) return reveal();
      if (delay) setTimeout(reveal, delay * 1000);
      if (depth) {
        let frame = 0;
        const check = () => {
          frame = 0;
          const max = document.documentElement.scrollHeight - innerHeight;
          if (max <= 0 || (scrollY / max) * 100 >= depth) {
            reveal();
            removeEventListener("scroll", onScroll);
          }
        };
        const onScroll = () => frame || (frame = requestAnimationFrame(check));
        addEventListener("scroll", onScroll, { passive: true });
        onScroll();
      }
    },
  },
]);
