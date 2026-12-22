/* Scrolling Marquee: an endless band of short lines with icons, images or
   separators. One copy of the items is real (readable, focusable); copies that
   fill the loop are aria-hidden and inert. CSS moves the track by exactly one
   copy's width, so the loop is seamless. Pause button, pause on hover and a
   still, wrapped row under prefers-reduced-motion. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "text-marquee",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const P = {
      check: "M5 12.5l4.5 4.5L19 7.5",
      star: "m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z",
      truck: "M2.5 6.5h11.5v10H2.5zM14 9.5h4l3 3.5v3.5h-7M5.5 18a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0M15.5 18a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0",
      leaf: "M5 19c0-8 5-13 14-14 0 9-5 14-13 14M5 19c3-4 6-6.5 9-8",
      heart: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z",
      sparkle: "M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7z",
      gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1-3-5-4-5-1.5S10.5 7 12 7s5-.5 5-1.5S13 4 12 7",
      shield: "M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6zM8.5 12l2.5 2.5 4.5-5",
      return: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
      globe: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M3 12h18M12 3c2.5 2.6 3.6 5.6 3.6 9s-1.1 6.4-3.6 9c-2.5-2.6-3.6-5.6-3.6-9S9.5 5.6 12 3",
      bolt: "M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z",
    };
    const svg = (d, cls, fill) =>
      `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"${
        fill ? ' fill="currentColor"' : ' fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
      }><path d="${d}"/></svg>`;

    const items = [];
    for (let i = 1; i <= 12; i++) {
      const text = String(s[`text_${i}`] || "").trim();
      const img = s[`image_${i}`];
      if (text || img) items.push({ text, img, icon: P[s[`icon_${i}`]] || PS.isIconUrl(s[`icon_${i}`]) ? s[`icon_${i}`] : "", link: String(s[`link_${i}`] || "").trim() });
    }
    PS.tokens(el, s);
    const size = ["s", "m", "l", "xl"].includes(s.text_size) ? s.text_size : "m";
    el.classList.add("ps-mq", `ps-mq--${size}`, `ps-mq--img-${s.image_shape || "circle"}`);
    if (s.uppercase) el.classList.add("ps-mq--upper");
    if (s.pause_hover !== false) el.classList.add("ps-mq--hover");
    if (s.fade_edges) el.classList.add("ps-mq--fade");
    if (s.borders) el.classList.add("ps-mq--lines");
    if (s.background_color) el.classList.add("ps-mq--band");
    if (!items.length) {
      if (ctx.design || PS.preview) el.innerHTML = `<p class="ps-mq__empty">Add a few short lines (in the ELX - Proven Section app) to start the marquee.</p>`;
      return;
    }
    const set = (k, v) => el.style.setProperty(k, v);
    set("--ps-mq-gap", `${Number(s.gap ?? 28)}px`);
    set("--ps-mq-pad", `${Number(s.band_padding ?? 14)}px`);
    set("--ps-mq-weight", String(s.weight || 500));

    const SEP = {
      dot: '<span class="ps-mq__dot"></span>',
      star: svg(P.star, "ps-mq__sepicon", 1),
      icon: PS.iconImg(s.separator_icon, "ps-mq__sepicon") || svg(P[s.separator_icon] || P.sparkle, "ps-mq__sepicon", !/^(check|truck|leaf|gift|shield|return|globe)$/.test(s.separator_icon)),
      slash: '<span class="ps-mq__slash">/</span>',
      text: `<span class="ps-mq__slash">${esc(s.separator_text ?? "/")}</span>`,
      dash: '<span class="ps-mq__dash"></span>',
    }[s.separator];
    const sep = SEP ? `<li class="ps-mq__sep" aria-hidden="true">${SEP}</li>` : "";
    const outline = (k) => s.text_style === "outline" || (s.text_style === "mixed" && k % 2 === 1);
    const one = (it, k) => {
      const media = it.img
        ? `<img class="ps-mq__img" src="${esc(it.img)}" alt="" width="80" height="80" loading="lazy">`
        : it.icon
          ? PS.iconImg(it.icon, "ps-mq__icon") || svg(P[it.icon], "ps-mq__icon")
          : "";
      const inner = `${media}${it.text ? `<span class="ps-mq__text">${esc(it.text)}</span>` : ""}`;
      return `<li class="ps-mq__item${outline(k) ? " is-outline" : ""}">${
        it.link ? `<a class="ps-mq__link" href="${esc(it.link)}">${inner}</a>` : `<span class="ps-mq__inner">${inner}</span>`
      }</li>${sep}`;
    };
    const group = (list, label) =>
      `<ul class="ps-mq__group" role="list"${label ? ` aria-label="${esc(label)}"` : ""}>${list.map(one).join("")}</ul>`;
    const left = s.direction !== "right";
    const two = String(s.rows) === "2";
    const row = (list, rev, extra, hidden) =>
      `<div class="ps-mq__row${rev ? " ps-mq__row--rev" : ""}${extra}"${hidden ? ' aria-hidden="true" inert' : ""}><div class="ps-mq__track">${group(list, hidden ? "" : "Highlights")}</div></div>`;
    const id = `${el.id}-mq`;

    el.innerHTML = `<div class="ps-mq__band ps-surface" id="${id}">${row(items, !left, "", false)}${
      two ? row(items.slice().reverse(), left, ` ps-mq__row--alt ps-mq__row--${s.row2_style || "outline"}`, true) : ""
    }${
      s.show_pause !== false
        ? `<button type="button" class="ps-mq__pause" aria-controls="${id}" aria-label="Pause scrolling text"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path class="ps-mq__ico-pause" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/><path class="ps-mq__ico-play" d="M8 5.5v13l10.5-6.5z"/></svg></button>`
        : ""
    }</div>`;

    const band = el.firstElementChild;
    const rows = [...el.querySelectorAll(".ps-mq__row")];
    const speed = Math.max(5, Number(s.speed) || 50);
    const still = PS.reducedMotion();
    let used = false;
    const use = () => {
      if (used) return;
      used = true;
      PS.track(data, "interact");
    };

    // Full-bleed band: as wide as the window, without causing sideways scroll.
    const bleed = () => {
      if (!s.full_width || !s.background_color) return;
      band.style.width = band.style.marginLeft = "";
      const r = el.getBoundingClientRect();
      const W = document.documentElement.clientWidth;
      if (r.width >= W - 1 || r.left < 0) return;
      band.style.width = `${W}px`;
      band.style.marginLeft = `${-r.left}px`;
      el.classList.add("is-bleed");
    };

    // Fill each row with enough copies, then move by one copy's width.
    const widths = new WeakMap();
    const fit = () => {
      bleed();
      if (still) {
        el.classList.add("is-static");
        return;
      }
      rows.forEach((r) => {
        const track = r.firstElementChild;
        const first = track.firstElementChild;
        const w = first.getBoundingClientRect().width;
        const vw = r.clientWidth;
        const key = `${Math.round(w)}x${Math.round(vw)}`;
        if (!w || widths.get(r) === key) return;
        widths.set(r, key);
        while (track.children.length > 1) track.lastElementChild.remove();
        const copies = Math.max(1, Math.ceil(vw / w));
        for (let c = 0; c < copies; c++) {
          const copy = first.cloneNode(true);
          copy.setAttribute("aria-hidden", "true");
          copy.setAttribute("inert", "");
          copy.removeAttribute("aria-label");
          copy.querySelectorAll("a").forEach((a) => a.setAttribute("tabindex", "-1"));
          track.appendChild(copy);
        }
        track.style.setProperty("--ps-mq-w", `${w}px`);
        track.style.setProperty("--ps-mq-t", `${(w / speed).toFixed(2)}s`);
      });
      el.classList.add("is-moving");
    };
    let raf = 0;
    const queue = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fit);
    };
    fit();
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(queue);
      ro.observe(el);
      rows.forEach((r) => ro.observe(r.firstElementChild.firstElementChild));
    } else window.addEventListener("resize", queue);
    if (s.full_width) window.addEventListener("resize", queue, { passive: true });

    const pause = el.querySelector(".ps-mq__pause");
    if (pause) {
      if (still) pause.hidden = true;
      pause.addEventListener("click", () => {
        const on = !el.classList.contains("is-paused");
        el.classList.toggle("is-paused", on);
        pause.setAttribute("aria-label", on ? "Play scrolling text" : "Pause scrolling text");
        use();
      });
    }
    band.addEventListener("click", (e) => e.target.closest(".ps-mq__link") && use());
  },
]);
