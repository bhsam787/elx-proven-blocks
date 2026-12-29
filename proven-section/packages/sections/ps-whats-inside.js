/* What's in the Box: every included item with picture, quantity and what
   it's for, an optional photo of everything together and a sample preview.
   Contract: docs/SECTION_CONTRACT.md */
(() => {
  const itemsOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((i) => ({
        name: s[`name_${i}`] || "",
        qty: s[`qty_${i}`] || "",
        text: s[`text_${i}`] || "",
        image: s[`image_${i}`] || "",
        mk: s[`marker_${i}`] || "",
        icon: s[`icon_${i}`],
        link: s[`link_${i}`],
      }))
      .filter((m) => m.name);
  const IC = {
    box: "m12 3 8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21",
    gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1",
    check: "m5 12.5 4.2 4.2L19 7",
    star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z",
    leaf: "M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15M5 19c3-4 6-6.5 9.5-8.5",
  };
  function html({ s }, PS) {
    const esc = PS.esc;
    const items = itemsOf(s);
    if (!items.length) return "";
    const icon = (name) => PS.iconImg(name) || PS.icon("check").replace(/ d=".*?"/, ` d="${IC[name] || IC.box}"`);
    const EYE = PS.icon("eye");
    const isImage = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(s.sample_url || "");
    const count = items.reduce((sum, m) => sum + (parseInt(m.qty, 10) || 1), 0);
    const sample = s.sample_label && s.sample_url;
    return `<div class="ps-box__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
<div class="ps-box__head"><h3 class="ps-box__heading ps-heading">${esc(s.heading || "")}</h3>${
      s.count_label ? `<p class="ps-box__count">${PS.fill(s.count_label, { count })}</p>` : ""
    }</div>
${s.hero_image ? `<img class="ps-box__hero" src="${esc(PS.sized(s.hero_image, 1800))}" alt="${esc(s.heading || "")}" width="1200" height="675" loading="lazy">` : ""}
<ul class="ps-box__items" role="list">${items
      .map(
        (m) => `<li class="ps-box__item"${m.mk ? ` style="--ps-box-mk:${esc(JSON.stringify(String(m.mk)))}"` : ""}><span class="ps-box__thumb">${
          m.image ? `<img src="${esc(PS.sized(m.image, 800))}" alt="" width="240" height="240" loading="lazy">` : icon(m.icon && m.icon !== "auto" ? m.icon : s.item_icon)
        }${String(m.qty).trim() ? `<b class="ps-box__qty">${PS.fill(s.qty_format || "{qty}×", { qty: String(m.qty).trim() })}</b>` : ""}</span><span class="ps-box__copy"><b class="ps-box__name">${PS.linked(esc(m.name), m.link, "ps-link ps-box__a")}</b>${m.text ? `<span class="ps-box__text">${esc(m.text)}</span>` : ""}</span></li>`,
      )
      .join("")}</ul>
${
sample
  ? isImage
    ? `<button type="button" class="ps-box__sample" aria-haspopup="dialog">${EYE}<span>${esc(s.sample_label)}</span></button>`
    : `<a class="ps-box__sample" href="${esc(s.sample_url)}" target="_blank" rel="noopener">${EYE}<span>${esc(s.sample_label)}</span></a>`
  : ""
}
${
      sample && isImage
        ? `<dialog class="ps-box__dialog" aria-label="${esc(s.sample_label)}"><button type="button" class="ps-box__close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><img src="${esc(
            s.sample_url,
          )}" alt="${esc(s.sample_label)}" width="1200" height="1600" loading="lazy"></dialog>`
        : ""
    }</div>`;
  }

  function mount(el, data, PS) {
    const btn = el.querySelector(".ps-box__sample");
    const box = el.querySelector("dialog");
    btn?.addEventListener("click", () => {
      box?.showModal();
      PS.track(data, "interact");
    });
    box?.addEventListener("click", (event) => (event.target === box || event.target.closest("button")) && box.close());
  }

  (window.PSQ = window.PSQ || []).push([
    "whats-inside",
    {
      interact: false, // the sample button only, see mount()
      cls({ s }) {
        const items = itemsOf(s);
        return `ps-box ps-box--${s.layout === "list" ? "list" : "grid"} ps-box--n-${s.numbering || "lead"}${items.length && !items.some((m) => m.image) ? " ps-box--icons" : ""}`;
      },
      html,
      mount,
    },
  ]);
})();
