/* Article Summary: a "key takeaways" box for blog articles with reading time,
   jump links built from the article's headings, and up to 12 products with
   Add to cart. Points come from the widget; when they're blank, from the
   article itself (its own "Key takeaways" list, else the first sentence of
   each part). Off article pages it shows the merchant's points and products.
   Contract: docs/SECTION_CONTRACT.md */
(() => {
  const text = (node) => node.textContent.replace(/\s+/g, " ").trim();
  const handlesOf = (s) =>
    (Array.isArray(s.products) ? s.products : String(s.products || "").split(","))
      .map((h) => String(h).trim())
      .filter(Boolean)
      .slice(0, 12);
  // Icons PS.icon doesn't have (or draws differently).
  const P = {
    arrow: '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
  };

  /** What the settings give; mount() adds what only the page has (the article's own points, headings and length). */
  const known = (s) => ({
    points: Array.from({ length: 12 }, (_, i) => String(s[`point_${i + 1}`] || "").trim()).filter(Boolean),
    toc: [],
    minutes: 0,
    shop: s.show_products !== false && handlesOf(s).length > 0,
  });

  function box({ s }, PS, { points, toc, minutes, shop }) {
    if (!points.length && !toc.length && !shop) return "";
    const esc = PS.esc;
    const ic = (name, cls) =>
      name === "none" ? "" : PS.iconImg(name, cls) || (P[name] ? PS.icon("check").replace(/<path.*?>/, P[name]) : PS.icon(name)).replace("ps-icon", cls);
    const url = {}; // the links of the merchant's own points
    for (let i = 1; i <= 12; i++) url[String(s[`point_${i}`] || "").trim()] = s[`link_${i}`];
    const CHECK = ic(s.point_icon || "check", "ps-sum__check");
    const CLOCK = ic(s.time_icon || "clock", "ps-icon");
    const SPARK = ic(s.title_icon || "sparkle", "ps-icon");
    return `<div class="ps-sum__box ps-surface">
${
  points.length || minutes
    ? `<div class="ps-sum__head"><p class="ps-sum__title ps-heading">${SPARK}<span>${esc(s.title || "")}</span></p>${
        minutes ? `<span class="ps-sum__time">${CLOCK}${PS.fill(s.reading_label || "{minutes} min", { minutes })}</span>` : ""
      }</div>`
    : ""
}
<div class="ps-sum__grid${points.length && toc.length ? " has-toc" : ""}">
${points.length ? `<ul class="ps-sum__points" role="list">${points.map((p) => `<li>${CHECK}<span>${PS.linked(esc(p), url[p])}</span></li>`).join("")}</ul>` : ""}
${
  toc.length
    ? `<nav class="ps-sum__toc" aria-label="${esc(s.toc_title || "")}"><p class="ps-sum__toc-title">${esc(s.toc_title || "")}</p><ol>${toc
        .map((t, i) => `<li><a href="#${esc(t.id)}"><span class="ps-sum__n">${i + 1}</span><span>${esc(t.label)}</span></a></li>`)
        .join("")}</ol></nav>`
    : ""
}
</div>
${shop ? `<div class="ps-sum__shop" hidden>${s.products_heading ? `<p class="ps-sum__shop-title">${esc(s.products_heading)}</p>` : ""}<ul class="ps-sum__cards" role="list"></ul><p class="ps-visually-hidden" aria-live="polite"></p></div>` : ""}
</div>`;
  }

  /** Reads the article on the page (null when nothing is added). In previews: examples. */
  function found({ s, ctx }, el, PS) {
    const now = known(s);
    const before = now.points.length;
    // The article's body: the longest rich-text block on an article page.
    const article = ctx.page === "article" || ctx.template === "article";
    let body = null;
    if (article) {
      body =
        [
          ...document.querySelectorAll(
            '[itemprop="articleBody"], .article-template__content, .article__content, .article-content, .blog-post__content, .article__body, .rte',
          ),
        ]
          .filter((node) => !node.closest(".ps") && !node.contains(el))
          .sort((a, b) => b.textContent.length - a.textContent.length)[0] || null;
      if (body && body.textContent.trim().length < 400) body = null;
    }
    const heads = body ? [...body.querySelectorAll("h2")] : [];
    const headings = (heads.length >= 2 ? heads : body ? [...body.querySelectorAll("h2, h3")] : []).filter((h) => text(h)).slice(0, 8);

    let points = now.points;
    if (!points.length && body && s.auto_points !== false) {
      // 1. The article's own summary list.
      const summary = [...body.querySelectorAll("h2, h3, h4, p > strong, p > b")].find((h) =>
        /key takeaways?|summary|in short|tl;?dr|at a glance|das wichtigste|zusammenfassung|fazit|en bref|résumé/i.test(text(h)),
      );
      let list = summary && (summary.closest("p") || summary).nextElementSibling;
      while (list && !/^(UL|OL)$/.test(list.tagName) && !/^H\d$/.test(list.tagName)) list = list.nextElementSibling;
      if (list && /^(UL|OL)$/.test(list.tagName)) points = [...list.children].map(text).filter(Boolean);
      // 2. The first sentence of each part.
      if (!points.length) {
        points = headings
          .map((h) => {
            let p = h.nextElementSibling;
            while (p && p.tagName !== "P" && !/^H\d$/.test(p.tagName)) p = p.nextElementSibling;
            const first = p && p.tagName === "P" ? (text(p).match(/^.{25,190}?[.!?](\s|$)/) || [])[0] : "";
            return (first || "").trim();
          })
          .filter(Boolean);
      }
      points = points.slice(0, 5);
    }

    // Jump links: the article's headings (ids added only where missing).
    let toc = [];
    if (s.show_toc !== false && headings.length >= 2) {
      toc = headings.map((h, i) => {
        if (!h.id) h.id = `ps-toc-${i + 1}-${text(h).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40)}`;
        return { id: h.id, label: text(h) };
      });
    } else if (PS.preview && s.show_toc !== false) {
      toc = ["What it is and why it matters", "How to get started", "Mistakes to avoid", "Our recommendation"].map((label, i) => ({ id: `ps-x${i}`, label }));
    }
    let minutes = 0;
    if (s.show_reading_time !== false) {
      if (body) minutes = Math.max(1, Math.round(text(body).split(" ").length / 220));
      else if (PS.preview) minutes = 6;
    }
    if (!points.length && PS.preview)
      points = ["The short answer, in one line.", "What to try first, and why it works.", "When to choose which product."];
    const shop = now.shop || (PS.preview && s.show_products !== false);
    return points.length > before || toc.length || minutes || shop !== now.shop ? { points, toc, minutes, shop } : null;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const esc = PS.esc;
    const more = found(data, el, PS);
    if (more) el.innerHTML = box(data, PS, more);
    const use = () => PS.track(data, "interact");
    el.querySelector(".ps-sum__toc")?.addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (!link) return;
      use();
      const target = document.getElementById(link.getAttribute("href").slice(1));
      event.preventDefault();
      if (!target) return;
      PS.scrollTo(target, "start");
      history.replaceState(null, "", link.getAttribute("href"));
    });

    const shop = el.querySelector(".ps-sum__shop");
    if (!shop) return;
    const handles = handlesOf(s);
    const live = shop.querySelector("[aria-live]");
    const img = (src, w) => (src ? `${src.startsWith("//") ? "https:" : ""}${src}${src.includes("?") ? "&" : "?"}width=${w}` : "");
    const samples = () =>
      (window.PS_PREVIEW_DATA?.recommendations || []).slice(0, handles.length || 2).map((p) => ({
            title: p.title,
            url: p.url,
            price: p.price,
            image: p.image,
            id: p.variant_id,
            many: false,
          }));
    // Previews: the picked products (the preview knows them), else samples.
    const load = PS.preview && !handles.length
      ? Promise.resolve(samples())
      : Promise.all(
          handles.map((h) =>
            fetch(`${ctx.routes.products}/${encodeURIComponent(h)}.js`, { headers: { Accept: "application/json" } })
              .then((r) => (r.ok ? r.json() : null))
              .then((p) => {
                if (!p) return null;
                const v = p.variants?.find((x) => x.available);
                return {
                  title: p.title,
                  url: p.url,
                  price: v ? v.price : p.price,
                  image: img(p.featured_image, 240),
                  id: v?.id,
                  many: (p.variants?.length || 0) > 1,
                };
              })
              .catch(() => null),
          ),
        );
    load.then((list) => {
      list = list.filter(Boolean);
      if (!list.length && PS.preview) list = samples();
      if (!list.length) return;
      shop.querySelector("ul").innerHTML = list
        .map(
          (p, i) => `<li class="ps-sum__card">${
            p.image ? `<img class="ps-sum__img" src="${esc(p.image)}" alt="" width="120" height="120" loading="lazy">` : '<span class="ps-sum__img"></span>'
          }<span class="ps-sum__info"><a class="ps-sum__name" href="${esc(p.url)}">${esc(p.title)}</a><span class="ps-sum__price">${esc(
            PS.money(p.price, ctx),
          )}</span></span>${
            !p.id
              ? ""
              : p.many
                ? `<a class="ps-sum__add" href="${esc(p.url)}">${esc(s.options_label || "")}</a>`
                : `<button type="button" class="ps-sum__add" data-i="${i}">${esc(s.add_label || "")}</button>`
          }</li>`,
        )
        .join("");
      shop.hidden = false;
      shop.addEventListener("click", async (event) => {
        if (event.target.closest("a")) return use();
        const btn = event.target.closest("button.ps-sum__add");
        if (!btn || btn.disabled) return;
        use();
        const p = list[Number(btn.dataset.i)];
        btn.disabled = true;
        try {
          await PS.addToCart({ id: p.id, quantity: 1 });
          btn.classList.add("is-added");
          btn.textContent = s.added_label || "✓";
          live.textContent = `${p.title}: ${s.added_label || ""}`;
          PS.track(data, "add_to_cart");
        } catch (error) {
          btn.disabled = false;
          live.textContent = error.message;
        }
      });
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "article-summary",
    {
      interact: false, // jump links, products and Add to cart only, see mount()
      cls: ({ s }) => `ps-sum${s.numbering && s.numbering !== "auto" ? ` ps-num--${s.numbering}` : ""}`,
      style: ({ s }, PS) => PS.style(s) + (s.toc_separator ? `--ps-sum-sep: ${JSON.stringify(s.toc_separator)}; ` : ""),
      html: (data, PS) => box(data, PS, known(data.s)),
      mount,
    },
  ]);
})();
