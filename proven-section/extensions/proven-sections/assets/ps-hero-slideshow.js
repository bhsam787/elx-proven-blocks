/* Hero Slideshow: up to 12 slides. Slide mode = native scroll-snap track; fade
   mode stacks slides. Autoplay is opt-in, never on phones or reduced motion,
   pauses on hover/focus/off-screen, stops after any manual use. */
(window.PSQ = window.PSQ || []).push(["hero-slideshow", (el, data, PS) => {
  const { s, ctx } = data;
  const esc = PS.esc;
  const slides = [];
  for (let i = 1; i <= 12; i++) {
    const g = (k) => String(s[`${k}_${i}`] ?? "").trim();
    if (g("image") || g("video") || g("heading") || g("text"))
      slides.push({ img: g("image"), mob: g("image_mobile"), vid: g("video"), alt: g("alt"), eye: g("eyebrow"), h: g("heading"), hm: g("heading_mobile"), t: g("text"), tm: g("text_mobile"),
        b1: g("button_label"), u1: g("button_url"), b2: g("button2_label"), u2: g("button2_url"),
        pos: g("position") || "middle-left", f: g("focus") || "center", c: g("text_color") || s.text_color, ov: Math.min(90, Math.max(0, Number(s[`overlay_${i}`]) || 0)) });
  }
  PS.tokens(el, s);
  const fade = s.transition === "fade";
  const n = slides.length;
  const arrows = n > 1 && s.arrows !== false;
  el.classList.add("ps-hs", `ps-hs--h-${s.height || "medium"}`, `ps-hs--p-${s.phone_height || "story"}`, `ps-hs--${fade ? "fade" : "slide"}`,
    `ps-hs--box-${s.content_box || "none"}`, `ps-hs--hs-${s.heading_size || "large"}`, `ps-hs--btn-${s.button_style || "accent"}`, `ps-hs--m-${s.phone_position || "top"}`);
  if (arrows) el.classList.add("ps-hs--arrows");
  if (!n) {
    if (ctx.design || PS.preview) el.innerHTML = `<p class="ps-hs__empty">Add a slide with a photo and a headline in the ELX - Proven Section app.</p>`;
    return;
  }
  const rm = PS.reducedMotion();
  const cdn = (u) => /cdn\.shopify|\/cdn\/shop\//.test(u);
  const src = (u, w) => esc(cdn(u) ? `${u}${u.includes("?") ? "&" : "?"}width=${w}` : u.replace(/ /g, "%20"));
  const set = (u, ws) => (cdn(u) ? ws.map((w) => `${src(u, w)} ${w}w`).join(", ") : src(u));
  // Light text gets a dark shade, dark text a light one.
  const light = (c) => (c = /^#?(..)(..)(..)/.exec(c || "")) ? 0.3 * parseInt(c[1], 16) + 0.59 * parseInt(c[2], 16) + 0.11 * parseInt(c[3], 16) > 150 : 1;
  const svg = (d, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}/></svg>`;
  const PAUSE = svg("M8 5h3v14H8zM13 5h3v14h-3z", 1);
  const PLAY = svg("M8 5.5v13l11-6.5z", 1);
  const id = `${el.id}-hs`;
  const hasVideo = !rm && slides.some((x) => x.vid);
  // Optional phone-only copy: both spans are printed, CSS shows one per screen size.
  const ph = (d, m) => (m ? `<span class="ps-pd">${esc(d)}</span><span class="ps-pm">${esc(m)}</span>` : esc(d));
  const btn = (label, url, k) => (label ? `<a class="ps-hs__btn ps-hs__btn--${k}" href="${esc(url || "#")}">${esc(label)}</a>` : "");
  const arrow = (k, d, label) => `<button type="button" class="ps-hs__arrow ps-hs__arrow--${k}" aria-controls="${id}" aria-label="${label}">${svg(d)}</button>`;

  const A = { left: "start", top: "start", right: "end", bottom: "end" };
  const slideHtml = (x, i) => {
    const [y, h] = x.pos.split("-");
    const media = x.img
      ? `<picture class="ps-hs__picture">${x.mob ? `<source media="(max-width: 749px)" srcset="${set(x.mob, [450, 750, 1100])}" width="900" height="1200">` : ""}<img class="ps-hs__img" src="${src(x.img, 1500)}"${
          cdn(x.img) ? ` srcset="${set(x.img, [750, 1100, 1500, 2000, 2600])}" sizes="100vw"` : ""
        } alt="${esc(x.alt)}" width="1600" height="900" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></picture>`
      : "";
    const video = x.vid && !rm ? `<video class="ps-hs__video" muted loop playsinline preload="${i ? "none" : "metadata"}"${x.img ? ` poster="${src(x.img, 1500)}"` : ""} src="${esc(x.vid)}" aria-hidden="true"></video>` : "";
    const whole = !x.b1 && x.u1; // no button text: the whole slide is the link
    const link = (inner) => `<a class="ps-hs__whole" href="${esc(x.u1)}">${inner}</a>`;
    const copy = x.eye || x.h || x.t || x.b1 || x.b2
      ? `<div class="ps-hs__content">${x.eye ? `<p class="ps-hs__eyebrow">${esc(x.eye)}</p>` : ""}${x.h ? `<h2 class="ps-hs__heading ps-heading">${whole ? link(ph(x.h, x.hm)) : ph(x.h, x.hm)}</h2>` : ""}${
          x.t ? `<p class="ps-hs__text">${ph(x.t, x.tm)}</p>` : ""
        }${x.b1 || x.b2 ? `<div class="ps-hs__actions">${btn(x.b1, x.u1, "primary")}${btn(x.b2, x.u2, "secondary")}</div>` : ""}</div>`
      : whole ? link(`<span class="ps-visually-hidden">${esc(x.alt || s.label || "")}</span>`) : "";
    const X = A[h] || "center";
    return `<div class="ps-hs__slide${x.img || video ? "" : ` ps-hs__slide--plain${light(x.c) ? " ps-hs__slide--deep" : ""}`}" role="group" aria-roledescription="slide" aria-label="${esc((s.counter_text || "{n} / {total}").replace("{n}", i + 1).replace("{total}", n))}" data-h="${h}" style="--ps-hs-f:${esc(x.f)};--ps-hs-ink:${esc(
      x.c || "#fff",
    )};--ps-hs-sc:${light(x.c) ? "0,0,0" : "255,255,255"};--ps-hs-o:${x.ov / 100};--ps-hs-x:${X};--ps-hs-ta:${X};--ps-hs-y:${A[y] || "center"}"><div class="ps-hs__media">${media}${video}<span class="ps-hs__shade"></span></div>${copy}</div>`;
  };

  const controls = n > 1 || hasVideo
    ? `<div class="ps-hs__controls">${arrows ? arrow("prev", "M14.5 6 8.5 12l6 6", "Previous slide") : ""}${
        n > 1 && s.dots !== false
          ? `<div class="ps-hs__dots">${slides.map((x, i) => `<button type="button" class="ps-hs__dot" aria-controls="${id}" aria-label="Slide ${i + 1} of ${n}${x.h ? `: ${esc(x.h)}` : ""}" data-go="${i}"></button>`).join("")}</div>`
          : ""
      }<button type="button" class="ps-hs__play" hidden aria-label="Pause">${PAUSE}</button>${arrows ? arrow("next", "m9.5 6 6 6-6 6", "Next slide") : ""}</div>`
    : "";
  el.innerHTML = `<div class="ps-hs__frame" role="region" aria-roledescription="carousel" aria-label="${esc(s.label || "Slideshow")}"><div class="ps-hs__track" id="${id}" aria-live="polite" tabindex="-1">${slides
    .map(slideHtml)
    .join("")}</div>${controls}</div>`;

  const $ = (q) => el.querySelector(q);
  const frame = $(".ps-hs__frame");
  const track = $(".ps-hs__track");
  const items = [...track.children];
  const dots = [...el.querySelectorAll(".ps-hs__dot")];
  const play = $(".ps-hs__play");
  const on = (t, e, f, o) => t.addEventListener(e, f, o);
  let cur = -1;
  let paused = false; // pause button: rotation and videos

  if (s.height === "auto" && slides[0].img) {
    const img = $(".ps-hs__img");
    const fit = () => img.naturalWidth && el.style.setProperty("--ps-hs-ar", `${img.naturalWidth} / ${img.naturalHeight}`);
    img.complete ? fit() : on(img, "load", fit);
  }

  const rtl = () => getComputedStyle(track).direction === "rtl";
  const videos = () => items.forEach((it, k) => {
    const v = it.querySelector("video");
    if (v) k === cur && !paused ? v.play().catch(() => {}) : v.pause();
  });
  const show = (i) => {
    if (i === cur) return;
    cur = i;
    items.forEach((it, k) => {
      it.classList.toggle("is-active", k === i);
      it.inert = k !== i;
    });
    dots.forEach((d, k) => (k === i ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
    videos();
    restart();
  };
  const go = (i, user) => {
    i = (i + n) % n;
    if (user) stop();
    if (!fade) track.scrollTo({ left: (rtl() ? -1 : 1) * i * track.clientWidth, behavior: rm ? "auto" : "smooth" });
    show(i);
  };
  const step = (d) => go(cur + (rtl() ? -d : d), true);
  if (!fade) {
    let t;
    on(track, "scroll", () => {
      clearTimeout(t);
      // Settling on another slide than ours means the shopper swiped or dragged.
      t = setTimeout(() => {
        const i = Math.round(Math.abs(track.scrollLeft) / (track.clientWidth || 1));
        if (i !== cur) stop(), show(i);
      }, 60);
    }, { passive: true });
  } else {
    let x0 = null;
    on(track, "pointerdown", (e) => (x0 = e.clientX));
    on(track, "pointerup", (e) => {
      const dx = x0 === null ? 0 : e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
    });
  }
  $(".ps-hs__arrow--prev")?.addEventListener("click", () => step(-1));
  $(".ps-hs__arrow--next")?.addEventListener("click", () => step(1));
  dots.forEach((d) => on(d, "click", () => go(Number(d.dataset.go), true)));
  on(frame, "keydown", (e) => {
    if (n < 2 || !/^Arrow(Left|Right)$/.test(e.key)) return;
    e.preventDefault();
    step(e.key === "ArrowRight" ? 1 : -1);
    (dots[cur] || track).focus({ preventScroll: true });
  });
  on(el, "click", (e) => e.target.closest("a,button") && PS.track(data, "interact"));

  // Autoplay (opt-in): never on phones, touch-first screens or reduced motion.
  const auto = s.autoplay === true && n > 1 && !rm && !window.matchMedia?.("(max-width: 749px), (hover: none)").matches;
  const ms = Math.min(10, Math.max(3, Number(s.speed) || 6)) * 1000;
  el.style.setProperty("--ps-hs-speed", `${ms}ms`);
  let timer = 0;
  let stopped = !auto;
  const holds = new Set(); // hover, focus, off-screen, hidden tab
  function restart() {
    clearTimeout(timer);
    el.classList.remove("is-running");
    if (stopped || paused || holds.size) return;
    void el.offsetWidth;
    el.classList.add("is-running");
    timer = setTimeout(() => go(cur + 1), ms);
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    restart();
    if (!hasVideo) play.hidden = true;
  }
  const hold = (k, yes) => {
    yes ? holds.add(k) : holds.delete(k);
    restart();
  };
  if (auto || hasVideo) {
    play.hidden = false;
    on(play, "click", () => {
      paused = !paused;
      play.innerHTML = paused ? PLAY : PAUSE;
      play.setAttribute("aria-label", paused ? "Play" : "Pause");
      videos();
      restart();
    });
  }
  if (auto) {
    track.setAttribute("aria-live", "off");
    on(frame, "mouseenter", () => hold("hover", 1));
    on(frame, "mouseleave", () => hold("hover", 0));
    on(frame, "focusin", () => hold("focus", 1));
    on(frame, "focusout", (e) => !frame.contains(e.relatedTarget) && hold("focus", 0));
    on(document, "visibilitychange", () => hold("tab", document.hidden));
    if (window.IntersectionObserver) {
      holds.add("view");
      new IntersectionObserver((es) => es.forEach((e) => hold("view", !e.isIntersecting)), { threshold: 0.4 }).observe(el);
    }
  }
  show(0);
}]);
