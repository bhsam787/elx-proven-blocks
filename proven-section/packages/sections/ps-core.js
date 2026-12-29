/* ELX Proven Section core: draws every section type and shares small helpers.
   A type registers its renderer from assets/ps-<type>.js:
     (window.PSQ = window.PSQ || []).push(["my-type", { cls, html(data, PS), mount(el, data, PS) }]);
   The app runs the part above "if (!doc) return" and the type's html() when it publishes
   (app/preview/prepare.server.js), and the block prints the result. In the browser html() runs
   again only when the page's own data can change it. Contract: proven-section/docs/SECTION_CONTRACT.md */
(() => {
  if (window.PS && window.PS.core) return;
  const PS = (window.PS = window.PS || {});
  PS.core = 1;
  const renderers = {};
  const requested = {};
  const doc = window.document; // absent when the app prepares HTML
  let personal = false; // set when html() reads something only the page knows
  if (doc) {
    PS.preview = !!window.PS_PREVIEW_DATA;
    /** Editor preview only: the moment to show ("reached", "copied"…), see app/widgets/previewStates.ts. */
    PS.previewState = (PS.preview && window.PS_PREVIEW_STATE) || "";
  } else {
    const later = (value) => ({ get: () => ((personal = true), value) });
    Object.defineProperties(PS, { preview: later(false), previewState: later(""), variant: later(() => null) });
  }

  const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  /** Text safe for innerHTML. */
  PS.esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ENT[c]);
  /** An uploaded icon (a Shopify Files URL stored in an icon setting) as an <img>; "" for built-in icon names. */
  PS.isIconUrl = (name) => typeof name === "string" && name.includes("//");
  PS.iconImg = (name, cls = "ps-icon") =>
    PS.isIconUrl(name) ? `<img class="${cls} ps-icon--img" src="${PS.esc(name)}" alt="" width="24" height="24" loading="lazy">` : "";
  /** An uploaded photo (Shopify CDN) at most w pixels wide; other URLs stay as they are. Not escaped. */
  PS.sized = (url, w) =>
    /cdn\.shopify|\/cdn\/shop\//.test(url) ? `${url}${url.includes("?") ? "&" : "?"}width=${w}` : String(url).replace(/ /g, "%20");
  /** "Only {count} left" + { count: 3 } → "Only 3 left" (values escaped). */
  PS.fill = (template, values = {}) =>
    PS.esc(template).replace(/\{(\w+)\}/g, (all, key) => (key in values ? PS.esc(values[key]) : all));
  /** Liquid's "!= blank": not missing, false, "" or only spaces. */
  PS.has = (value) => value != null && value !== false && String(value).trim() !== "";
  /** Liquid's "| default:": the fallback for a missing, false or "" value (0 stays). */
  PS.or = (value, fallback) => (value == null || value === false || value === "" ? fallback : value);
  const ICONS = {
    truck: '<path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
    "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
    shield: '<path d="M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z"/><path d="m8.8 12 2.3 2.3 4.2-4.4"/>',
    star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/>',
    return: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    leaf: '<path d="M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/><path d="M19 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5Z"/>',
    fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z"/><path d="M12 21c-1.7 0-2.8-1.2-2.8-2.8 0-1.8 1.6-2.7 2.3-4.3.9 1 3.3 2.4 3.3 4.4 0 1.5-1.1 2.7-2.8 2.7Z"/>',
    box: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
    ruler: '<rect x="2.8" y="8" width="18.4" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4.2M13.5 8v3M17 8v4.2"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
    "badge-check": '<path d="M12 2.8l2.3 1.7 2.8-.2.9 2.7 2.4 1.5-.9 2.7.9 2.7-2.4 1.5-.9 2.7-2.8-.2L12 19.6l-2.3-1.7-2.8.2L6 15.4l-2.4-1.5.9-2.7-.9-2.7L6 7l.9-2.7 2.8.2z"/><path d="m8.8 11.4 2.2 2.2 4.2-4.3"/>',
    chat: '<path d="M20 12.2c0 4-3.6 7.3-8 7.3-1.2 0-2.3-.2-3.3-.6L4 20l1.2-3.8A7 7 0 0 1 4 12.2C4 8.2 7.6 5 12 5s8 3.2 8 7.2Z"/>',
    tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z"/><circle cx="8.2" cy="8.2" r="1.4"/>',
    bolt: '<path d="M13 2.8 4.8 13.5H11l-1 7.7 8.2-10.7H12z"/>',
    globe: '<circle cx="12" cy="12" r="8.7"/><path d="M3.3 12h17.4M12 3.3c2.4 2.5 3.5 5.4 3.5 8.7s-1.1 6.2-3.5 8.7c-2.4-2.5-3.5-5.4-3.5-8.7s1.1-6.2 3.5-8.7Z"/>',
    eye: '<path d="M2.8 12s3.4-6.5 9.2-6.5 9.2 6.5 9.2 6.5-3.4 6.5-9.2 6.5S2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.6 5.2 3.4L10 15.4z" fill="currentColor"/>',
    cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.3" r="2.6"/><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    "arrow-right": '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  };
  /** An icon by name, or an uploaded one. Unknown names draw a tick; "none" is the type's own business. */
  PS.icon = (name) =>
    PS.iconImg(name) ||
    `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.check}</svg>`;
  /** `html` (already escaped, or merchant HTML) as a link when the merchant set one; without a link it stays as it is. */
  PS.linked = (html, url, cls = "ps-link") => (PS.has(url) ? `<a class="${cls}" href="${PS.esc(url)}">${html}</a>` : html);
  /** Columns for `count` cards: at most `max`, up to two fewer when that leaves fewer empty places in the last row. */
  PS.fitCols = (count, max) => {
    const empty = (cols) => (cols - (count % cols)) % cols;
    let best = Math.max(1, Math.min(count, max));
    for (let cols = best - 1; count > max && cols >= Math.max(2, max - 2); cols--) if (empty(cols) < empty(best)) best = cols;
    return best;
  };
  /** The style settings every section shares (accent, text, background, radius, margins) as style="" text. */
  PS.style = (s) => {
    const css = (name, value, unit = "") => (PS.has(value) ? `${name}: ${value}${unit}; ` : "");
    return (
      css("--ps-accent", s.accent_color) + css("--ps-text", s.text_color) + css("--ps-bg", s.background_color) +
      css("--ps-radius", s.corner_radius, "px") + css("margin-top", s.margin_top, "px") + css("margin-bottom", s.margin_bottom, "px")
    );
  };
  /**
   * Values only the page knows (stock, saving, shop name…; the list: snippets/ps-live.liquid).
   * On the page the values; while the app prepares HTML "[[0]]", "[[1]]"…, which the block replaces.
   */
  PS.live = (data) => (doc ? data.live || [] : ["[[0]]", "[[1]]", "[[2]]", "[[3]]", "[[4]]"]);
  /** The section's own element: { class, style, …attributes }. null and false leave an attribute out, true prints it empty. */
  const rootOf = (type, data) => ({
    class: `ps ps-js${PS.has(data.s.look) ? ` ps-look--${data.s.look}` : ""} ${type.cls ? type.cls(data, PS) : ""}`.replace(/\s+/g, " ").trim(),
    style: (type.style ? type.style(data, PS) : PS.style(data.s)).trim(),
    ...type.attrs?.(data, PS),
  });
  /**
   * What the app stores and the block prints after `<div id=… `: the root's attributes, ">" and the HTML.
   * data-ps-ok: nothing in it depends on the page (Liquid fills in money and PS.live), so the browser
   * doesn't run html() again; "done" = there is no mount() either, so the page needs no script for it.
   */
  PS.prepare = (type, data) => {
    const watch = { get: (ctx, key) => ((personal = true), ctx[key]), has: (ctx, key) => ((personal = true), key in ctx) };
    data = { ...data, ctx: new Proxy(data.ctx || {}, watch) };
    personal = false;
    const root = rootOf(type, data);
    const html = type.html(data, PS);
    if (!personal) root["data-ps-ok"] = type.mount ? type.v || 1 : "done";
    return `${Object.entries(root)
      .filter(([, value]) => value != null && value !== false)
      .map(([name, value]) => `${name}="${value === true ? "" : PS.esc(value)}"`)
      .join(" ")}>${html}`;
  };
  /** Calls fn(true) when el comes on screen and fn(false) when it leaves: run timers and animations only in between. */
  PS.onScreen = (el, fn) => (window.IntersectionObserver ? new IntersectionObserver((entries) => fn(entries.at(-1).isIntersecting)).observe(el) : fn(true));
  PS.reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  /** Scrolls el into view. A preview scrolls only its own page: scrollIntoView would move the Shopify admin around it too. */
  PS.scrollTo = (el, block = "center") => {
    const behavior = PS.reducedMotion() ? "auto" : "smooth";
    if (!PS.preview) return el.scrollIntoView({ behavior, block });
    const r = el.getBoundingClientRect();
    window.scrollBy({ top: block === "start" ? r.top : r.top - (innerHeight - r.height) / 2, behavior });
  };

  /** Calls fn(entry) once the element is on screen (once, or every time with { once: false }). */
  PS.inView = (el, fn, { once = true, threshold = 0.25, rootMargin = "0px" } = {}) => {
    if (!("IntersectionObserver" in window)) return fn(null);
    const io = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        if (once) io.disconnect();
        fn(entry);
      }),
      // An element taller than the screen never shows a large part of itself at once: covering most of the screen counts.
      { threshold: Math.min(threshold, (0.8 * innerHeight) / (el.offsetHeight || 1)), rootMargin },
    );
    io.observe(el);
    return io;
  };

  /*
   * Money, written the way Liquid's money filter writes it: the block prints 1,234.56 through that filter
   * (ctx.money). It follows the shopper's currency; shop.money_format is only the store's own.
   */
  const group = (cents, decimals, thousands, mark) => {
    const [whole, part] = (Math.round(Number(cents) || 0) / 100).toFixed(decimals).split(".");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) + (part ? mark + part : "");
  };
  // The sample as plain text: some shops store "<span class=money>&euro;{{amount}}</span>".
  const plain = (html) => {
    const text = html.replace(/<[^>]*>/g, "");
    if (!text.includes("&")) return text;
    const box = doc.createElement("textarea");
    box.innerHTML = text;
    return box.value.replace(/[<>]/g, "");
  };
  PS.money = (cents, ctx = PS.ctx || {}) => {
    if (!doc) return `[[$${Math.round(Number(cents) || 0)}]]`; // the block formats it
    const sample = plain(String(ctx.money || ""));
    const match = sample.match(/1([^\d]?)23[45](?:([^\d])(56))?/);
    if (match) return sample.replace(match[0], () => group(cents, match[3] ? 2 : 0, match[1], match[2]));
    try {
      return new Intl.NumberFormat(doc.documentElement.lang || undefined, { style: "currency", currency: ctx.currency || "USD" }).format(
        (Number(cents) || 0) / 100,
      );
    } catch {
      return group(cents, 2, ",", ".");
    }
  };

  // Everything above is pure: the app's server runs it too.
  if (!doc) return;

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

  /** Calls every listener, even when one fails. */
  const notify = (listeners, value) => listeners.forEach((listener) => {
    try {
      listener(value);
    } catch (error) {
      console.error(error);
    }
  });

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
          notify(variantListeners, id);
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
  const fireAdd = (detail) => notify(addListeners, detail);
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

  const getCart = () => fetch(`${withSlash(root())}cart.js`, { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null));

  /** Tells the theme about a changed cart. Fired on <html>: they bubble to document too, so either listener hears them once. */
  PS.cartEvents = (cart) => {
    const detail = { resource: cart, sourceId: "elx-proven-section", data: { source: "elx-proven-section", itemCount: cart?.item_count } };
    ["cart:refresh", "cart:update", "cart:updated"].forEach((name) =>
      doc.documentElement.dispatchEvent(new CustomEvent(name, { bubbles: true, detail })),
    );
  };

  /** The live cart for cart sections: on(fn, now) calls fn(cart) after any cart change (now: fetch it at once). Nothing runs before the first on(). */
  PS.liveCart = (() => {
    const fns = new Set();
    let wait, last, watching;
    const pull = (delay = 150) => {
      if (PS.preview) return;
      clearTimeout(wait);
      wait = setTimeout(() => getCart().then((c) => c && notify(fns, (last = c))).catch(() => {}), delay);
    };
    const watch = () => {
      if (watching || PS.preview) return;
      watching = true;
      ["cart:updated", "cart:refresh", "cart:change", "cart:update", "cart-drawer:open"].forEach((name) => doc.addEventListener(name, () => pull()));
      // Themes that change the cart without an event.
      try {
        new PerformanceObserver((list) => list.getEntries().some((e) => /\/cart\/(add|change|update|clear)/.test(e.name)) && pull()).observe({ type: "resource" });
      } catch {}
    };
    return {
      on(fn, now) {
        watch();
        fns.add(fn);
        if (last) fn(last);
        else if (now) pull(0);
        return () => fns.delete(fn);
      },
      pull,
    };
  })();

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
    const cart = await getCart().catch(() => null);
    PS.cartEvents(cart);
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
        const cart = await getCart();
        const have = String(cart?.attributes?._elx_s || "").split(",").filter(Boolean);
        if (!cart || have.includes(code)) return;
        await fetch(`${withSlash(root())}cart/update.js`, {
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
   * second, and a click or change of a control inside a section is its "interact"
   * (types with interact: false send it themselves). Only Shopify.analytics.publish (the pixel, which
   * respects consent); nothing in previews or the theme editor.
   */
  const widgets = {}; // code -> { type, v: "show"|"holdout"|null, els: [], done }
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
    // A section taller than the screen: half the screen. Invisible placeholders don't count.
    const seeable = (node) => getComputedStyle(node).visibility !== "hidden";
    return w > 0 && h > 0 && (w * h) / Math.min(r.width * r.height, vw * vh) >= 0.5 && seeable(el) && (!el.children.length || [...el.children].some(seeable));
  };
  // Every 0.2 s only while a section is on screen and being timed, else once a second (or when one scrolls into view).
  let ticker = 0;
  const seen = window.IntersectionObserver && new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && tick());
  const tick = () => {
    clearTimeout(ticker);
    const now = Date.now();
    let left = 0, timing = 0;
    for (const code in widgets) {
      const w = widgets[code];
      if (w.done) continue;
      left++;
      if (doc.visibilityState === "hidden" || !w.els.some(shown)) w.since = 0;
      else if (!w.since) timing = w.since = now;
      else if (now - w.since < 1000) timing = 1;
      else {
        w.done = 1;
        left--;
        w.els.forEach((el) => seen?.unobserve(el));
        emit({ code }, w.v === "holdout" ? "holdout_view" : "view");
      }
    }
    ticker = left ? setTimeout(tick, timing ? 200 : 1000) : 0;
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
    }
    if (el) {
      w.els.push(el);
      seen?.observe(el);
    }
    if (!ticker) ticker = setTimeout(tick, 200);
  };
  const portal = PS.portal;
  PS.portal = (el, className) => {
    const layer = portal(el, className);
    const w = widgets[layer.dataset.psWidget];
    w?.els.push(layer);
    if (w && !w.done) seen?.observe(layer);
    return layer;
  };
  /* Generic "interact". */
  const CONTROL = "a,button,summary,input,select,textarea,label,[role=button],[role=tab]";
  const interact = (event) => {
    const root = event.target.closest?.("[data-ps-widget]");
    // A tap on a section that isn't mounted yet: mount it now, so the tap already works.
    if (root?.classList.contains("ps-js")) mount(root);
    const w = root && widgets[root.dataset.psWidget];
    const type = renderers[w?.type];
    // Those that opt out (and sections not drawn yet) track themselves.
    const own = type ? type.interact === false : root?.classList.contains("ps-js") && !root.matches(DONE);
    if (w && !own && !root.classList.contains("ps-portal") && event.target.closest(CONTROL) && root.contains(event.target.closest(CONTROL)))
      PS.track({ code: root.dataset.psWidget }, "interact");
  };
  ["click", "change"].forEach((name) => doc.addEventListener(name, interact, true));

  function readData(el) {
    // Shopify prints a comment around every snippet, also inside this JSON.
    const text = el.querySelector("script[data-ps-data]")?.textContent || "{}";
    const data = JSON.parse(text.replace(/<!--\s*(BEGIN|END) app[^>]*-->/g, ""));
    const ctx = (data.ctx = data.ctx || {});
    ctx.routes = ctx.routes || {};
    ctx.routes.root = ctx.routes.root || root();
    ctx.routes.products = `${withSlash(ctx.routes.root)}products`;
    data.s = data.s || {};
    data.id = el.id;
    return data;
  }

  /** Shows a section. What the block printed stays, unless html() with this page's data gives something else. */
  function draw(el, data, type) {
    const same = el.dataset.psOk === String(type.v || 1);
    el.querySelector(":scope > script[data-ps-data]")?.remove();
    el.removeAttribute("data-ps-ok");
    if (!same) {
      const next = doc.createElement("template");
      next.innerHTML = type.html(data, PS);
      for (const [name, value] of Object.entries(rootOf(type, data))) {
        if (value == null || value === false) el.removeAttribute(name);
        else el.setAttribute(name, value === true ? "" : value);
      }
      if (el.innerHTML.trim() !== next.innerHTML.trim()) {
        el.replaceChildren(next.content);
        el.dataset.psDrawn = "1"; // for QA: the prepared HTML was missing or not the same
      }
    }
    type.mount?.(el, data, PS);
  }

  const DONE = '[data-ps-ok="done"]'; // printed complete, nothing to run
  function mount(el) {
    if (el.dataset.psMounted || el.matches(DONE)) return;
    const type = el.dataset.psType;
    const render = renderers[type];
    if (/holdout|off/.test(widgets[el.dataset.psWidget]?.v)) return;
    if (!render) return load(el);
    el.dataset.psMounted = "1";
    try {
      const data = readData(el);
      PS.ctx = PS.ctx || data.ctx;
      draw(el, data, render);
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
  /*
   * Mounting is cut into one task per section, so a page with many sections never blocks a tap: what is
   * near the screen first (before that the pop-ups, in page order), the rest when the browser is idle or the shopper scrolls to it.
   */
  const popups = [];
  const queue = [];
  const queued = new WeakSet();
  let busy = false;
  const work = () => {
    const el = popups.shift() || queue.shift();
    busy = popups.length + queue.length > 0;
    if (el?.isConnected) mount(el);
    if (busy) setTimeout(work, 0);
  };
  const soon = (el, list = queue) => {
    list.push(el);
    if (!busy) setTimeout(work, 0);
    busy = true;
  };
  const near = window.IntersectionObserver && new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    near.unobserve(entry.target);
    soon(entry.target);
  }), { rootMargin: "400px" });
  const whenIdle = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 4000 }) : (fn) => setTimeout(fn, 1500);
  /** Mounts every section (or those of one type) inside scope that isn't mounted yet. */
  PS.mountAll = (scope = doc, type = "") => scope.querySelectorAll?.(`.ps-js[data-ps-type${type && `="${type}"`}]:not([data-ps-mounted])`).forEach((el) => {
    if (el.matches(DONE)) return;
    if (!renderers[el.dataset.psType] || PS.preview || window.Shopify?.designMode) return mount(el);
    if (queued.has(el)) return;
    queued.add(el);
    const empty = !el.querySelector(":scope > :not(script)");
    if (empty || el.hidden || !near) return soon(el, empty ? popups : queue); // an add to cart may come at any time
    near.observe(el);
    whenIdle(() => {
      near.unobserve(el);
      if (el.isConnected) mount(el);
    });
  });
  /** Registers a type's renderer (docs/SECTION_CONTRACT.md) and mounts its sections already on the page. */
  PS.register = (type, render) => {
    renderers[type] = render;
    if (ready()) PS.mountAll(doc, type);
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

  const early = Array.isArray(window.PSQ) ? window.PSQ : [];
  window.PSQ = { push: (entry) => PS.register(entry[0], entry[1]) };
  early.forEach(window.PSQ.push);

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
        doc.removeEventListener("pointercancel", up);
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
      doc.addEventListener("pointercancel", up);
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
