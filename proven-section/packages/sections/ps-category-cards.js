/* Category cards: collections as photo cards, or cards with the merchant's own photo, title and link.
   What isn't filled in comes from the store: 6 values per card, see snippets/ps-live.liquid. No script runs for it on the page. */
(window.PSQ = window.PSQ || []).push([
  "category-cards",
  {
    cls: ({ s }) => `ps-cats ps-cats--${s.style} ps-cats--${s.look || "classic"} ps-cats--n-${s.numbering}`,
    html(data, PS) {
      const { s } = data;
      const { esc, has } = PS;
      const values = PS.live(data);
      const at = (n) => (values[0] === "[[0]]" ? `[[${n}]]` : (values[n] ?? ""));
      const arrow = s.arrow_icon === "none" ? "" : `<span class="ps-cats__go" aria-hidden="true">${PS.icon(PS.or(s.arrow_icon, "arrow-right"))}</span>`;
      /* n = the collection's place in PS.live; -1 = a card of its own, without a collection. The merchant's photo,
         title, text and link win. A collection the store doesn't have turns its card into an HTML comment. */
      const card = (i, n) => {
        const own = (key) => has(s[`${key}_${i}`]) && s[`${key}_${i}`];
        const of = (k) => (n < 0 ? "" : at(n * 6 + k));
        const title = own("title") ? esc(own("title")) : of(3);
        const photo = own("image")
          ? `<img class="ps-cats__img" src="${esc(PS.sized(own("image"), 900))}" alt="${esc(own("title") || "")}" width="600" height="750" loading="lazy">`
          : of(2);
        const count = n >= 0 && s.show_count && s[`count_${i}`] !== false ? `${of(4)} ${s.count_label}` : "";
        const text = own("text") ? esc(own("text")) : count;
        const url = own("link") ? esc(own("link")) : of(1);
        const tag = url ? "a" : "div";
        return `${of(0)}<li class="ps-cats__item">
        <${tag} class="ps-cats__card"${url ? ` href="${url}"` : ""}${has(s[`marker_${i}`]) ? ` data-n="${esc(s[`marker_${i}`])}"` : ""}>
          <span class="ps-cats__media">${photo}</span>
          <span class="ps-cats__label"><span class="ps-cats__title">${title}</span>${text ? `<span class="ps-cats__count">${text}</span>` : ""}</span>
          ${url ? arrow : ""}
        </${tag}></li>${of(5)}`;
      };
      // The picked collections, else the store's first ones (as many as there are columns).
      const all = Array.from({ length: 12 }, (_, n) => n + 1);
      const picked = all.filter((i) => ["collection", "image", "title"].some((key) => has(s[`${key}_${i}`])));
      const live = picked.filter((i) => has(s[`collection_${i}`]));
      // Merchants may type HTML in the heading and subheading: printed as it is.
      const heading = has(s.heading) ? `<h2 class="ps-cats__heading ps-heading">${s.heading}</h2>` : "";
      const text = has(s.subheading) ? `<p class="ps-muted">${s.subheading}</p>` : "";
      return `<div class="ps-cats__inner" style="--ps-cols: ${picked.length ? Math.max(2, PS.fitCols(picked.length, s.columns)) : s.columns};">
        ${heading || text ? `<div class="ps-cats__head">${heading}${text}</div>` : ""}
        <ul class="ps-cats__list" role="list">${(picked.length ? picked.map((i) => card(i, live.indexOf(i))) : all.slice(0, s.columns).map((i) => card(i, i - 1))).join("")}</ul>
      </div>`;
    },
  },
]);
