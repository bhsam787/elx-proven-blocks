/* Stats Counter: up to 6 numbers with prefix, suffix, label and icon, in a
   row, cards or beside an image. Counts up once when scrolled into view
   (final numbers under reduced motion). Contract: docs/SECTION_CONTRACT.md */
(() => {
  // Icons PS.icon doesn't have (or draws differently).
  const P = {
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.7 0-.9.7-1.6 1.6-1.6h2.1c2.2 0 4.1-1.8 4.1-4.1 0-3.8-3.8-6.9-8.5-6.9Z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="10.5" cy="7.4" r="1.1"/><circle cx="15" cy="7.8" r="1.1"/>',
  };
  /** One of PS.icon's icons without its class and colours: the CSS sets those here. */
  const bare = (icon) => icon.replace(/<svg.*?>/, '<svg viewBox="0 0 24 24" aria-hidden="true">');
  const statsOf = (s) => {
    const stats = [];
    for (let i = 1; i <= 12; i++) {
      const raw = String(s[`number_${i}`] ?? "").trim();
      if (!raw) continue;
      const clean = raw.replace(/[\s,']/g, "");
      const num = /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
      stats.push({
        raw,
        num,
        year: num !== null && /^(1[89]|20)\d\d$/.test(clean),
        dec: num === null ? 0 : (clean.split(".")[1] || "").length,
        pre: String(s[`prefix_${i}`] || ""),
        suf: String(s[`suffix_${i}`] || ""),
        label: String(s[`label_${i}`] || "").trim(),
        icon: s[`icon_${i}`],
        link: s[`link_${i}`],
      });
    }
    return stats;
  };
  /** A stat's number v as text, in the shopper's language (read only when it makes a difference). */
  const fmt = (s, ctx, st, v) => {
    if (st.num === null) return st.raw;
    if (s.grouping === "none") return v === st.num ? st.raw : v.toFixed(st.dec);
    const group = !st.year && Math.abs(st.num) >= 1000;
    try {
      st.nf = st.nf || new Intl.NumberFormat((group || st.dec) && ctx.locale ? ctx.locale : "en", { minimumFractionDigits: st.dec, maximumFractionDigits: st.dec, useGrouping: group });
      return st.nf.format(v);
    } catch {
      return v.toFixed(st.dec).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }
  };

  function html({ s, id, ctx }, PS) {
    const esc = PS.esc;
    const stats = statsOf(s);
    if (!stats.length) return "";
    const img = s.layout === "image" && s.image;
    const link = (st, html) => PS.linked(html, st.link, "ps-link ps-num__a");
    return `<div class="ps-num__wrap ps-surface">${
      img ? `<div class="ps-num__media"><img class="ps-num__img" src="${esc(PS.sized(s.image, 1600))}" alt="${esc(s.image_alt || "")}" width="900" height="900" loading="lazy"></div>` : ""
    }<div class="ps-num__main">${
      s.eyebrow || s.heading || s.subheading
        ? `<div class="ps-num__head">${s.eyebrow ? `<p class="ps-num__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
            s.heading ? `<h2 class="ps-num__heading ps-heading" id="${id}-h">${esc(s.heading)}</h2>` : ""
          }${s.subheading ? `<p class="ps-num__sub">${esc(s.subheading)}</p>` : ""}</div>`
        : ""
    }<ul class="ps-num__list"${s.phone === "slider" ? ` tabindex="0"${s.heading ? ` aria-labelledby="${id}-h"` : ' aria-label="Stats"'}` : ""}>${stats
      .map(
        (st, i) => `<li class="ps-num__stat${stats.length > 6 && i === Math.ceil(stats.length / 2) ? " ps-num__stat--r2" : ""}">${
          st.icon && st.icon !== "none"
            ? `<span class="ps-num__icon">${PS.iconImg(st.icon, "ps-num__img") || (P[st.icon] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${P[st.icon]}</svg>` : bare(PS.icon(st.icon)))}</span>`
            : ""
        }<p class="ps-num__value">${link(st.label ? {} : st, `<span class="ps-visually-hidden">${esc(st.pre + fmt(s, ctx, st, st.num) + st.suf)}</span><span aria-hidden="true">${
          st.pre ? `<span class="ps-num__affix">${esc(st.pre)}</span>` : ""
        }<span class="ps-num__digits">${esc(fmt(s, ctx, st, st.num))}</span>${st.suf ? `<span class="ps-num__affix">${esc(st.suf)}</span>` : ""}</span>`)}</p>${
          st.label ? `<p class="ps-num__label">${link(st, esc(st.label))}</p>` : ""
        }</li>`,
      )
      .join("")}</ul>${PS.has(s.button_label) && PS.has(s.button_link) ? `<a class="ps-num__btn" href="${esc(s.button_link)}">${esc(s.button_label)}</a>` : ""}</div></div>`;
  }

  // Count up once, when the numbers come on screen; numbers already read stay. Widths are reserved so nothing jumps.
  function mount(el, { s, ctx }, PS) {
    const list = el.querySelector(".ps-num__list");
    if (!list || !s.count_up || PS.reducedMotion()) return;
    const digits = list.querySelectorAll(".ps-num__digits");
    const counting = statsOf(s).map((st, i) => st.num && !st.year && [st, digits[i]]).filter(Boolean);
    if (!counting.length) return;
    const ms = Math.min(4, Math.max(0.5, Number(s.duration) || 2)) * 1000;
    const count = () => {
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - p, 3);
        counting.forEach(([st, node]) => (node.textContent = fmt(s, ctx, st, p < 1 ? st.num * e : st.num)));
        if (p < 1) requestAnimationFrame(tick);
        else counting.forEach(([, node]) => (node.style.minWidth = ""));
      };
      requestAnimationFrame(tick);
    };
    const arm = () => {
      PS.inView(list, count, { threshold: 0.4 });
      const widths = counting.map(([, node]) => node.getBoundingClientRect().width);
      counting.forEach(([st, node], i) => {
        node.style.minWidth = `${widths[i]}px`;
        node.textContent = fmt(s, ctx, st, 0);
      });
    };
    if (PS.preview) return arm();
    let first = true;
    PS.onScreen(list, (yes) => {
      if (first && !yes) arm();
      first = false;
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "stats-counter",
    {
      cls({ s }) {
        const n = statsOf(s).length;
        if (!n) return "";
        const layout = s.layout === "cards" || (s.layout === "image" && s.image) ? s.layout : "row";
        return `ps-num ps-num--${layout} ps-num--${s.align === "left" ? "left" : "center"} ps-num--ph-${["slider", "stack"].includes(s.phone) ? s.phone : "wrap"} ps-num--m${n === 4 ? 2 : Math.min(n, 3)}${
          s.dividers ? " ps-num--div" : ""
        }${s.image_position === "right" ? " ps-num--img-right" : ""}`;
      },
      style({ s }, PS) {
        const n = statsOf(s).length;
        return `${PS.style(s)}--ps-num-size: ${Number(s.number_size) || 48}px; --ps-num-n: ${n > 6 ? Math.ceil(n / 2) : n}; --ps-num-m: ${n === 4 ? 2 : Math.min(n, 3)}; `;
      },
      attrs: ({ s }) => (statsOf(s).length ? null : { style: null }),
      html,
      mount,
    },
  ]);
})();
