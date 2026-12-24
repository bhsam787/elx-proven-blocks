/* ELX Proven Section core: mounts JS section types and shares small helpers.
   A type registers a renderer from assets/ps-<type>.js:
     (window.PSQ = window.PSQ || []).push(["my-type", (el, data, PS) => { ... }]);
   The renderer gets the mount element (.ps.ps-js), the block's data
   ({ type, code, block, s, ctx }) and this helper object.
   Contract: proven-section/docs/SECTION_CONTRACT.md */
(() => {
  if (window.PS && window.PS.core) return;
  const PS = (window.PS = window.PS || {});
  PS.core = 1;
  const renderers = {};
  const requested = {};
  const doc = document;
  PS.preview = !!window.PS_PREVIEW_DATA;
  /** Editor preview only: the moment to show ("reached", "copied"…), see app/widgets/previewStates.ts. */
  PS.previewState = (PS.preview && window.PS_PREVIEW_STATE) || "";

  const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  /** Text safe for innerHTML. */
  PS.esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ENT[c]);
  /** "Only {count} left" + { count: 3 } → "Only 3 left" (values escaped). */
  /** An uploaded icon (a Shopify Files URL stored in an icon setting) as an <img>; "" for built-in icon names. */
  PS.isIconUrl = (name) => typeof name === "string" && name.includes("//");
  PS.iconImg = (name, cls = "ps-icon") =>
    PS.isIconUrl(name) ? `<img class="${cls} ps-icon--img" src="${PS.esc(name)}" alt="" width="24" height="24" loading="lazy">` : "";
  PS.fill = (template, values = {}) =>
    PS.esc(template).replace(/\{(\w+)\}/g, (all, key) => (key in values ? PS.esc(values[key]) : all));
  PS.reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  /** Calls fn(entry) once the element is on screen (once, or every time with { once: false }). */
  PS.inView = (el, fn, { once = true, threshold = 0.25, rootMargin = "0px" } = {}) => {
    if (!("IntersectionObserver" in window)) return fn(null);
    const io = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        if (once) io.disconnect();
        fn(entry);
      }),
      { threshold, rootMargin },
    );
    io.observe(el);
    return io;
  };

  /* Money, in the shop's money_format ({{amount}}, {{amount_with_comma_separator}}…). */
  function group(cents, decimals, thousands, mark) {
    const fixed = (Math.round(Number(cents) || 0) / 100).toFixed(decimals);
    const [whole, part] = fixed.split(".");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) + (part ? mark + part : "");
  }
  const STYLES = {
    amount: [2, ",", "."],
    amount_no_decimals: [0, ",", "."],
    amount_with_comma_separator: [2, ".", ","],
    amount_no_decimals_with_comma_separator: [0, ".", ","],
    amount_with_apostrophe_separator: [2, "'", "."],
    amount_no_decimals_with_space_separator: [0, " ", ","],
    amount_with_space_separator: [2, " ", ","],
    amount_with_period_and_space_separator: [2, " ", "."],
  };
  PS.money = (cents, ctx = PS.ctx || {}) => {
    const format = String(ctx.money_format || "").replace(/<[^>]*>/g, "");
    const match = format.match(/\{\{\s*(\w+)\s*\}\}/);
    if (match && STYLES[match[1]]) return format.replace(match[0], group(cents, ...STYLES[match[1]]));
    try {
      return new Intl.NumberFormat(doc.documentElement.lang || undefined, { style: "currency", currency: ctx.currency || "USD" }).format(
        (Number(cents) || 0) / 100,
      );
    } catch {
      return group(cents, 2, ",", ".");
    }
  };

  /** Applies the shared style settings (accent, text, background, radius, margins) as ps-base.css tokens. */
  PS.tokens = (el, s = {}) => {
    const set = (name, value) => value !== undefined && value !== null && value !== "" && el.style.setProperty(name, value);
    set("--ps-accent", s.accent_color);
    set("--ps-text", s.text_color);
    set("--ps-bg", s.background_color);
    if (s.corner_radius !== undefined) set("--ps-radius", `${s.corner_radius}px`);
    if (s.margin_top !== undefined) el.style.marginTop = `${s.margin_top}px`;
    if (s.margin_bottom !== undefined) el.style.marginBottom = `${s.margin_bottom}px`;
  };

  /* Variants: the theme's product form, or ?variant= in the URL. */
  // The theme's real buy form: it has the Add to cart button (inside, or linked with form="…").
  // Other cart forms on the page (e.g. Shop Pay installments) have no button.
  const productForm = () => {
    const forms = [...doc.querySelectorAll('form[action*="/cart/add"]')].filter((f) => f.querySelector('[name="id"]') && !f.closest(".ps"));
    const hasButton = (f) => {
      const id = f.getAttribute("id");
      return !!(
        f.querySelector('[type="submit"], button:not([type]), [name="add"]') ||
        (id && doc.querySelector(`[type="submit"][form="${CSS.escape(id)}"], button[form="${CSS.escape(id)}"]`))
      );
    };
    return forms.find(hasButton) || forms[0] || null;
  };
  PS.productForm = productForm;
  PS.variantId = () => {
    const field = productForm()?.querySelector('[name="id"]');
    return Number(field?.value || new URLSearchParams(location.search).get("variant") || 0) || null;
  };
  let watching = false;
  const variantListeners = [];
  /** Calls fn(variantId) whenever the shopper picks another variant (any theme). */
  PS.onVariant = (fn) => {
    variantListeners.push(fn);
    if (watching) return;
    watching = true;
    let last = PS.variantId();
    const check = () =>
      setTimeout(() => {
        const id = PS.variantId();
        if (id && id !== last) {
          last = id;
          variantListeners.forEach((listener) => listener(id));
        }
      }, 60);
    doc.addEventListener("change", (event) => {
      if (event.target.closest?.('form[action*="/cart/add"], variant-selects, variant-radios, variant-picker, [data-variant-picker]')) check();
    });
    ["variant:change", "variant:update", "variant:changed"].forEach((name) => doc.addEventListener(name, check));
    window.addEventListener("popstate", check);
    // Themes write ?variant= with history.replaceState.
    ["pushState", "replaceState"].forEach((method) => {
      const original = history[method];
      history[method] = function (...args) {
        const result = original.apply(this, args);
        check();
        return result;
      };
    });
  };

  PS.onVariantChange = PS.onVariant;

  /* Add-to-cart observer: theme forms (plain submits), fetch/XHR calls to
     /cart/add (themes' AJAX and PS.addToCart). */
  let addHooked = false;
  const addListeners = [];
  const isAdd = (url) => /\/cart\/add(\.js|\.json)?(\?|$)/.test(String(url || ""));
  const fireAdd = (detail) => addListeners.forEach((listener) => {
    try {
      listener(detail);
    } catch (error) {
      console.error(error);
    }
  });
  /** Calls fn({ source: "fetch"|"xhr"|"form", item }) after anything is added to the cart. */
  PS.onAddToCart = (fn) => {
    addListeners.push(fn);
    if (addHooked) return;
    addHooked = true;
    if (window.fetch) {
      const original = window.fetch;
      window.fetch = function (...args) {
        const result = original.apply(this, args);
        if (isAdd(args[0]?.url || args[0])) {
          result.then((response) => {
            if (!response.ok) return;
            response.clone().json().catch(() => null).then((item) => fireAdd({ source: "fetch", item }));
          }, () => {});
        }
        return result;
      };
    }
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      if (isAdd(url)) {
        this.addEventListener("load", () => {
          if (this.status >= 200 && this.status < 300) {
            let item = null;
            try {
              item = JSON.parse(this.responseText);
            } catch {}
            fireAdd({ source: "xhr", item });
          }
        });
      }
      return open.call(this, method, url, ...rest);
    };
    // A plain form post (no AJAX theme): the page is about to go to the cart.
    doc.addEventListener("submit", (event) => {
      const form = event.target;
      if (!event.defaultPrevented && form?.matches?.('form[action*="/cart/add"]')) fireAdd({ source: "form", item: null, form });
    });
  };

  /**
   * Page-level overlays (popups, floating buttons, bars): a fixed layer on
   * <body>, outside the theme's section (transforms and overflow there would
   * clip position: fixed). It keeps the widget's data-ps-widget (custom CSS
   * still applies) and style tokens, and goes away with its block.
   */
  const portals = [];
  PS.portal = (el, className = "") => {
    const layer = doc.createElement("div");
    layer.className = `ps ps-portal ${className}`.trim();
    layer.dataset.psWidget = el.dataset.psWidget || "";
    layer.dataset.psType = el.dataset.psType || "";
    layer.style.cssText = el.style.cssText;
    layer.style.margin = "0";
    doc.body.appendChild(layer);
    portals.push([el, layer]);
    return layer;
  };
  doc.addEventListener("shopify:section:unload", () =>
    setTimeout(() => {
      for (let i = portals.length - 1; i >= 0; i--) {
        if (!portals[i][0].isConnected) portals.splice(i, 1)[0][1].remove();
      }
    }, 0),
  );

  /** The variant object from ctx.product for an id (or the current one). */
  PS.variant = (ctx = PS.ctx || {}, id = PS.variantId() || ctx.product?.variant) =>
    ctx.product?.variants?.find((variant) => variant.id === Number(id)) || ctx.product?.variants?.[0] || null;

  const root = () => window.Shopify?.routes?.root || PS.ctx?.routes?.root || "/";
  const withSlash = (path) => (path.endsWith("/") ? path : `${path}/`);

  /** Adds items ({ id, quantity, properties }) to the cart and tells the theme. Resolves with the cart. */
  PS.addToCart = async (items) => {
    const list = Array.isArray(items) ? items : [items];
    // Admin previews: the interactive demo store answers /cart/add itself.
    if (PS.preview && !window.PS_DEMO) return { item_count: 1, items: list };
    const sections = [...doc.querySelectorAll("cart-items-component[data-section-id]")].map((x) => x.dataset.sectionId);
    // Dawn-family themes: the header cart count is the "cart-icon-bubble" section.
    const bubble = doc.getElementById("cart-icon-bubble");
    if (bubble) sections.push("cart-icon-bubble");
    const response = await fetch(`${withSlash(root())}cart/add.js`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      // Newer Horizon-family themes re-render their cart items from these sections.
      body: JSON.stringify({ items: list.map((item) => ({ quantity: 1, ...item })), ...(sections.length && { sections: sections.join(",") }) }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).description || "Could not add to cart");
    const added = await response.json().catch(() => ({}));
    const bubbleHtml = added.sections?.["cart-icon-bubble"];
    const fresh = bubbleHtml && new DOMParser().parseFromString(bubbleHtml, "text/html").querySelector(".shopify-section");
    if (fresh) bubble.innerHTML = fresh.innerHTML;
    const cart = await fetch(`${withSlash(root())}cart.js`, { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .catch(() => null);
    const detail = { resource: cart, sourceId: "elx-proven-section", data: { source: "elx-proven-section", itemCount: cart?.item_count } };
    // Fired on <html>: they bubble to document too, so either listener hears them once.
    ["cart:refresh", "cart:update", "cart:updated"].forEach((name) =>
      doc.documentElement.dispatchEvent(new CustomEvent(name, { bubbles: true, detail })),
    );
    // Shopify standard events (newer Horizon-family themes: cart bubble, drawer, cart page).
    // "update", not "add": their drawer would auto-open on a section's quick add.
    const std = new Event("shopify:cart:lines-update", { bubbles: true, cancelable: true });
    std.action = "update";
    std.lines = [];
    std.promise = Promise.resolve({
      cart: cart && { totalQuantity: cart.item_count },
      detail: { source: "elx-proven-section", sourceId: "elx-proven-section", itemCount: cart?.item_count, items: cart?.items, sections: added.sections },
    });
    doc.documentElement.dispatchEvent(std);
    return cart;
  };

  /*
   * Offer sections whose saving the app's discount Function applies (second-item
   * offer): the Function only prices an offer for a cart that has seen it. Cart
   * attribute _elx_s = "CODE,CODE" (hidden; at most 10). One write per code and
   * page; never in previews or the theme editor.
   */
  let marking = Promise.resolve();
  const marked = {};
  PS.markOffer = (code) => {
    if (!code || marked[code] || PS.preview || window.Shopify?.designMode) return;
    marked[code] = 1;
    marking = marking
      .then(async () => {
        const url = withSlash(root());
        const cart = await fetch(`${url}cart.js`, { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null));
        const have = String(cart?.attributes?._elx_s || "").split(",").filter(Boolean);
        if (!cart || have.includes(code)) return;
        await fetch(`${url}cart/update.js`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ attributes: { _elx_s: [...have, code].slice(-10).join(",") } }),
        });
      })
      .catch(() => {});
  };

  /*
   * Analytics (docs/ANALYTICS.md). The block prints, before its markup (never in
   * the theme editor), an inline script that pushes [rootId, code, type, t,
   * variant, script] to window.PSA and, for a holdout visitor of a widget in a
   * test (t set), already hides [data-ps-widget=CODE] with a <style> so nothing
   * flashes. Here: holdout roots are swapped for a zero-height sentinel (so the
   * type's scripts never run on them), "view" / "holdout_view" fire when the
   * root (or its portal, or the sentinel) is ≥ 50% on screen for 1 continuous
   * second, and Liquid types get a generic "interact" on a click or change of a
   * control inside them. Only Shopify.analytics.publish (the pixel, which
   * respects consent); nothing in previews or the theme editor.
   */
  const widgets = {}; // code -> { type, v: "show"|"holdout"|null, js, els: [], done }
  const sent = {};
  const off = () => PS.preview || !!window.Shopify?.designMode;
  /** Publishes "elx_section" { code, type, action, variant, device } once per page per code and action (add_to_cart: each time). */
  const emit = (data, action) => {
    const code = data?.code;
    const w = widgets[code] || {};
    // window.PS_ABP: the merchant is previewing a test group (?elx_ab=CODE.show|hide): nothing is counted.
    if (!code || off() || window.PS_ABP || (w.v === "holdout") !== (action === "holdout_view")) return;
    const key = `${code} ${action}`;
    if (sent[key]) return;
    if (action !== "add_to_cart") sent[key] = 1;
    const event = { code, type: data.type || w.type, action };
    if (w.v) event.variant = w.v;
    if (window.PS_DV) event.device = window.PS_DV; // m | t | d, from the block's script
    try {
      window.Shopify?.analytics?.publish?.("elx_section", event);
    } catch {}
  };
  /** For types: "interact" and "add_to_cart" ("view" / "holdout_view" are measured by the core and ignored here). */
  PS.track = (data, action) => /^(interact|add_to_cart)$/.test(action) && emit(data, action);

  // The element to measure: el itself, else its first child box (fixed bars sit in an empty root).
  const box = (el) => {
    const sized = (node) => {
      const r = node.getBoundingClientRect();
      return r.width * r.height > 0 && r;
    };
    let r = sized(el);
    if (!r && !el.dataset.psSentinel) for (const node of el.querySelectorAll("*")) if ((r = sized(node))) break;
    return r || (el.dataset.psSentinel && el.isConnected && el.getBoundingClientRect());
  };
  const shown = (el) => {
    const r = box(el);
    if (!r) return false;
    const vw = innerWidth, vh = innerHeight;
    if (!r.width || !r.height) return r.top >= 0 && r.top <= vh && r.left >= 0 && r.left <= vw; // sentinel: on screen
    const w = Math.min(r.right, vw) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    return w > 0 && h > 0 && (w * h) / (r.width * r.height) >= 0.5;
  };
  let ticker = 0;
  const tick = () => {
    const now = Date.now();
    let left = 0;
    for (const code in widgets) {
      const w = widgets[code];
      if (w.done) continue;
      left++;
      if (doc.visibilityState === "hidden" || !w.els.some(shown)) w.since = 0;
      else if (!w.since) w.since = now;
      else if (now - w.since >= 1000) {
        w.done = 1;
        emit({ code }, w.v === "holdout" ? "holdout_view" : "view");
      }
    }
    if (!left) ticker = clearInterval(ticker);
  };
  const add = ([id, code, type, t, v, script]) => {
    if (off() || !code) return;
    const w = (widgets[code] = widgets[code] || { type, v: t == null ? null : v, els: [] });
    let el = doc.getElementById(id);
    // Switched off for this device in the app: gone, never mounted, nothing counted.
    if (v === "off") {
      w.v = v;
      w.done = 1;
      const box = el?.closest(".shopify-app-block");
      el?.remove();
      // No empty gap in the theme's layout.
      if (box && ![...box.children].some((child) => !/^(SCRIPT|STYLE|LINK)$/.test(child.tagName))) box.style.display = "none";
      return;
    }
    if (w.v === "holdout") {
      const sentinel = doc.createElement("div");
      sentinel.dataset.psSentinel = code;
      sentinel.setAttribute("aria-hidden", "true");
      sentinel.style.cssText = "display:block;height:0;margin:0;padding:0;border:0";
      if (script?.parentNode) script.after(sentinel);
      else el?.before(sentinel);
      el?.remove();
      el = sentinel;
    } else if (el?.classList.contains("ps-js")) w.js = 1;
    if (el) w.els.push(el);
    if (!ticker) ticker = setInterval(tick, 200);
  };
  const portal = PS.portal;
  PS.portal = (el, className) => {
    const layer = portal(el, className);
    widgets[layer.dataset.psWidget]?.els.push(layer);
    return layer;
  };
  /* Generic "interact" for Liquid types (JS types call PS.track themselves). */
  const CONTROL = "a,button,summary,input,select,textarea,label,[role=button],[role=tab]";
  const interact = (event) => {
    const root = event.target.closest?.("[data-ps-widget]");
    const w = root && widgets[root.dataset.psWidget];
    if (w && !w.js && !root.classList.contains("ps-portal") && event.target.closest(CONTROL) && root.contains(event.target.closest(CONTROL)))
      PS.track({ code: root.dataset.psWidget }, "interact");
  };
  ["click", "change"].forEach((name) => doc.addEventListener(name, interact, true));

  function readData(el) {
    let data = {};
    try {
      data = JSON.parse(el.querySelector("script[data-ps-data]")?.textContent || "{}");
    } catch {}
    const ctx = (data.ctx = data.ctx || {});
    ctx.routes = ctx.routes || {};
    ctx.routes.root = ctx.routes.root || root();
    ctx.routes.products = `${withSlash(ctx.routes.root)}products`;
    data.s = data.s || {};
    return data;
  }

  function mount(el) {
    if (el.dataset.psMounted) return;
    const type = el.dataset.psType;
    const render = renderers[type];
    if (/holdout|off/.test(widgets[el.dataset.psWidget]?.v)) return;
    if (!render) return load(el);
    el.dataset.psMounted = "1";
    const data = readData(el);
    PS.ctx = PS.ctx || data.ctx;
    try {
      render(el, data, PS);
    } catch (error) {
      console.error(`[ELX Proven Section] ${type} failed`, error);
    }
  }

  // A block added in the theme editor may come without its type's script.
  function load(el) {
    const src = el.dataset.psJs;
    if (!src || requested[src] || !/^(https?:)?\//.test(src)) return;
    requested[src] = 1;
    if ([...doc.scripts].some((script) => script.getAttribute("src") === src)) return;
    const script = doc.createElement("script");
    script.src = src;
    script.defer = true;
    doc.head.appendChild(script);
  }

  const ready = () => doc.readyState !== "loading";
  /** Mounts every JS section inside root that isn't mounted yet. */
  PS.mountAll = (scope = doc) => scope.querySelectorAll?.(".ps-js[data-ps-type]").forEach(mount);
  /** Registers a type's renderer and mounts its sections already on the page. */
  PS.register = (type, render) => {
    renderers[type] = render;
    if (ready()) doc.querySelectorAll(`.ps-js[data-ps-type="${type}"]`).forEach(mount);
  };

  // A/B preview (links on the app's A/B tests page): a small bar says which group this is, with a way out.
  const abp = window.PS_ABP;
  if (abp && !off() && !PS.abBar) {
    PS.abBar = 1;
    const show = () => {
      if (!doc.body) return;
      const bar = doc.createElement("div");
      bar.setAttribute("role", "status");
      bar.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483646;display:flex;gap:10px;align-items:center;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:10px;background:#1a1a1a;color:#fff;font:500 13px/1.35 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25)";
      const text = doc.createElement("span");
      text.textContent = `A/B preview ${abp[0]}: ${abp[1] === "hide" ? "without the section (control)" : "with the section (variation)"}. Not counted in results.`;
      const exit = doc.createElement("a");
      const url = new URL(location.href);
      url.searchParams.set("elx_ab", "off");
      exit.href = url.toString();
      exit.textContent = "Exit";
      exit.style.cssText = "color:#fff;text-decoration:underline;white-space:nowrap";
      bar.append(text, exit);
      doc.body.append(bar);
      // Sit above Shopify's own admin bar (shown to logged-in staff at the bottom of the store).
      const lift = () => {
        // The bar's fixed wrapper (the iframe inside it is taller than what shows).
        const pbar = doc.getElementById("PBarNextFrame")?.parentElement;
        const r = pbar?.getBoundingClientRect();
        bar.style.bottom = `${(r && r.height && r.top < innerHeight ? innerHeight - r.top : 0) + 12}px`;
      };
      lift();
      setTimeout(lift, 1500);
      addEventListener("resize", lift);
    };
    if (ready()) show();
    else doc.addEventListener("DOMContentLoaded", show);
  }

  const blocks = Array.isArray(window.PSA) ? window.PSA : [];
  window.PSA = { push: add };
  blocks.forEach(add);

  const queue = Array.isArray(window.PSQ) ? window.PSQ : [];
  window.PSQ = { push: (entry) => PS.register(entry[0], entry[1]) };
  queue.forEach(window.PSQ.push);

  // Swipe rows (photo strips, sliders) can be dragged with a mouse too, like a finger on a phone.
  if (!PS.dragScroll) {
    PS.dragScroll = 1;
    const rowOf = (el) => {
      for (let n = el; n && n !== doc.body; n = n.parentElement) {
        if (!n.closest?.(".ps")) return null;
        const o = getComputedStyle(n).overflowX;
        if ((o === "auto" || o === "scroll") && n.scrollWidth > n.clientWidth + 2) return n;
      }
      return null;
    };
    doc.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("input,select,textarea")) return;
      const row = rowOf(e.target);
      if (!row) return;
      const x0 = e.clientX, left = row.scrollLeft, snap = row.style.scrollSnapType;
      let moved = false;
      const move = (m) => {
        const dx = m.clientX - x0;
        if (!moved && Math.abs(dx) < 6) return;
        if (!moved) { moved = true; row.style.scrollSnapType = "none"; row.style.cursor = "grabbing"; row.style.userSelect = "none"; }
        row.scrollLeft = left - dx;
      };
      const up = () => {
        doc.removeEventListener("pointermove", move);
        doc.removeEventListener("pointerup", up);
        if (!moved) return;
        row.style.cursor = row.style.userSelect = "";
        const end = row.scrollLeft;
        row.style.scrollSnapType = snap;
        row.scrollLeft = end;
        // A drag isn't a click on the photo or link under it.
        const eat = (c) => { c.preventDefault(); c.stopPropagation(); };
        doc.addEventListener("click", eat, { capture: true, once: true });
        setTimeout(() => doc.removeEventListener("click", eat, true), 0);
      };
      doc.addEventListener("pointermove", move);
      doc.addEventListener("pointerup", up);
    });
    doc.addEventListener("dragstart", (e) => { if (rowOf(e.target)) e.preventDefault(); });
  }

  const all = () => PS.mountAll();
  if (ready()) all();
  else doc.addEventListener("DOMContentLoaded", all);
  ["shopify:section:load", "shopify:block:select"].forEach((name) =>
    doc.addEventListener(name, (event) => PS.mountAll(event.target?.querySelectorAll ? event.target : doc)),
  );
})();
