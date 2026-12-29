/* Exit-Intent Popup: a last look at your bestsellers (or an offer code) for
   shoppers about to leave. Never on arrival: on computers it opens when the
   mouse leaves toward the tabs, on phones after a delay (60 s by default).
   At most once per session, never on the cart or right after an add. */
(window.PSQ = window.PSQ || []).push([
  "exit-intent",
  {
    interact: false, // the layer's own controls only, see mount()
    cls: () => "ps-exit-mount",
    html: () => "", // a page-level layer; previews draw it in place (mount)
    mount(el, data, PS) {
      const { s, ctx } = data;
      const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
      const instant = ctx.design || PS.preview;
      const offer = s.content === "offer";
      if (!instant && document.querySelector('.ps-portal[data-ps-type="exit-intent"]')) return;

      // Where it may show.
      const page = ctx.page || "";
      const PAGES = { product: "on_product", collection: "on_collection", index: "on_home" };
      const allowed = PAGES[page] ? s[PAGES[page]] !== false : s.on_other === true;
      if (!instant && (!allowed || /cart|checkout|customers|password|gift_card|captcha/.test(page))) return;
      if (!instant && offer && !s.code) return; // Never promise a code that isn't there.

      const key = `elx_ps_exit_${data.code}`;
      const store = (type) => {
        try {
          return window[type];
        } catch {
          return null;
        }
      };
      function seen() {
        if (store("sessionStorage")?.getItem(key)) return true;
        const last = Number(store("localStorage")?.getItem(key) || 0);
        return Number(s.cooldown_days) > 0 && Date.now() - last < Number(s.cooldown_days) * 864e5;
      }
      function remember() {
        try {
          sessionStorage.setItem(key, "1");
          localStorage.setItem(key, String(Date.now()));
        } catch {}
      }
      if (!instant && seen()) return;

      const X = '<svg class="ps-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      const id = el.id || `ps-exit-${data.code}`;
      const sized = (src, w) => (src ? `${src}${String(src).includes("?") ? "&" : "?"}width=${w}` : "");
      let tracked = false;
      const interact = () => {
        if (!tracked && !instant) PS.track(data, "interact");
        tracked = true;
      };

      async function products() {
        const count = Math.min(6, Number(s.count) || 4);
        const samples = () => (window.PS_PREVIEW_DATA?.recommendations || []).slice(0, count);
        // Previews: the picked collection (the preview knows its products), else samples.
        const own = Array.isArray(s.products) && s.products.length ? s.products : null;
        if (PS.preview && !own && !s.collection) return samples();
        try {
          const handle = encodeURIComponent(s.collection || "all");
          const list = own ? own.map((handle) => ({ handle })) : (await (await fetch(`${root}collections/${handle}/products.json?limit=${count * 2}`)).json()).products || [];
          // Prices and images in the shopper's currency come from each product's .js.
          const full = await Promise.all(
            list.slice(0, own ? 12 : count * 2).map((p) =>
              fetch(`${root}products/${encodeURIComponent(p.handle)}.js`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            ),
          );
          const picked = full
            .filter((p) => p && p.available && p.id !== ctx.product?.id)
            .slice(0, count)
            .map((p) => {
              const v = p.variants.find((x) => x.available) || p.variants[0];
              return { id: p.id, title: p.title, url: p.url, price: v.price, compare_at_price: v.compare_at_price, image: p.featured_image, variant_id: v.id, single: p.variants.length === 1 };
            });
          return PS.preview && !picked.length ? samples() : picked;
        } catch {
          return PS.preview ? samples() : [];
        }
      }

      function card(p) {
        const was = p.compare_at_price > p.price ? `<s class="ps-muted">${PS.esc(PS.money(p.compare_at_price, ctx))}</s>` : "";
        // Products with options open their page; single-variant ones add right here.
        const action =
          p.variant_id && p.single !== false
            ? `<button type="button" class="ps-exit__add" data-add="${PS.esc(p.variant_id)}" aria-label="${PS.esc(`${s.add_label || "Add to cart"}: ${p.title}`)}">${PS.esc(s.add_label || "Add to cart")}</button>`
            : `<a class="ps-exit__add" href="${PS.esc(p.url)}" aria-label="${PS.esc(`${s.view_label || "View"}: ${p.title}`)}">${PS.esc(s.view_label || "View")}</a>`;
        return `<li class="ps-exit__card"><a class="ps-exit__media" href="${PS.esc(p.url)}" tabindex="-1" aria-hidden="true">${p.image ? `<img src="${PS.esc(sized(p.image, 360))}" alt="" width="180" height="180" loading="lazy">` : ""}</a><a class="ps-exit__name" href="${PS.esc(p.url)}">${PS.esc(p.title)}</a><span class="ps-exit__price"><b>${PS.esc(PS.money(p.price, ctx))}</b>${was}</span>${action}</li>`;
      }

      function html(list) {
        const body = offer
          ? `<div class="ps-exit__offer"><button type="button" class="ps-exit__code" data-copy="${PS.esc(s.code || "WELCOME10")}"><span class="ps-exit__code-label ps-muted">${PS.esc(s.code_label || "Your code")}</span><b>${PS.esc(s.code || "WELCOME10")}</b><span class="ps-exit__copy">${PS.esc(s.copy_label || "Copy")}</span></button><span class="ps-visually-hidden" aria-live="polite" data-status></span>${s.button_label ? `<a class="ps-exit__btn" href="${PS.esc(s.button_link || root)}">${PS.esc(s.button_label)}</a>` : ""}</div>`
          : `<ul class="ps-exit__grid" data-count="${list.length}">${list.map(card).join("")}${s.more_label && s.more_link ? `<li class="ps-exit__all"><a href="${PS.esc(s.more_link)}">${PS.esc(s.more_label)}</a></li>` : ""}</ul>`;
        return `<div class="ps-exit__backdrop" data-close></div><div class="ps-exit__dialog ps-surface${offer ? " ps-exit__dialog--offer" : ""}" role="dialog" aria-modal="true" aria-labelledby="${id}-t"${s.text ? ` aria-describedby="${id}-d"` : ""} tabindex="-1">
<button type="button" class="ps-exit__close" data-close aria-label="${PS.esc(s.close_label || "Close")}">${X}</button>
${s.image ? `<div class="ps-exit__photo"><img src="${PS.esc(PS.sized(s.image, 1200))}" alt="${PS.esc(s.image_alt || "")}" width="820" height="300"></div>` : ""}${s.eyebrow ? `<p class="ps-exit__eyebrow">${PS.esc(s.eyebrow)}</p>` : ""}<p class="ps-exit__title ps-heading" id="${id}-t">${PS.esc(s.heading || "")}</p>${s.text ? `<p class="ps-exit__text ps-muted" id="${id}-d">${PS.esc(s.text)}</p>` : ""}
${body}${s.dismiss_label ? `<button type="button" class="ps-exit__no" data-close>${PS.esc(s.dismiss_label)}</button>` : ""}</div>`;
      }

      let layer = null;
      let opener = null;
      let shown = false;
      const focusables = () => [...layer.querySelectorAll("a[href], button:not([disabled])")].filter((n) => n.offsetParent !== null);
      function onKey(event) {
        if (event.key === "Escape") return close();
        if (event.key !== "Tab") return;
        const list = focusables();
        const first = list[0];
        const last = list[list.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      function close() {
        if (!layer?.classList.contains("is-open")) return;
        layer.classList.remove("is-open");
        document.removeEventListener("keydown", onKey, true);
        document.documentElement.classList.remove("ps-exit-lock");
        setTimeout(() => (layer.hidden = true), 250);
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      }

      async function copy(button) {
        const code = button.dataset.copy;
        let ok = false;
        try {
          await navigator.clipboard.writeText(code);
          ok = true;
        } catch {}
        if (!ok) {
          const range = document.createRange();
          range.selectNodeContents(button.querySelector("b"));
          getSelection()?.removeAllRanges();
          getSelection()?.addRange(range);
          return;
        }
        button.classList.add("is-copied");
        button.querySelector(".ps-exit__copy").textContent = s.copied_label || "Copied!";
        layer.querySelector("[data-status]").textContent = `${code}: ${s.copied_label || "Copied!"}`;
      }

      async function add(button) {
        button.disabled = true;
        try {
          await PS.addToCart({ id: Number(button.dataset.add), quantity: 1 });
          if (!instant) PS.track(data, "add_to_cart");
          button.classList.add("is-added");
          button.textContent = s.added_label || "Added";
        } catch {
          button.disabled = false;
        }
        // The switched-off button lost the focus: keep it in the dialog.
        if (layer?.classList.contains("is-open") && !layer.contains(document.activeElement)) layer.querySelector(".ps-exit__dialog").focus({ preventScroll: true });
      }

      function bind(target) {
        target.addEventListener("click", (event) => {
          const hit = event.target.closest("[data-close], [data-add], [data-copy], a");
          if (!hit) return;
          if (hit.matches("[data-close]")) return close();
          interact();
          if (hit.dataset.add) add(hit);
          else if (hit.dataset.copy) copy(hit);
        });
      }

      async function open() {
        if (shown) return;
        shown = true;
        // Two exit blocks on one page: the first one to fire wins.
        if (!instant) {
          if (window.__psExitClaimed) return;
          window.__psExitClaimed = 1;
        }
        const list = offer ? [] : await products();
        if (!offer && !list.length) return; // Nothing to show: stay quiet.
        if (!instant) remember();
        opener = document.activeElement;
        layer = PS.portal(el, `ps-exit ps-look--${s.look || "classic"} ps-num--${s.numbering || "01"}`);
        // Editor preview "Show:": the preview page grows with its content, so a fixed layer would
        // span the whole page. Keep it to one phone/laptop screen around the section instead.
        if (PS.previewState) {
          const top = Math.max(0, (el.closest(".ps-highlight") || el).getBoundingClientRect().top + scrollY - 160);
          Object.assign(layer.style, { position: "absolute", top: `${top}px`, bottom: "auto", height: `${innerWidth < 750 ? 700 : 780}px` });
        }
        layer.innerHTML = html(list);
        bind(layer);
        document.documentElement.classList.add("ps-exit-lock");
        requestAnimationFrame(() => layer.classList.add("is-open"));
        document.addEventListener("keydown", onKey, true);
        layer.querySelector(".ps-exit__dialog").focus({ preventScroll: true });
      }

      // "Show: Popup opened": the real popup over the page, as shoppers see it.
      if (PS.previewState === "open") return void open();
      // Previews: the popup in place, open.
      if (PS.preview) {
        el.classList.add("ps-exit", "ps-exit--inline", "is-open", `ps-num--${s.numbering || "01"}`);
        products().then((list) => {
          el.innerHTML = html(list);
          bind(el);
        });
        return;
      }
      if (ctx.design) return void open();

      // Triggers. Never in the first seconds, never right after an add to cart,
      // never on top of another open dialog.
      const start = Date.now();
      let lastAdd = 0;
      PS.onAddToCart(() => (lastAdd = Date.now()));
      const busy = () =>
        Date.now() - lastAdd < 60e3 ||
        [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some((d) =>
          d.checkVisibility ? d.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : d.offsetParent !== null,
        );
      const tryOpen = () => {
        if (shown || seen()) return false;
        if (busy()) return false;
        open();
        return true;
      };
      const touch = window.matchMedia("(hover: none), (pointer: coarse)").matches;
      if (!touch && s.desktop_exit !== false) {
        document.addEventListener("mouseout", (event) => {
          if (!event.relatedTarget && event.clientY <= 8 && Date.now() - start > 8000) tryOpen();
        });
      }
      // Phones (and, if set, computers): after the delay, retried while busy.
      const delay = Math.max(30, Number(s.delay) || 60) * 1000;
      if (touch || s.desktop_timer) {
        const wait = (ms) =>
          setTimeout(() => {
            if (!shown && !tryOpen() && !seen()) wait(15e3);
          }, ms);
        wait(delay);
      }
    },
  },
]);
