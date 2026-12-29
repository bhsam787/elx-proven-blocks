/* As seen on logos: a strip of press / TV logos under "As seen in" that
   becomes a slow marquee when the logos don't fit, or a single "As seen on
   TV" badge (optionally only on products with a tag). */
(() => {
  const text = (value) => String(value ?? "").trim();
  const isBadge = (s) => s.layout === "badge";
  const heightOf = (s) => Number(s.logo_height) || 28;
  // Not in ps-core.js, or drawn differently there.
  const ICONS = {
    play: '<rect x="3" y="5" width="18" height="12.5" rx="2"/><path d="M8.5 21h7M10.5 8.8l4 2.45-4 2.45z"/>',
    chat: '<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  };

  /** The badge shows on this product. */
  function badgeOn({ s, ctx }, PS) {
    const tag = text(s.badge_tag).toLowerCase();
    return !!text(s.badge_text) && (!tag || (ctx.product?.tags || []).some((t) => t.toLowerCase() === tag) || PS.preview || !!ctx.design);
  }
  function logosOf(s, PS) {
    const logos = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({ img: text(s[`logo_${n}`]), name: text(s[`name_${n}`]), link: text(s[`link_${n}`]) }))
      .filter((logo) => logo.img || logo.name);
    // Admin preview with nothing added yet: sample wordmarks show the look.
    if (!logos.length && PS.preview) return ["The Daily", "MORNING TV", "Style Weekly", "HOME & CO", "Tech Review"].map((name) => ({ name }));
    return logos;
  }

  (window.PSQ = window.PSQ || []).push([
    "press-logos",
    {
      cls(data, PS) {
        const { s } = data;
        if (isBadge(s)) return `ps-prs${badgeOn(data, PS) ? " ps-prs--badge" : ""}`;
        if (!logosOf(s, PS).length) return "ps-prs";
        // is-wrap: without the marquee, logos that don't fit wrap (mount() takes it off when they all fit).
        return `ps-prs ps-prs--strip${s.background_color ? " ps-prs--bg" : ""}${s.greyscale !== false ? " ps-prs--grey" : ""}${s.marquee === false ? " is-wrap" : ""}`;
      },
      style(data, PS) {
        const { s, ctx } = data;
        const css = PS.style(s);
        if (isBadge(s)) return css + (badgeOn(data, PS) ? "" : "display: none");
        if (!logosOf(s, PS).length) return css + (ctx.design ? "" : "display: none");
        return `${css}--ps-prs-h: ${heightOf(s)}px; --ps-prs-speed: ${Number(s.speed) || 28}s; `;
      },
      html(data, PS) {
        const { s, ctx } = data;
        const esc = PS.esc;
        if (isBadge(s)) {
          if (!badgeOn(data, PS)) return "";
          const drawn = ICONS[s.badge_icon || "play"];
          const icon = drawn
            ? `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawn}</svg>`
            : PS.icon(s.badge_icon);
          return `<p class="ps-prs__badge">${icon}<span>${PS.has(s.badge_link) ? `<a class="ps-link" href="${esc(s.badge_link)}" target="_blank" rel="noopener">${esc(s.badge_text)}</a>` : esc(s.badge_text)}</span></p>`;
        }
        const logos = logosOf(s, PS);
        if (!logos.length) return ctx.design ? '<p class="ps-prs__note">As seen on logos: add your press or TV logos in the app.</p>' : "";
        const item = (logo, index) => {
          const inner = logo.img
            ? `<img src="${esc(PS.sized(logo.img, 480))}" alt="${esc(logo.name)}" width="160" height="${heightOf(s)}" loading="lazy">`
            : `<span class="ps-prs__word ps-prs__word--${index % 5}">${esc(logo.name)}</span>`;
          return `<li class="ps-prs__item">${logo.link ? `<a href="${esc(logo.link)}" target="_blank" rel="noopener">${inner}</a>` : inner}</li>`;
        };
        return `<div class="ps-prs__box">
      ${text(s.eyebrow) ? `<p class="ps-prs__eyebrow">${esc(s.eyebrow)}</p>` : ""}
      <div class="ps-prs__viewport"><ul class="ps-prs__track">${logos.map(item).join("")}</ul></div>
    </div>`;
      },
      mount(el, { s }, PS) {
        const track = el.querySelector(".ps-prs__track");
        if (!track) return;
        const viewport = track.parentNode;
        const logos = [...track.children];
        // Marquee only when the logos don't fit, the setting is on and motion is OK.
        let width = 0;
        const fit = () => {
          if (viewport.clientWidth === width) return;
          width = viewport.clientWidth;
          el.classList.remove("is-marquee", "is-wrap");
          while (track.children.length > logos.length) track.lastChild.remove();
          if (track.scrollWidth <= width + 1) return;
          if (s.marquee === false || PS.reducedMotion()) return el.classList.add("is-wrap");
          track.append(
            ...logos.map((logo) => {
              const copy = logo.cloneNode(true);
              copy.dataset.psCopy = "1";
              copy.setAttribute("aria-hidden", "true");
              copy.querySelectorAll("a").forEach((a) => a.setAttribute("tabindex", "-1"));
              return copy;
            }),
          );
          el.classList.add("is-marquee");
        };
        if (window.ResizeObserver) new ResizeObserver(fit).observe(viewport); // also calls it at once
        else fit();
        // A logo's real width is known once it has loaded: measure again, once per frame. (Not for the copies: they load after every measuring.)
        let frame = 0;
        const again = () => {
          frame = width = 0;
          fit();
        };
        track.addEventListener("load", (event) => (frame ||= event.target.closest("[data-ps-copy]") ? 0 : requestAnimationFrame(again)), true);
      },
    },
  ]);
})();
