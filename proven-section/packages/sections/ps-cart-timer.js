/* Cart reservation timer: an honest countdown in the cart. It starts the first
   time this shopper's cart has items (kept in localStorage), never restarts
   for that cart, and says what happens when it ends. "Note" mode has no
   clock. Hidden while the cart is empty. */
(window.PSQ = window.PSQ || []).push([
  "cart-timer",
  {
    cls: ({ s }) => `ps-hld ps-hld--${s.layout === "inline" ? "inline" : "bar"}`,
    style({ s }, PS) {
      let css = PS.style(s);
      // A background colour on the bar: dark or light text to match, unless a text colour is set.
      const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(s.background_color || "");
      if (hex && !s.text_color) {
        const h = hex[1].length === 3 ? hex[1].replace(/./g, "$&$&") : hex[1];
        const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
        css += `--ps-bar-ink: ${0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1a1a1a" : "#ffffff"}; `;
      }
      return `${css}display: none; `; // until the cart has items
    },
    html: () => "",
    mount(el, data, PS) {
      const { s, ctx } = data;

      const sample = PS.preview || ctx.design;
      const KEY = "elx_ps_hold";
      const store = {
        get() {
          try {
            return JSON.parse(localStorage.getItem(KEY));
          } catch {
            return undefined;
          }
        },
        set(value) {
          try {
            if (value) localStorage.setItem(KEY, JSON.stringify(value));
            else localStorage.removeItem(KEY);
          } catch {}
        },
      };
      let mode = s.mode === "note" ? "note" : "timer";
      // Without storage the clock would restart on every page: show the note instead.
      if (mode === "timer" && !sample && store.get() === undefined) mode = "note";
      const total = Math.max(1, Number(s.minutes) || 10) * 60000;
      // Core's fire without the small inner flame.
      const icon = s.icon && s.icon !== "none" ? PS.icon(s.icon).replace("ps-icon", "ps-icon ps-hld__icon").replace(/(<path[^>]*>)<path[^>]*>/, "$1") : "";

      const clock = (ms) => {
        const sec = Math.ceil(ms / 1000);
        return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
      };
      let state = "";
      const draw = (next, left) => {
        if (next !== state) {
          state = next;
          el.classList.toggle("is-expired", next === "expired");
          const text = next === "timer" ? s.timer_text : next === "note" ? s.note_text : s.expired_text;
          const sub = next === "timer" ? s.timer_subtext : next === "note" ? s.note_subtext : "";
          el.classList.toggle("is-empty", !text && !sub);
          const msg = PS.esc(text || "").replace("{time}", '<span class="ps-hld__time"></span>');
          el.innerHTML = `<div class="ps-hld__box ps-surface">${icon}<div class="ps-hld__copy"><p class="ps-hld__msg">${msg}</p>${sub ? `<p class="ps-hld__sub">${PS.esc(sub)}</p>` : ""}</div><p class="ps-visually-hidden" aria-live="polite">${next === "expired" ? PS.esc(text) : ""}</p></div>`;
        }
        const time = el.querySelector(".ps-hld__time");
        if (time && left != null) time.textContent = clock(left);
      };

      let end = 0;
      let tick;
      let onScreen = false;
      const run = () => {
        clearInterval(tick);
        const step = () => {
          const left = end - Date.now();
          if (left <= 0) {
            clearInterval(tick);
            draw("expired");
          } else draw("timer", left);
        };
        step();
        if (onScreen && end > Date.now()) tick = setInterval(step, 1000);
      };
      const show = (count) => {
        if (!count && !sample) {
          // Empty cart: no message, and the next cart gets a fresh reservation.
          el.style.display = "none";
          clearInterval(tick);
          if (mode === "timer") store.set(null);
          end = 0;
          state = "";
          return;
        }
        el.style.display = "";
        if (mode === "note") return draw("note");
        if (!end) {
          let saved = sample ? null : store.get();
          if (!saved?.start) {
            saved = { start: Date.now() };
            if (!sample) store.set(saved);
          }
          end = saved.start + total;
          run();
        }
      };
      PS.onScreen(el, (yes) => {
        onScreen = yes;
        if (yes && end) run();
        else clearInterval(tick);
      });
      show(PS.preview ? 1 : Number(ctx.cart?.item_count) || 0);
      const off = PS.liveCart.on((c) => (el.isConnected ? show(c.item_count) : setTimeout(() => off())));
    },
  },
]);
