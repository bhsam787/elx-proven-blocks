/* Feature callouts: a photo with numbered dots; a dot or its line in the list opens the explanation. */
(window.PSQ = window.PSQ || []).push([
  "feature-callouts",
  {
    cls: ({ s }) => `ps-callouts ps-callouts--${s.layout} ps-callouts--${s.look || "classic"}`,
    attrs: () => ({ "data-ps-callouts": true }),
    html(data, PS) {
      const { s } = data;
      const text = (tag, cls, value) => (PS.has(value) ? `<${tag} class="${cls}">${value}</${tag}>` : "");
      // Merchants may type HTML in the texts: printed as it is.
      let spots = "", items = "", n = 0;
      for (let i = 1; i <= 12; i++) {
        const title = s[`title_${i}`], copy = s[`text_${i}`], marker = s[`marker_${i}`], x = s[`x_${i}`];
        if (!PS.has(title)) continue;
        const number = PS.or(marker, ++n);
        spots += `<div class="ps-callouts__spot${x > 55 ? " is-flip" : ""}" style="--x:${x}%;--y:${s[`y_${i}`]}%" data-ps-spot>
          <button type="button" class="ps-callouts__dot" aria-expanded="false" data-ps-dot><span class="ps-visually-hidden">${title}</span><span aria-hidden="true">${number}</span></button>
          <div class="ps-callouts__tip" role="tooltip"><strong>${title}</strong>${PS.has(copy) ? `<span>${copy}</span>` : ""}</div>
        </div>`;
        items += `<li class="ps-callouts__item" data-ps-item="${i}">
          <span class="ps-callouts__num" aria-hidden="true"${PS.has(marker) ? " data-c" : ""}>${number}</span>
          <span><strong>${PS.linked(title, s[`link_${i}`])}</strong>${PS.has(copy) ? `<span class="ps-muted">${copy}</span>` : ""}</span>
        </li>`;
      }
      // No photo of its own: the product's photo or a drawing, from Liquid.
      const photo = PS.has(s.image)
        ? `<img class="ps-callouts__img" src="${PS.esc(PS.sized(s.image, 1400))}" width="1200" height="900" alt="${PS.esc(s.heading)}" loading="lazy">`
        : (PS.live(data)[0] ?? "");
      return `<div class="ps-callouts__inner">
        <div class="ps-callouts__stage ps-surface">${photo}${spots}</div>
        <div class="ps-callouts__copy">
          ${text("p", "ps-callouts__eyebrow", s.eyebrow)}
          ${text("h2", "ps-callouts__heading ps-heading", s.heading)}
          ${text("p", "ps-muted ps-callouts__sub", s.subheading)}
          <ol class="ps-callouts__list" role="list">${items}</ol>${PS.has(s.button_label) && PS.has(s.button_link) ? PS.linked(PS.esc(s.button_label), s.button_link, "ps-callouts__btn") : ""}
        </div>
      </div>`;
    },
    mount(el) {
      const spots = [...el.querySelectorAll("[data-ps-spot]")];
      const items = [...el.querySelectorAll("[data-ps-item]")];
      const hover = window.matchMedia("(hover: hover)");
      const select = (index) => {
        spots.forEach((spot, i) => {
          spot.classList.toggle("is-open", i === index);
          spot.querySelector("[data-ps-dot]").setAttribute("aria-expanded", String(i === index));
        });
        items.forEach((item, i) => item.classList.toggle("is-active", i === index));
      };
      spots.forEach((spot, i) => {
        spot.querySelector("[data-ps-dot]").addEventListener("click", (event) => {
          event.stopPropagation();
          // With a mouse, hovering already opened it: a click keeps it open.
          select(!hover.matches && spot.classList.contains("is-open") ? -1 : i);
        });
        spot.addEventListener("mouseenter", () => hover.matches && select(i));
      });
      items.forEach((item, i) => item.addEventListener("mouseenter", () => select(i)));
      el.addEventListener("keydown", (event) => event.key === "Escape" && select(-1));
      const outside = (event) => {
        if (!el.isConnected) document.removeEventListener("click", outside);
        else if (!el.contains(event.target)) select(-1);
      };
      document.addEventListener("click", outside);
    },
  },
]);
