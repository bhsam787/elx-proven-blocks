/* Stats Counter: up to 6 numbers with prefix, suffix, label and icon, in a
   row, cards or beside an image. Counts up once when scrolled into view
   (final numbers under reduced motion). Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "stats-counter",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const lang = document.documentElement.lang || ctx.locale || undefined;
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
      });
    }
    if (!stats.length) return;
    PS.tokens(el, s);

    const fmt = (st, v) => {
      if (st.num === null) return st.raw;
      if (s.grouping === "none") return v === st.num ? st.raw : v.toFixed(st.dec);
      try {
        return new Intl.NumberFormat(lang, { minimumFractionDigits: st.dec, maximumFractionDigits: st.dec, useGrouping: !st.year }).format(v);
      } catch {
        return v.toFixed(st.dec).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      }
    };
    const P = {
      users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.3" r="2.6"/><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2"/>',
      box: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
      truck: '<path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      leaf: '<path d="M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
      globe: '<circle cx="12" cy="12" r="8.7"/><path d="M3.3 12h17.4M12 3.3c2.4 2.5 3.5 5.4 3.5 8.7s-1.1 6.2-3.5 8.7c-2.4-2.5-3.5-5.4-3.5-8.7s1.1-6.2 3.5-8.7Z"/>',
      award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      return: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
      calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.7 0-.9.7-1.6 1.6-1.6h2.1c2.2 0 4.1-1.8 4.1-4.1 0-3.8-3.8-6.9-8.5-6.9Z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="10.5" cy="7.4" r="1.1"/><circle cx="15" cy="7.8" r="1.1"/>',
      ruler: '<rect x="2.8" y="8" width="18.4" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4.2M13.5 8v3M17 8v4.2"/>',
      chat: '<path d="M20 12.2c0 4-3.6 7.3-8 7.3-1.2 0-2.3-.2-3.3-.6L4 20l1.2-3.8A7 7 0 0 1 4 12.2C4 8.2 7.6 5 12 5s8 3.2 8 7.2Z"/>',
    };

    const layout = ["cards", "image"].includes(s.layout) ? s.layout : "row";
    const img = layout === "image" && s.image;
    el.classList.add(
      "ps-num",
      `ps-num--${img ? "image" : layout === "image" ? "row" : layout}`,
      `ps-num--${s.align === "left" ? "left" : "center"}`,
      `ps-num--ph-${["slider", "stack"].includes(s.phone) ? s.phone : "wrap"}`,
    );
    if (s.dividers) el.classList.add("ps-num--div");
    if (s.image_position === "right") el.classList.add("ps-num--img-right");
    el.style.setProperty("--ps-num-size", `${Number(s.number_size) || 48}px`);
    el.style.setProperty("--ps-num-n", stats.length > 6 ? Math.ceil(stats.length / 2) : stats.length);
    const m = stats.length === 4 ? 2 : Math.min(stats.length, 3);
    el.style.setProperty("--ps-num-m", m);
    el.classList.add(`ps-num--m${m}`);

    const id = el.id || `ps-num-${data.block}`;
    el.innerHTML = `<div class="ps-num__wrap ps-surface">${
      img ? `<div class="ps-num__media"><img class="ps-num__img" src="${esc(s.image)}" alt="${esc(s.image_alt || "")}" width="900" height="900" loading="lazy"></div>` : ""
    }<div class="ps-num__main">${
      s.eyebrow || s.heading || s.subheading
        ? `<div class="ps-num__head">${s.eyebrow ? `<p class="ps-num__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
            s.heading ? `<h2 class="ps-num__heading ps-heading" id="${id}-h">${esc(s.heading)}</h2>` : ""
          }${s.subheading ? `<p class="ps-num__sub">${esc(s.subheading)}</p>` : ""}</div>`
        : ""
    }<ul class="ps-num__list"${s.phone === "slider" ? ` tabindex="0"${s.heading ? ` aria-labelledby="${id}-h"` : ' aria-label="Stats"'}` : ""}>${stats
      .map(
        (st, i) => `<li class="ps-num__stat${stats.length > 6 && i === Math.ceil(stats.length / 2) ? " ps-num__stat--r2" : ""}">${
          P[st.icon] || PS.isIconUrl(st.icon) ? `<span class="ps-num__icon">${PS.iconImg(st.icon, "ps-num__img") || `<svg viewBox="0 0 24 24" aria-hidden="true">${P[st.icon]}</svg>`}</span>` : ""
        }<p class="ps-num__value"><span class="ps-visually-hidden">${esc(st.pre + fmt(st, st.num) + st.suf)}</span><span aria-hidden="true">${
          st.pre ? `<span class="ps-num__affix">${esc(st.pre)}</span>` : ""
        }<span class="ps-num__digits">${esc(fmt(st, st.num))}</span>${st.suf ? `<span class="ps-num__affix">${esc(st.suf)}</span>` : ""}</span></p>${
          st.label ? `<p class="ps-num__label">${esc(st.label)}</p>` : ""
        }</li>`,
      )
      .join("")}</ul></div></div>`;

    // Count up once, when the numbers are on screen. Widths are reserved so nothing jumps.
    const digits = [...el.querySelectorAll(".ps-num__digits")];
    if (!s.count_up || PS.reducedMotion()) return;
    const counting = stats.map((st, i) => st.num && !st.year && [st, digits[i]]).filter(Boolean);
    if (!counting.length) return;
    counting.forEach(([st, node]) => {
      node.style.minWidth = `${fmt(st, st.num).length}ch`;
      node.textContent = fmt(st, 0);
    });
    const ms = Math.min(4, Math.max(0.5, Number(s.duration) || 2)) * 1000;
    PS.inView(
      el.querySelector(".ps-num__list"),
      () => {
        const t0 = performance.now();
        const tick = (now) => {
          const p = Math.min(1, (now - t0) / ms);
          const e = 1 - Math.pow(1 - p, 3);
          counting.forEach(([st, node]) => (node.textContent = fmt(st, p < 1 ? st.num * e : st.num)));
          if (p < 1) requestAnimationFrame(tick);
          else counting.forEach(([, node]) => (node.style.minWidth = ""));
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
  },
]);
