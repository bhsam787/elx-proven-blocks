/* Split Product Hero: 2-3 side-by-side panels (image, headline, "best for"
   line, live "from" price, button), each going straight to a product or
   collection. Stacks or swipes on phones. */
(() => {
  const FIELDS = ["image", "image_mobile", "alt", "price_text", "heading", "heading_mobile", "text", "text_mobile", "marker", "product", "link", "button"];
  const panelsOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => Object.fromEntries([["n", n], ...FIELDS.map((key) => [key, s[`${key}_${n}`]])]))
      .filter((panel) => panel.heading);
  // Word between the Versus panels ("or" when never set).
  const orWord = (s) => String(s.or_label ?? "or").trim();
  const rootUrl = (ctx) => (ctx.routes?.root || "/").replace(/\/?$/, "/");

  // Links are printed without the language's root ("/de/"): mount() adds it where there is one.
  const autoLink = (panel) => (panel.product ? `products/${panel.product}` : "collections/all");

  function html({ s }, PS) {
    const panels = panelsOf(s);
    if (!panels.length) return "";
    const esc = PS.esc;
    // Button icon: arrow (default), cart, an uploaded icon, or none.
    const bi = s.button_icon || "arrow-right";
    const arrow = bi === "none" ? "" : PS.iconImg(bi) ||
      `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${bi === "cart" ? '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>' : '<path d="M5 12h14M13 6l6 6-6 6"/>'}</svg>`;
    // Optional phone-only copy: both spans are printed, CSS shows one per screen size.
    const ph = (d, m) => (m ? `<span class="ps-pd">${esc(d)}</span><span class="ps-pm">${esc(m)}</span>` : esc(d));
    // The first photo is the page's hero: loaded first, at the size the screen needs.
    const photo = ({ image: url, image_mobile: phone, alt }, i) => {
      const set = /cdn\.shopify|\/cdn\/shop\//.test(url)
        ? ` srcset="${[600, 900, 1400, 2000].map((w) => `${esc(PS.sized(url, w))} ${w}w`).join(", ")}" sizes="(min-width: 750px) ${panels.length > 2 ? 50 : 60}vw, 100vw"`
        : "";
      const img = `<img src="${esc(PS.sized(url, 2000))}"${set} alt="${esc(alt || "")}" width="1200" height="1200" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>`;
      return phone ? `<picture><source media="(max-width: 749px)" srcset="${esc(PS.sized(phone, 1100))}">${img}</picture>` : img;
    };
    return `<div class="ps-hro__grid" data-count="${panels.length}">${panels
      .map((panel, i) => {
        const mk = panel.marker ? ` data-m="${esc(panel.marker)}"` : "";
        // A linked product's price is on its way: keep its line free.
        const price = s.show_price === false || !(panel.price_text || panel.product) ? " hidden>" : `>${panel.price_text ? esc(panel.price_text) : "&nbsp;"}`;
        return `<a class="ps-hro__panel" href="${esc(panel.link || `/${autoLink(panel)}`)}" data-n="${panel.n}"${mk}><span class="ps-hro__media">${panel.image ? photo(panel, i) : ""}</span><span class="ps-hro__copy"${mk}><span class="ps-hro__heading ps-heading">${ph(panel.heading, panel.heading_mobile)}</span>${
          panel.text ? `<span class="ps-hro__text">${ph(panel.text, panel.text_mobile)}</span>` : ""
        }<span class="ps-hro__price"${price}</span>${panel.button ? `<span class="ps-hro__button">${esc(panel.button)}${arrow}</span>` : ""}</span></a>`;
      })
      .join("")}</div>`;
  }

  (window.PSQ = window.PSQ || []).push([
    "split-hero",
    {
      cls({ s }) {
        const count = panelsOf(s).length;
        if (!count) return "";
        return `ps-hro ps-hro--${s.text_position === "below" ? "below" : "overlay"} ps-hro--${["small", "large"].includes(s.height) ? s.height : "medium"} ps-hro--${s.mobile === "swipe" ? "swipe" : "stack"}${
          count > 3 ? " ps-hro--many" : ""
        }${s.numbering ? ` ps-hro--n-${s.numbering}` : ""}${orWord(s) ? "" : " ps-hro--no-or"}`;
      },
      style({ s }, PS) {
        if (!panelsOf(s).length) return `${PS.style(s)}display: none;`;
        return PS.style(s) + (orWord(s) ? `--ps-hro-or: ${JSON.stringify(orWord(s))}; ` : "");
      },
      html,
      mount(el, { s, ctx }, PS) {
        const panels = panelsOf(s);
        const root = rootUrl(ctx);
        const part = (panel, more = "") => el.querySelector(`.ps-hro__panel[data-n="${panel.n}"]${more}`);
        if (root !== "/") panels.forEach((panel) => panel.link || part(panel).setAttribute("href", root + autoLink(panel)));
        if (s.show_price === false || !panels.length) return;
        const show = (panel, cents) => {
          const node = part(panel, " .ps-hro__price");
          node.hidden = !(cents > 0);
          node.innerHTML = node.hidden ? "" : PS.fill(s.price_label || "From {price}", { price: PS.money(cents, ctx) });
        };
        // Sample prices in the admin preview.
        if (PS.preview) return panels.forEach((panel, i) => panel.price_text || show(panel, i ? window.PS_PREVIEW_DATA?.recommendations?.[i]?.price : ctx.product?.price));
        const linked = panels.filter((panel) => panel.product && !panel.price_text);
        if (!linked.length) return;
        PS.inView(el, () => linked.forEach((panel) =>
          fetch(`${root}products/${encodeURIComponent(panel.product)}.js`, { headers: { Accept: "application/json" } })
            .then((r) => (r.ok ? r.json() : null))
            .then((p) => show(panel, p?.price_min ?? p?.price))
            .catch(() => show(panel, 0)),
        ), { threshold: 0, rootMargin: "400px" });
      },
    },
  ]);
})();
