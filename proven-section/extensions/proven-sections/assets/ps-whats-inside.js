/* What's in the Box: every included item with picture, quantity and what
   it's for, an optional photo of everything together and a sample preview.
   Per product, the proven.inside metafield wins: a list, or an object by
   option value ({ "7 days": [...], "14 days": [...] }) that follows the
   selected variant. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "whats-inside",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    let meta = ctx.product?.mf?.inside;
    if (typeof meta === "string") {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = null;
      }
    }
    const norm = (m) => ({ name: m.name || m.title || "", qty: m.qty ?? m.quantity ?? "", text: m.text || m.purpose || "", image: m.image || "", mk: m.mk || "" });
    const own = (id) => {
      if (Array.isArray(meta)) return meta;
      if (!meta || typeof meta !== "object") return null;
      const v = PS.variant(ctx, id);
      const keys = v ? [v.title, v.option1, v.option2, v.option3] : [];
      const key = keys.find((k) => k != null && Array.isArray(meta[k]));
      return key != null ? meta[key] : Object.values(meta).find(Array.isArray) || null;
    };
    const fromSettings = Array.from({ length: 12 }, (_, i) => i + 1).map((i) => ({
      name: s[`name_${i}`] || "",
      qty: s[`qty_${i}`] || "",
      text: s[`text_${i}`] || "",
      image: s[`image_${i}`] || "",
      mk: s[`marker_${i}`] || "",
    }));

    PS.tokens(el, s);
    el.classList.add("ps-box", `ps-box--${s.layout === "list" ? "list" : "grid"}`, `ps-box--n-${s.numbering || "lead"}`);
    const IC = {
      box: "m12 3 8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21",
      gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1",
      check: "m5 12.5 4.2 4.2L19 7",
      star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z",
      leaf: "M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15M5 19c3-4 6-6.5 9.5-8.5",
    };
    const BOX =
      PS.iconImg(s.item_icon) ||
      `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${IC[s.item_icon] || IC.box}"/></svg>`;
    const EYE =
      '<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.8 12s3.4-6.5 9.2-6.5 9.2 6.5 9.2 6.5-3.4 6.5-9.2 6.5S2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>';
    const isImage = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(s.sample_url || "");
    let used = false;
    const use = () => {
      if (used || PS.preview || ctx.design) return;
      used = true;
      PS.track(data, "interact");
    };

    const draw = (id) => {
      const items = (own(id) || fromSettings).map(norm).filter((m) => m.name).slice(0, 12);
      if (!items.length) {
        el.innerHTML = "";
        return;
      }
      el.classList.toggle("ps-box--icons", !items.some((m) => m.image));
      const count = items.reduce((sum, m) => sum + (parseInt(m.qty, 10) || 1), 0);
      const sample = s.sample_label && s.sample_url;
      el.innerHTML = `<div class="ps-box__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
<div class="ps-box__head"><h3 class="ps-box__heading ps-heading">${esc(s.heading || "")}</h3>${
        s.count_label ? `<p class="ps-box__count">${PS.fill(s.count_label, { count })}</p>` : ""
      }</div>
${s.hero_image ? `<img class="ps-box__hero" src="${esc(s.hero_image)}" alt="${esc(s.heading || "")}" width="1200" height="675" loading="lazy">` : ""}
<ul class="ps-box__items" role="list">${items
        .map(
          (m) => `<li class="ps-box__item"${m.mk ? ` style="--ps-box-mk:${esc(JSON.stringify(String(m.mk)))}"` : ""}><span class="ps-box__thumb">${
            m.image ? `<img src="${esc(m.image)}" alt="" width="240" height="240" loading="lazy">` : BOX
          }${String(m.qty).trim() ? `<b class="ps-box__qty">${PS.fill(s.qty_format || "{qty}×", { qty: String(m.qty).trim() })}</b>` : ""}</span><span class="ps-box__copy"><b class="ps-box__name">${esc(
            m.name,
          )}</b>${m.text ? `<span class="ps-box__text">${esc(m.text)}</span>` : ""}</span></li>`,
        )
        .join("")}</ul>
${
  sample
    ? isImage
      ? `<button type="button" class="ps-box__sample" aria-haspopup="dialog">${EYE}<span>${esc(s.sample_label)}</span></button>`
      : `<a class="ps-box__sample" href="${esc(s.sample_url)}" target="_blank" rel="noopener">${EYE}<span>${esc(s.sample_label)}</span></a>`
    : ""
}
</div>`;
      const btn = el.querySelector(".ps-box__sample");
      if (!btn) return;
      btn.addEventListener("click", use);
      if (!isImage) return;
      const box = document.createElement("dialog");
      box.className = "ps-box__dialog";
      box.setAttribute("aria-label", s.sample_label);
      box.innerHTML = `<button type="button" class="ps-box__close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><img src="${esc(
        s.sample_url,
      )}" alt="${esc(s.sample_label)}" width="1200" height="1600">`;
      el.firstElementChild.appendChild(box);
      btn.addEventListener("click", () => (box.showModal ? box.showModal() : box.setAttribute("open", "")));
      box.addEventListener("click", (event) => {
        if (event.target === box || event.target.closest(".ps-box__close")) box.close ? box.close() : box.removeAttribute("open");
      });
    };

    draw();
    if (meta && typeof meta === "object" && !Array.isArray(meta)) PS.onVariant((id) => el.isConnected && draw(id));
  },
]);
