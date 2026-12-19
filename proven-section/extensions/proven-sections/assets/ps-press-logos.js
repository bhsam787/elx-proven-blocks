/* As seen on logos: a strip of press / TV logos under "As seen in" that
   becomes a slow marquee when the logos don't fit, or a single "As seen on
   TV" badge (optionally only on products with a tag). */
(window.PSQ = window.PSQ || []).push([
  "press-logos",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const text = (value) => String(value ?? "").trim();
    PS.tokens(el, s);
    el.classList.add("ps-prs");
    const hide = () => (el.style.display = "none");

    if (s.layout === "badge") {
      const tag = text(s.badge_tag).toLowerCase();
      const tags = (ctx.product?.tags || []).map((t) => t.toLowerCase());
      if (!text(s.badge_text) || (tag && !tags.includes(tag) && !PS.preview && !ctx.design)) return hide();
      const ICONS = {
        play: '<rect x="3" y="5" width="18" height="12.5" rx="2"/><path d="M8.5 21h7M10.5 8.8l4 2.45-4 2.45z"/>',
        award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
        star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
        chat: '<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
      };
      el.classList.add("ps-prs--badge");
      el.innerHTML = `<p class="ps-prs__badge">${(PS.iconImg && PS.iconImg(s.badge_icon)) || `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[s.badge_icon] || ICONS.play}</svg>`}<span>${esc(s.badge_text)}</span></p>`;
      return;
    }

    let logos = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({ img: text(s[`logo_${n}`]), name: text(s[`name_${n}`]), link: text(s[`link_${n}`]) }))
      .filter((logo) => logo.img || logo.name);
    // Admin preview with nothing added yet: sample wordmarks show the look.
    if (!logos.length && PS.preview) logos = ["The Daily", "MORNING TV", "Style Weekly", "HOME & CO", "Tech Review"].map((name) => ({ name }));
    if (!logos.length) {
      if (ctx.design) el.innerHTML = '<p class="ps-prs__note">As seen on logos: add your press or TV logos in the app.</p>';
      else hide();
      return;
    }
    el.classList.add("ps-prs--strip");
    if (s.background_color) el.classList.add("ps-prs--bg");
    if (s.greyscale !== false) el.classList.add("ps-prs--grey");
    el.style.setProperty("--ps-prs-h", `${Number(s.logo_height) || 28}px`);
    el.style.setProperty("--ps-prs-speed", `${Number(s.speed) || 28}s`);
    const item = (logo, index) => {
      const inner = logo.img
        ? `<img src="${esc(logo.img)}" alt="${esc(logo.name)}" width="160" height="${Number(s.logo_height) || 28}" loading="lazy">`
        : `<span class="ps-prs__word ps-prs__word--${index % 5}">${esc(logo.name)}</span>`;
      return `<li class="ps-prs__item">${logo.link ? `<a href="${esc(logo.link)}" target="_blank" rel="noopener">${inner}</a>` : inner}</li>`;
    };
    const list = logos.map(item).join("");
    el.innerHTML = `<div class="ps-prs__box">
      ${text(s.eyebrow) ? `<p class="ps-prs__eyebrow">${esc(s.eyebrow)}</p>` : ""}
      <div class="ps-prs__viewport"><ul class="ps-prs__track">${list}</ul></div>
    </div>`;
    const viewport = el.querySelector(".ps-prs__viewport");
    const track = el.querySelector(".ps-prs__track");
    el.addEventListener("click", (event) => event.target.closest("a") && PS.track(data, "interact"));

    // Marquee only when the logos don't fit, the setting is on and motion is OK.
    let width = 0;
    const fit = () => {
      if (viewport.clientWidth === width) return;
      width = viewport.clientWidth;
      el.classList.remove("is-marquee", "is-wrap");
      track.querySelectorAll("[data-ps-copy]").forEach((node) => node.remove());
      if (track.scrollWidth <= viewport.clientWidth + 1) return;
      if (s.marquee === false || PS.reducedMotion()) return el.classList.add("is-wrap");
      const copy = document.createElement("template");
      copy.innerHTML = list;
      [...copy.content.children].forEach((node) => {
        node.dataset.psCopy = "1";
        node.setAttribute("aria-hidden", "true");
        node.querySelectorAll("a").forEach((a) => a.setAttribute("tabindex", "-1"));
        track.appendChild(node);
      });
      el.classList.add("is-marquee");
    };
    fit();
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(viewport);
    track.addEventListener("load", () => ((width = 0), fit()), true);
  },
]);
