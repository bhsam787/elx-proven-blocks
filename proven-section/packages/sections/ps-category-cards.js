/* Category cards: collections as photo cards. Links, photos, titles and counts come from
   the store: 6 values per card, see snippets/ps-live.liquid. No script runs for it on the page. */
(window.PSQ = window.PSQ || []).push([
  "category-cards",
  {
    cls: ({ s }) => `ps-cats ps-cats--${s.style} ps-cats--${s.look || "classic"} ps-cats--n-${s.numbering}`,
    html(data, PS) {
      const { s } = data;
      const { esc, has } = PS;
      const live = PS.live(data);
      const at = (n) => (live[0] === "[[0]]" ? `[[${n}]]` : (live[n] ?? ""));
      const arrow = s.arrow_icon === "none" ? "" : `<span class="ps-cats__go" aria-hidden="true">${PS.icon(PS.or(s.arrow_icon, "arrow-right"))}</span>`;
      // A collection the store doesn't have turns its card into an HTML comment.
      const card = (i, n) => `${at(n * 6)}<li class="ps-cats__item">
        <a class="ps-cats__card" href="${at(n * 6 + 1)}"${has(s[`marker_${i}`]) ? ` data-n="${esc(s[`marker_${i}`])}"` : ""}>
          <span class="ps-cats__media">${at(n * 6 + 2)}</span>
          <span class="ps-cats__label"><span class="ps-cats__title">${at(n * 6 + 3)}</span>${s.show_count ? `<span class="ps-cats__count">${at(n * 6 + 4)} ${s.count_label}</span>` : ""}</span>
          ${arrow}
        </a></li>${at(n * 6 + 5)}`;
      // The picked collections, else the store's first ones (as many as there are columns).
      const all = Array.from({ length: 12 }, (_, n) => n + 1);
      const picked = all.filter((i) => has(s[`collection_${i}`]));
      // Merchants may type HTML in the heading and subheading: printed as it is.
      const heading = has(s.heading) ? `<h2 class="ps-cats__heading ps-heading">${s.heading}</h2>` : "";
      const text = has(s.subheading) ? `<p class="ps-muted">${s.subheading}</p>` : "";
      return `<div class="ps-cats__inner" style="--ps-cols: ${s.columns};">
        ${heading || text ? `<div class="ps-cats__head">${heading}${text}</div>` : ""}
        <ul class="ps-cats__list" role="list">${(picked.length ? picked : all.slice(0, s.columns)).map(card).join("")}</ul>
      </div>`;
    },
  },
]);
