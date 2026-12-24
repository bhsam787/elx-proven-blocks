/*
 * The interactive demo store inside big admin previews (section page, editor).
 * Inlined by renderer.server.js before the section scripts when
 * `interactive` is on. It turns the static sample page into a small working
 * shop, without a server:
 *  - swatches pick a variant (the hidden [name=id] changes, so PS.onVariant
 *    hears it), thumbnails switch the main photo, quantity steps;
 *  - fetch() to the Shopify AJAX endpoints is answered from memory
 *    (/cart/add|change|update|clear.js, /cart.js, /products/<h>.js,
 *    /recommendations/products.json, /collections/<h>/products.json);
 *  - the header count, the cart drawer and the cart page follow the cart;
 *  - links and forms never leave the demo.
 * The cart lives in sessionStorage, so it survives a re-render.
 * Data comes from window.PS_DEMO (products, cart, currency).
 */
(() => {
  const D = window.PS_DEMO;
  if (!D) return;
  const doc = document;
  const KEY = "elx-demo-cart";
  const products = D.products;
  const byVariant = new Map();
  products.forEach((product) => product.variants.forEach((variant) => byVariant.set(variant.id, [product, variant])));
  const money = (cents) =>
    new Intl.NumberFormat(D.locale || "de-DE", { style: "currency", currency: D.currency || "EUR" }).format((Number(cents) || 0) / 100);
  const esc = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /* ---------- Cart state ---------- */
  let lines;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (Array.isArray(saved) && saved.every((line) => byVariant.has(line.id))) lines = saved;
  } catch { /* ignore: no saved cart or storage blocked */ }
  lines = lines || D.cart.map((line) => ({ ...line }));

  function lineJson(line, index) {
    const [product, variant] = byVariant.get(line.id);
    const price = variant.price;
    return {
      key: `${line.id}:${index}`,
      id: line.id,
      variant_id: line.id,
      product_id: product.id,
      handle: product.handle,
      url: `/products/${product.handle}?variant=${line.id}`,
      title: variant.title && variant.title !== "Default Title" ? `${product.title} - ${variant.title}` : product.title,
      product_title: product.title,
      variant_title: variant.title === "Default Title" ? null : variant.title,
      quantity: line.quantity,
      price,
      original_price: price,
      final_price: price,
      line_price: price * line.quantity,
      original_line_price: price * line.quantity,
      final_line_price: price * line.quantity,
      compare_at_price: variant.compare_at_price,
      image: product.featured_image,
      featured_image: { url: product.featured_image, alt: product.title },
      properties: line.properties || {},
      vendor: product.vendor,
      product_type: product.type,
      discounts: [],
      line_level_discount_allocations: [],
    };
  }
  function cartJson() {
    const items = lines.map(lineJson);
    const total = items.reduce((sum, item) => sum + item.final_line_price, 0);
    return {
      token: "demo",
      note: "",
      attributes: {},
      item_count: items.reduce((sum, item) => sum + item.quantity, 0),
      items,
      total_price: total,
      original_total_price: total,
      items_subtotal_price: total,
      total_discount: 0,
      cart_level_discount_applications: [],
      requires_shipping: true,
      currency: D.currency || "EUR",
    };
  }
  function commit() {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(lines));
    } catch { /* ignore: storage blocked, the cart stays in memory */ }
    const cart = cartJson();
    // Sections that read the preview cart see the live one.
    if (window.PS_PREVIEW_DATA) window.PS_PREVIEW_DATA.cart = cart;
    paint(cart);
    return cart;
  }
  function add(id, quantity, properties) {
    const found = byVariant.get(Number(id));
    if (!found) return { error: [404, "This product can't be found."] };
    if (found[1].available === false) return { error: [422, `${found[0].title} - ${found[1].title} is sold out.`] };
    const props = properties && Object.keys(properties).length ? properties : null;
    const same = lines.find((line) => line.id === Number(id) && JSON.stringify(line.properties || null) === JSON.stringify(props));
    if (same) same.quantity += quantity;
    else lines.push({ id: Number(id), quantity, ...(props ? { properties: props } : {}) });
    return { item: lineJson(same || lines[lines.length - 1], lines.indexOf(same || lines[lines.length - 1])) };
  }
  function setLine(index, quantity) {
    if (!lines[index]) return;
    if (quantity <= 0) lines.splice(index, 1);
    else lines[index].quantity = quantity;
  }
  /** Finds a line by 1-based line number, key, or variant id. */
  function lineIndex(body) {
    if (body.line) return Number(body.line) - 1;
    const id = String(body.id ?? "");
    const byKey = lines.findIndex((line, index) => `${line.id}:${index}` === id);
    return byKey >= 0 ? byKey : lines.findIndex((line) => String(line.id) === id.split(":")[0]);
  }

  /* ---------- Fetch mock ---------- */
  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  async function readBody(init) {
    const body = init?.body;
    if (!body) return {};
    if (typeof body === "string") {
      try {
        return JSON.parse(body);
      } catch {
        return Object.fromEntries(new URLSearchParams(body));
      }
    }
    if (body instanceof FormData || body instanceof URLSearchParams) {
      const out = {};
      for (const [key, value] of body.entries()) {
        const match = key.match(/^properties\[(.+)\]$/);
        if (match) (out.properties = out.properties || {})[match[1]] = value;
        else out[key] = value;
      }
      return out;
    }
    return {};
  }
  const productJson = (product) => ({
    ...product,
    price_min: Math.min(...product.variants.map((v) => v.price)),
    price_max: Math.max(...product.variants.map((v) => v.price)),
    images: product.images,
    media: product.images.map((src, i) => ({ id: i + 1, media_type: "image", src, preview_image: { src } })),
  });
  // /collections/<h>/products.json has Shopify's own shape: prices as "59.00", images as { src }.
  const decimal = (value) => (value == null ? null : (Number(value) / 100).toFixed(2));
  const collectionJson = (product) => ({
    id: product.id,
    title: product.title,
    handle: product.handle,
    vendor: product.vendor,
    product_type: product.type,
    tags: [],
    variants: product.variants.map((variant) => ({ ...variant, price: decimal(variant.price), compare_at_price: decimal(variant.compare_at_price) })),
    images: product.images.map((src, index) => ({ id: index + 1, position: index + 1, src })),
  });
  const original = window.__elxDemoFetch || window.fetch.bind(window);
  window.__elxDemoFetch = original;
  async function handle(path, init, method) {
    const body = method === "GET" ? {} : await readBody(init);
    if (/\/cart\/add(\.js|\.json)?$/.test(path)) {
      const items = body.items || [{ id: body.id, quantity: body.quantity, properties: body.properties }];
      let last;
      const added = [];
      for (const item of items) {
        last = add(item.id, Math.max(1, Number(item.quantity) || 1), item.properties);
        if (last.error) return json({ status: last.error[0], message: "Cart Error", description: last.error[1] }, last.error[0]);
        added.push(last.item);
      }
      const cart = commit();
      afterAdd(cart);
      // Like Shopify: the lines just added, not the last lines of the cart.
      return json(body.items ? { items: added } : last.item);
    }
    if (/\/cart(\.js|\.json)$/.test(path)) return json(cartJson());
    if (/\/cart\/change(\.js|\.json)?$/.test(path)) {
      setLine(lineIndex(body), Number(body.quantity ?? 0));
      return json(commit());
    }
    if (/\/cart\/update(\.js|\.json)?$/.test(path)) {
      for (const [id, qty] of Object.entries(body.updates || {})) setLine(lineIndex({ id }), Number(qty));
      return json(commit());
    }
    if (/\/cart\/clear(\.js|\.json)?$/.test(path)) {
      lines = [];
      return json(commit());
    }
    let match = path.match(/\/products\/([^/.?]+)(\.js|\.json)?$/);
    if (match) {
      const product = products.find((item) => item.handle === match[1]);
      if (!product) return json({ status: 404 }, 404);
      return json(match[2] === ".json" ? { product: productJson(product) } : productJson(product));
    }
    if (/\/recommendations\/products(\.json)?$/.test(path))
      return json({ products: products.slice(1).map(productJson), intent: "related" });
    match = path.match(/\/collections\/([^/]+)\/products\.json$/);
    if (match) {
      // A picked collection: its own products; any other collection: the demo catalog.
      const own = D.collections?.[decodeURIComponent(match[1])];
      const list = own ? own.map((handle) => products.find((item) => item.handle === handle)).filter(Boolean) : products;
      return json({ products: list.map(collectionJson) });
    }
    if (/\/discount\//.test(path)) return new Response("", { status: 200 });
    if (/\/(search|pages|account|checkout|collections|products|cart)\b/.test(path)) return new Response("", { status: 404 });
    return null;
  }
  window.fetch = function (input, init = {}) {
    const raw = typeof input === "string" ? input : input?.url || "";
    let url;
    try {
      url = new URL(raw, "https://demo.store/");
    } catch {
      return original(input, init);
    }
    // Only same-store relative calls are answered here; photos etc. pass through.
    const local = !/^[a-z]+:/i.test(raw) || url.hostname === "demo.store";
    const method = String(init.method || input?.method || "GET").toUpperCase();
    if (!local || /\/samples\//.test(url.pathname)) return original(input, init);
    return handle(url.pathname, init, method).then((response) => response || original(input, init));
  };

  /* ---------- The page ---------- */
  const $ = (selector, root = doc) => root.querySelector(selector);
  const $$ = (selector, root = doc) => [...root.querySelectorAll(selector)];

  let toastTimer;
  function toast(text, near) {
    const el = $("[data-demo-toast]");
    if (!el) return;
    el.textContent = text;
    const y = near ? near.getBoundingClientRect().top + scrollY : 24;
    el.style.top = `${Math.max(12, y - 52)}px`;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-on"), 2200);
  }

  function lineHtml(item, index) {
    return `<div class="cart__line"><img src="${esc(item.image)}" alt="" width="64" height="64"><span><b>${esc(item.product_title)}</b><small>${esc(item.variant_title || "")}</small><span class="cart__qty"><button type="button" data-demo-line="${index + 1}" data-demo-step="-1" aria-label="Fewer">−</button><em>${item.quantity}</em><button type="button" data-demo-line="${index + 1}" data-demo-step="1" aria-label="More">+</button></span></span><b>${money(item.final_line_price)}</b></div>`;
  }
  function paint(cart) {
    $$("[data-demo-count]").forEach((el) => {
      el.textContent = cart.item_count;
      el.hidden = !cart.item_count;
    });
    $$("[data-demo-subtotal]").forEach((el) => (el.textContent = money(cart.total_price)));
    const html = cart.items.length ? cart.items.map(lineHtml).join("") : '<p class="demo-empty">Your cart is empty.</p>';
    $$("[data-demo-lines], [data-demo-drawer-lines]").forEach((el) => (el.innerHTML = html));
  }

  const drawer = () => $("#CartDrawer");
  function openDrawer() {
    const el = drawer();
    if (!el) return;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("is-open"));
  }
  function closeDrawer() {
    const el = drawer();
    if (!el || el.hidden) return;
    el.classList.remove("is-open");
    setTimeout(() => (el.hidden = true), 220);
  }
  // Sections that handle the theme's drawer call these (added-popup, atc-cheer).
  if (drawer()) Object.assign(drawer(), { open: openDrawer, close: closeDrawer, hide: closeDrawer });

  function afterAdd(cart) {
    $$("[data-demo-count]").forEach((el) => {
      el.classList.remove("is-bump");
      void el.offsetWidth;
      el.classList.add("is-bump");
    });
    // An ELX popup on the page takes over from the drawer (as on a real theme).
    setTimeout(() => {
      if (doc.documentElement.classList.contains("ps-addp-hold") || $(".ps-addp-layer.is-open, .ps-addp.is-open")) return;
      openDrawer();
    }, 250);
    ["cart:refresh", "cart:update", "cart:updated"].forEach((name) =>
      doc.documentElement.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { resource: cart, sourceId: "demo" } })),
    );
  }

  // Product form: variant, gallery, quantity, add to cart.
  const form = $("[data-demo-form]");
  function pickVariant(input) {
    const id = Number(input.dataset.variant);
    const found = byVariant.get(id);
    if (!found || !form) return;
    const [, variant] = found;
    form.querySelector('[name="id"]').value = id;
    const label = $("[data-demo-option]");
    if (label) label.textContent = input.value;
    const price = $("[data-demo-price]");
    if (price) price.innerHTML = `${money(variant.price)}${variant.compare_at_price > variant.price ? ` <s>${money(variant.compare_at_price)}</s>` : ""}`;
    const atc = $("[data-demo-atc]");
    if (atc) {
      atc.disabled = variant.available === false;
      atc.textContent = variant.available === false ? "Sold out" : "Add to cart";
    }
    doc.dispatchEvent(new CustomEvent("variant:change", { bubbles: true, detail: { variant } }));
  }
  doc.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-variant-picker] input[data-variant]");
    if (input) pickVariant(input);
  });

  doc.addEventListener("click", (event) => {
    const target = event.target;
    const thumb = target.closest?.("[data-demo-thumb]");
    if (thumb) {
      const main = $("[data-demo-main]");
      if (main) main.src = thumb.dataset.demoThumb;
      $$("[data-demo-thumb]").forEach((el) => el.classList.toggle("is-on", el === thumb));
      return;
    }
    const step = target.closest?.("[data-demo-qty]");
    if (step) {
      const field = form?.querySelector('[name="quantity"]');
      if (field) field.value = Math.max(1, (Number(field.value) || 1) + Number(step.dataset.demoQty));
      return;
    }
    const lineStep = target.closest?.("[data-demo-step]");
    if (lineStep) {
      const index = Number(lineStep.dataset.demoLine) - 1;
      if (lines[index]) {
        window.fetch("/cart/change.js", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ line: index + 1, quantity: lines[index].quantity + Number(lineStep.dataset.demoStep) }),
        })
          .then((response) => response.json())
          .then((cart) =>
            // Cart sections (free gift, savings…) listen for these, as on a real theme.
            ["cart:refresh", "cart:update", "cart:updated"].forEach((name) =>
              doc.documentElement.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { resource: cart, sourceId: "demo" } })),
            ),
          )
          .catch(() => {});
      }
      return;
    }
    if (target.closest?.("[data-demo-close]")) {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (target.closest?.("[data-demo-cart-open]")) {
      event.preventDefault();
      openDrawer();
      return;
    }
    if (target.closest?.("[data-demo-checkout]")) {
      event.preventDefault();
      toast("This is a demo store: checkout is where your real store takes over.", target);
      return;
    }
    // Links stay inside the demo.
    const link = target.closest?.("a[href]");
    if (link && !event.defaultPrevented) {
      const href = link.getAttribute("href") || "";
      if (href.startsWith("javascript:")) return;
      event.preventDefault();
      // "#…" links: the preview has <base href="/">, so the browser would load the app's own page in the frame
      // (and a fragment jump can scroll the admin around it). Scroll this page by hand instead, never navigate.
      if (href.startsWith("#")) {
        const id = decodeURIComponent(href.slice(1));
        const spot = id ? doc.getElementById(id) : null;
        if (spot) window.scrollTo({ top: spot.getBoundingClientRect().top + window.scrollY - 12, behavior: "smooth" });
        return;
      }
      toast("Demo store: links stay on this page.", link);
    }
  });
  doc.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDrawer();
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = form.querySelector('[name="id"]').value;
    const quantity = Number(form.querySelector('[name="quantity"]')?.value) || 1;
    const atc = $("[data-demo-atc]");
    if (atc) atc.classList.add("is-busy");
    const response = await window.fetch("/cart/add.js", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ items: [{ id: Number(id), quantity }] }),
    });
    if (atc) atc.classList.remove("is-busy");
    if (!response.ok) toast((await response.json()).description || "Couldn't add that.", atc);
  });
  // Any other form (search, newsletter…) stays on the page.
  doc.addEventListener("submit", (event) => {
    if (event.target !== form && !event.defaultPrevented) {
      event.preventDefault();
      toast("Demo store: forms stay on this page.", event.target);
    }
  });

  // The desktop and phone previews share one cart.
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY || !event.newValue) return;
    try {
      const next = JSON.parse(event.newValue);
      if (Array.isArray(next) && next.every((line) => byVariant.has(line.id))) {
        lines = next;
        const cart = cartJson();
        if (window.PS_PREVIEW_DATA) window.PS_PREVIEW_DATA.cart = cart;
        paint(cart);
      }
    } catch { /* ignore: unreadable cart from the other frame */ }
  });

  commit();
})();
