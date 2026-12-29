/* Details accordion: product details in rows that open and close, optionally one at a time. */
(window.PSQ = window.PSQ || []).push([
  "details-accordion",
  {
    cls: ({ s }) => `ps-acc ps-acc--${s.look || "classic"} ps-acc--n-${s.numbering}${s.show_border ? " ps-acc--boxed" : ""}`,
    attrs: ({ s }) => ({ "data-ps-acc": true, "data-single": !!s.single_open }),
    html(data, PS) {
      const { s, ctx } = data;
      // Merchants may type HTML in the titles; the contents are rich text.
      let rows = "";
      const row = (icon, marker, title, content) => {
        rows += `<details class="ps-acc__row"${!rows && s.first_open ? " open" : ""}>
          <summary class="ps-acc__summary"${PS.has(marker) ? ` data-n="${PS.esc(marker)}"` : ""}>${icon}<span class="ps-acc__title">${title}</span><span class="ps-acc__chev" aria-hidden="true"></span></summary>
          <div class="ps-acc__content">${content}</div>
        </details>`;
      };
      if (s.use_description) {
        const icon = PS.or(s.description_icon, "box");
        const description = PS.live(data)[0];
        void ctx.product; // Not every page has a product with a description: reading ctx makes the browser check.
        if (PS.has(description)) row(s.show_icons && icon !== "none" ? PS.icon(icon) : "", "", s.description_title, description);
      }
      for (let i = 1; i <= 12; i++) {
        const title = s[`title_${i}`], image = s[`image_${i}`], url = s[`link_${i}`];
        if (!PS.has(title)) continue;
        const alt = PS.or(s[`image_alt_${i}`], title.replace(/<[^>]*>/g, ""));
        const photo = PS.has(image) ? `<img class="ps-acc__img" src="${PS.esc(PS.sized(image, 1000))}" alt="${PS.esc(alt)}" width="800" height="600" loading="lazy">` : "";
        const link = PS.has(url) ? `<p>${PS.linked(PS.esc(PS.or(s[`link_label_${i}`], "Learn more")), url, "ps-acc__link")}</p>` : "";
        row(s.show_icons ? PS.icon(s[`icon_${i}`]) : "", s[`marker_${i}`], title, photo || link ? photo + (s[`content_${i}`] || "") + link : s[`content_${i}`]);
      }
      return `<div class="ps-acc__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
        ${PS.has(s.heading) ? `<h3 class="ps-acc__heading ps-heading">${s.heading}</h3>` : ""}
        ${rows}
      </div>`;
    },
    mount(el, { s }) {
      if (!s.single_open) return;
      // "One row open at a time": opening a row closes its siblings.
      el.addEventListener(
        "toggle",
        ({ target: row }) => {
          if (!(row instanceof HTMLDetailsElement) || !row.open) return;
          el.querySelectorAll("details[open]").forEach((other) => {
            if (other !== row) other.open = false;
          });
        },
        true,
      );
    },
  },
]);
