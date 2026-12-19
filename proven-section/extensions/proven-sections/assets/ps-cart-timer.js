/* Cart reservation timer: an honest countdown in the cart. It starts the first
   time this shopper's cart has items (kept in localStorage), never restarts
   for that cart, and says what happens when it ends. "Note" mode has no
   clock. Hidden while the cart is empty. */
(window.PSQ = window.PSQ || []).push([
  "cart-timer",
  (el, data, PS) => {
    const { s, ctx } = data;
    // Live cart: refreshed from /cart.js after any cart change (shared by the cart types).
    const cart =
      PS.liveCart ||
      (PS.liveCart = (() => {
        const fns = new Set();
        let wait;
        let last = null;
        const pull = (delay = 150) => {
          if (PS.preview) return;
          clearTimeout(wait);
          wait = setTimeout(
            () =>
              fetch(`${(PS.ctx?.routes?.root || "/").replace(/\/?$/, "/")}cart.js`, { headers: { Accept: "application/json" } })
                .then((r) => (r.ok ? r.json() : null))
                .then((c) => {
                  if (!c) return;
                  last = c;
                  fns.forEach((fn) => {
                    try {
                      fn(c);
                    } catch (error) {
                      console.error(error);
                    }
                  });
                })
                .catch(() => {}),
            delay,
          );
        };
        if (!PS.preview) {
          ["cart:updated", "cart:refresh", "cart:change", "cart:update", "cart-drawer:open"].forEach((name) => document.addEventListener(name, () => pull()));
          try {
            new PerformanceObserver((list) => list.getEntries().some((e) => /\/cart\/(add|change|update|clear)/.test(e.name)) && pull()).observe({ type: "resource" });
          } catch {}
        }
        return {
          on(fn, now) {
            fns.add(fn);
            if (last) fn(last);
            else if (now) pull(0);
            return () => fns.delete(fn);
          },
          pull,
        };
      })());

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
    const ICONS = {
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z"/>',
    };
    const icon = PS.iconImg(s.icon, "ps-icon ps-hld__icon") || (ICONS[s.icon]
      ? `<svg class="ps-icon ps-hld__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[s.icon]}</svg>`
      : "");
    PS.tokens(el, s);
    el.classList.add("ps-hld", s.layout === "inline" ? "ps-hld--inline" : "ps-hld--bar");
    // A background colour on the bar: dark or light text to match, unless a text colour is set.
    const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(s.background_color || "");
    if (hex && !s.text_color) {
      const h = hex[1].length === 3 ? hex[1].replace(/./g, "$&$&") : hex[1];
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      el.style.setProperty("--ps-bar-ink", 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1a1a1a" : "#ffffff");
    }
    el.style.display = "none";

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
    const run = () => {
      clearInterval(tick);
      const step = () => {
        if (!el.isConnected) return clearInterval(tick);
        const left = end - Date.now();
        if (left <= 0) {
          clearInterval(tick);
          draw("expired");
        } else draw("timer", left);
      };
      step();
      if (end > Date.now()) tick = setInterval(step, 1000);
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
    show(PS.preview ? 1 : Number(ctx.cart?.item_count) || 0);
    const off = cart.on((c) => (el.isConnected ? show(c.item_count) : setTimeout(() => off())));
  },
]);
