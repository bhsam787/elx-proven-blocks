/* Why it's loved: up to 12 reasons with a photo or icon. "Fold on phones": the section is a
   <details> that starts closed on phones and is always open, not foldable, on wider screens. */
(window.PSQ = window.PSQ || []).push([
  "why-loved",
  {
    cls: ({ s }) =>
      `ps-why ps-why--${s.layout} ps-why--${s.ratio} ps-why--${s.align} ps-why--${s.look || "classic"} ps-why--n-${s.numbering}${s.show_border ? " ps-why--bordered" : ""}`,
    html({ s }, PS) {
      const text = (tag, cls, value) => (PS.has(value) ? `<${tag} class="${cls}">${value}</${tag}>` : "");
      // Merchants may type HTML in the texts: printed as it is.
      const head = text("p", "ps-why__eyebrow", s.eyebrow) + text("h2", "ps-why__heading ps-heading", s.heading) + text("p", "ps-why__sub ps-muted", s.subheading);
      let items = "";
      for (let i = 1; i <= 12; i++) {
        const title = s[`title_${i}`], photo = s[`image_${i}`], marker = s[`marker_${i}`], link = s[`link_${i}`];
        if (!PS.has(title)) continue;
        items += `<li class="ps-why__item${PS.has(photo) ? "" : " ps-why__item--icon"}"${PS.has(marker) ? ` data-n="${PS.esc(marker)}"` : ""}>
          <div class="ps-why__media">${PS.has(photo) ? `<img src="${PS.esc(PS.sized(photo, 1200))}" width="800" height="600" alt="" loading="lazy">` : PS.icon(s[`icon_${i}`])}</div>
          <div class="ps-why__copy">
            <h3 class="ps-why__title ps-heading">${PS.has(link) ? `<a class="ps-why__a" href="${PS.esc(link)}">${title}</a>` : title}</h3>
            ${text("p", "ps-why__text ps-muted", s[`text_${i}`])}
          </div>
        </li>`;
      }
      const list = `<ul class="ps-why__items">${items}</ul>`;
      if (s.collapse_mobile)
        return `<div class="ps-why__box ps-surface"><details class="ps-why__fold" data-ps-why open>
          <summary class="ps-why__head"><div>${head}</div><span class="ps-why__chev" aria-hidden="true"></span></summary>${list}</details></div>`;
      return `<div class="ps-why__box ps-surface">${head && `<div class="ps-why__head">${head}</div>`}${list}</div>`;
    },
    mount(el) {
      const fold = el.querySelector("[data-ps-why]");
      if (!fold) return;
      const phone = window.matchMedia("(max-width: 749px)");
      const summary = fold.querySelector("summary");
      const fit = () => {
        fold.open = !phone.matches;
        // Not a control on wide screens: keep it out of the tab order.
        if (phone.matches) summary.removeAttribute("tabindex");
        else summary.tabIndex = -1;
      };
      summary.addEventListener("click", (event) => !phone.matches && event.preventDefault());
      phone.addEventListener("change", fit);
      fit();
    },
  },
]);
