/* Before & After Slider: up to 12 photo pairs, dragged apart with a handle
   (pointer events, click to jump, arrow keys, role="slider"). Horizontal mode
   keeps vertical page scroll (touch-action: pan-y); in a swipe row only the
   handle drags on touch screens, so the row still swipes. */
(() => {
const setup = (s) => {
  const pairs = [];
  for (let i = 1; i <= 12; i++) {
    const g = (k) => String(s[`${k}_${i}`] ?? "").trim();
    if (g("before_image") && g("after_image")) pairs.push({ b: g("before_image"), a: g("after_image"), bl: g("before_label"), al: g("after_label"), c: g("caption"), m: g("marker"), ba: g("before_alt"), aa: g("after_alt"), u: g("link"), ul: g("link_label") });
  }
  return {
    pairs,
    vert: s.orientation === "vertical",
    layout: pairs.length > 1 ? s.pairs_layout || "row" : "one",
    start: Math.min(95, Math.max(5, Number(s.start) || 50)),
    hasText: s.text_position !== "hidden" && !!(s.heading || s.text || s.button_label),
  };
};
// A label hides when the handle covers it.
const covered = (k, pos) => (k === "before" ? pos < 18 : pos > 82);

function cls({ s }) {
  const { vert, layout, hasText } = setup(s);
  return `ps-ba ps-ba--${vert ? "v" : "h"} ps-ba--${layout} ps-ba--ar-${s.aspect || "portrait"} ps-ba--k-${s.handle_style || "knob"} ps-ba--l-${s.label_position === "bottom" ? "bottom" : "top"} ps-ba--t-${hasText ? s.text_position || "left" : "hidden"}`;
}

function html({ s, ctx }, PS) {
  const esc = PS.esc;
  const { pairs, vert, start, hasText } = setup(s);
  const n = pairs.length;
  if (!n) return ctx.design || PS.preview ? `<p class="ps-ba__empty">Add a before and an after photo in the ${PS.preview ? "Content tab" : "ELX: Sections, Cart & Bundles app"}.</p>` : "";
  const img = (u, k, alt) => `<img class="ps-ba__img ps-ba__img--${k}" src="${esc(PS.sized(u, 1200))}" alt="${esc(alt)}" width="1000" height="1250" loading="lazy" draggable="false">`;
  const label = (t, k) => (s.labels !== false && t ? `<span class="ps-ba__label ps-ba__label--${k}${covered(k, start) ? " is-off" : ""}" aria-hidden="true">${esc(t)}</span>` : "");
  const arrows = vert ? "M8 9.5 12 5.5l4 4M8 14.5l4 4 4-4" : "M9.5 8 5.5 12l4 4M14.5 8l4 4-4 4";
  const fig = (p, i) => `<figure class="ps-ba__pair"><div class="ps-ba__stage" style="--ps-ba-pos:${start}%">${img(p.a, "after", p.aa || p.al)}<div class="ps-ba__before">${img(p.b, "before", p.ba || p.bl)}</div>${label(
    p.bl,
    "before",
  )}${label(p.al, "after")}<div class="ps-ba__handle" role="slider" tabindex="0" aria-orientation="${vert ? "vertical" : "horizontal"}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(start)}" aria-label="${esc(
    `${p.bl || "Before"} / ${p.al || "After"}${n > 1 ? ` (${i + 1}/${n})` : ""}`,
  )}"><span class="ps-ba__line"></span><span class="ps-ba__knob"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${arrows}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div></div>${
    p.c || p.u ? `<figcaption class="ps-ba__caption"${p.m ? ` data-m="${esc(p.m)}"` : ""}>${PS.linked(esc(p.c), p.c && !p.ul && p.u)}${p.u && (p.ul || !p.c) ? `<a class="ps-ba__more" href="${esc(p.u)}">${esc(p.ul || "See more")}</a>` : ""}</figcaption>` : ""
  }</figure>`;
  const text = hasText
    ? `<div class="ps-ba__intro">${s.heading ? `<h2 class="ps-ba__heading ps-heading">${esc(s.heading)}</h2>` : ""}${s.text ? `<p class="ps-ba__text">${esc(s.text)}</p>` : ""}${
        s.button_label ? `<a class="ps-ba__btn" href="${esc(s.button_url || "#")}">${esc(s.button_label)}</a>` : ""
      }</div>`
    : "";
  return `<div class="ps-ba__wrap ps-surface">${text}<div class="ps-ba__pairs">${pairs.map(fig).join("")}</div></div>`;
}

function mount(el, data, PS) {
  const { s, ctx } = data;
  const { vert, layout, start } = setup(s);
  const hint = s.hint !== false && !ctx.design && !PS.reducedMotion();
  const stages = [...el.querySelectorAll(".ps-ba__stage")];
  if (s.aspect === "original" && stages.length) {
    const first = el.querySelector(".ps-ba__img--after");
    const fit = () => first.naturalWidth && el.style.setProperty("--ps-ba-ar", `${first.naturalWidth} / ${first.naturalHeight}`);
    first.complete ? fit() : first.addEventListener("load", fit, { once: true });
  }

  stages.forEach((stage) => {
    const handle = stage.querySelector(".ps-ba__handle");
    const lb = stage.querySelector(".ps-ba__label--before");
    const la = stage.querySelector(".ps-ba__label--after");
    let pos = start;
    let used = false;
    let anim = 0;
    const set = (v) => {
      pos = Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
      stage.style.setProperty("--ps-ba-pos", `${pos}%`);
      handle.setAttribute("aria-valuenow", Math.round(pos));
      lb?.classList.toggle("is-off", covered("before", pos));
      la?.classList.toggle("is-off", covered("after", pos));
    };
    const use = () => {
      cancelAnimationFrame(anim);
      if (!used) PS.track(data, "interact");
      used = true;
    };
    const isRtl = () => !vert && getComputedStyle(stage).direction === "rtl";
    // Measured once per drag: reading the layout on every move would cost a frame.
    let r, rtl;
    const measure = () => {
      r = stage.getBoundingClientRect();
      rtl = isRtl();
    };
    const at = (e) => {
      const v = vert ? ((e.clientY - r.top) / r.height) * 100 : ((e.clientX - r.left) / r.width) * 100;
      return rtl ? 100 - v : v;
    };
    let drag = null;
    stage.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const onHandle = !!e.target.closest(".ps-ba__handle");
      // Swipe row on a touch screen: only the handle drags (the photo swipes the row).
      if (layout === "row" && e.pointerType !== "mouse" && !onHandle) return;
      e.stopPropagation(); // not a mouse drag of the swipe row (ps-core)
      use();
      measure();
      drag = e.pointerId;
      stage.setPointerCapture?.(e.pointerId);
      stage.classList.add("is-dragging");
      if (!onHandle) set(at(e));
    });
    stage.addEventListener("pointermove", (e) => {
      if (drag !== e.pointerId) return;
      set(at(e));
    });
    const end = (e) => {
      if (drag !== e.pointerId) return;
      drag = null;
      stage.classList.remove("is-dragging");
      handle.focus({ preventScroll: true });
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    // Tap to jump in a swipe row (touch): a click without a drag.
    stage.addEventListener("click", (e) => {
      if (layout === "row" && !e.target.closest(".ps-ba__handle") && !stage.classList.contains("is-dragging")) {
        use();
        measure();
        set(at(e));
      }
    });
    handle.addEventListener("keydown", (e) => {
      const k = e.key;
      let d = { ArrowLeft: -5, ArrowUp: -5, ArrowRight: 5, ArrowDown: 5, PageUp: -10, PageDown: 10 }[k];
      if ((k === "ArrowLeft" || k === "ArrowRight") && isRtl()) d = -d;
      if (k === "Home" || k === "End") d = (k === "Home" ? -1 : 1) * 100;
      if (!d) return;
      e.preventDefault();
      use();
      set(pos + d);
    });

    // A one-time nudge when the pair comes into view.
    if (hint) {
      PS.inView(stage, () => {
        if (used) return;
        const t0 = performance.now();
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / 1400);
          set(start + Math.sin(p * Math.PI * 2) * 9 * (1 - p));
          if (p < 1 && !used) anim = requestAnimationFrame(tick);
        };
        anim = requestAnimationFrame(tick);
      }, { threshold: 0.6 });
    }
  });
}

(window.PSQ = window.PSQ || []).push(["before-after", { cls, html, mount }]);
})();
