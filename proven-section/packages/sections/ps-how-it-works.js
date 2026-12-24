/* How It Works: 3-12 steps as a row joined by a line, a vertical timeline or
   cards; number, icon or photo markers; optional image or video beside and a
   button. Contract: docs/SECTION_CONTRACT.md */
(() => {
  // Icons PS.icon doesn't have (or draws differently).
  const P = {
    bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
    sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
    home: '<path d="m3.5 11 8.5-7 8.5 7"/><path d="M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    refresh: '<path d="M19.5 8.5A8 8 0 0 0 5 7.5M4.5 15.5A8 8 0 0 0 19 16.5"/><path d="M19.5 4v4.5H15M4.5 20v-4.5H9"/>',
    pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  /** One of PS.icon's icons without its class and colours: the CSS sets those here. */
  const bare = (icon) => icon.replace(/<svg.*?>/, '<svg viewBox="0 0 24 24" aria-hidden="true">');
  const trim = (value) => String(value || "").trim();
  const stepsOf = (s) => {
    const steps = [];
    for (let i = 1; i <= 12; i++) {
      const title = trim(s[`title_${i}`]);
      if (title) steps.push({ title, text: trim(s[`text_${i}`]), icon: s[`icon_${i}`], img: s[`image_${i}`] || "", num: trim(s[`marker_${i}`]), link: trim(s[`link_${i}`]) });
    }
    return steps;
  };
  const layoutOf = (s) => (["timeline", "cards"].includes(s.layout) ? s.layout : "row");
  // Steps per row when across: all of them up to 6, else even rows of up to 6.
  const colsOf = (n) => (n > 6 ? Math.ceil(n / Math.ceil(n / 6)) : n);
  /* How wide the section must be to go across (0: never). */
  const acrossAt = (s, n) => (layoutOf(s) !== "timeline" && s.look !== "zigzag" && !trim(s.media_video) && !s.media_image ? Math.max(600, colsOf(n) * 170) : 0);
  // The width decides the direction. CSS can't (the limit depends on the number of steps), so this one line runs
  // while the page loads: without it the section would change shape after the first paint. Phones skip the measuring.
  const first = (at) =>
    at ? `<script>screen.width>=${at}&&(e=>e.clientWidth>=${at}&&e.classList.add("is-across"))(document.currentScript.parentNode)</${"script"}>` : "";
  // Video: a file plays inline with controls; YouTube / Vimeo load only when started.
  const embedOf = (s) => {
    const v = trim(s.media_video);
    const yt = v.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
    const vm = v.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    return yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0` : vm ? `https://player.vimeo.com/video/${vm[1]}?autoplay=1` : "";
  };

  function html({ s }, PS) {
    const esc = PS.esc;
    const steps = stepsOf(s);
    if (!steps.length) return "";
    const v = trim(s.media_video);
    const embed = embedOf(s);
    const alt = esc(s.media_alt || s.heading || "");
    const cover = s.media_image ? `<img class="ps-how__img" src="${esc(PS.sized(s.media_image, 1400))}" alt="${embed ? "" : alt}" width="900" height="1100" loading="lazy">` : "";
    let media = "";
    if (embed)
      media = `<button type="button" class="ps-how__play" aria-label="Play video${alt ? `: ${alt}` : ""}">${cover}<span class="ps-how__play-icon">${svg(
        '<path d="M8 5.5v13l11-6.5z"/>',
      )}</span></button>`;
    else if (v) media = `<video class="ps-how__video" src="${esc(v)}"${s.media_image ? ` poster="${esc(PS.sized(s.media_image, 1400))}"` : ""} controls playsinline preload="metadata"></video>`;
    else media = cover;

    const marker = s.marker || "number";
    const mark = (m, i) => {
      if (marker === "image" && m.img) return `<span class="ps-how__marker is-photo"><img src="${esc(PS.sized(m.img, 300))}" alt="" width="96" height="96" loading="lazy"></span>`;
      if (marker === "icon") return `<span class="ps-how__marker is-icon">${PS.iconImg(m.icon) || (P[m.icon] ? svg(P[m.icon]) : bare(PS.icon(m.icon)))}</span>`;
      return `<span class="ps-how__marker">${esc(num(m, i))}</span>`;
    };
    // A step's own number, else 1, 2, 3 (or 01, 02 with the "01" style).
    const num = (m, i) => m.num || (s.numbering === "01" && i < 9 ? "0" : "") + (i + 1);
    const label = (m, i) => (s.step_label ? `<span class="ps-how__label">${PS.fill(s.step_label, { n: num(m, i) })}</span>` : "");
    const head =
      s.eyebrow || s.heading || s.subheading
        ? `<div class="ps-how__head">${s.eyebrow ? `<p class="ps-how__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
            s.heading ? `<h2 class="ps-how__heading ps-heading">${esc(s.heading)}</h2>` : ""
          }${s.subheading ? `<p class="ps-how__sub">${esc(s.subheading)}</p>` : ""}</div>`
        : "";
    const btn =
      s.button_label && s.button_link
        ? `<div class="ps-how__foot"><a class="ps-how__btn" href="${esc(s.button_link)}">${esc(s.button_label)}${s.button_arrow === false ? "" : svg('<path d="M4.5 12h15M13.5 6l6 6-6 6"/>')}</a>${s.button_note ? `<p class="ps-how__note">${esc(s.button_note)}</p>` : ""}</div>`
        : "";

    const n = steps.length;
    const cols = colsOf(n);
    return `<div class="ps-how__wrap ps-surface">${head}<div class="ps-how__body">${
      media ? `<div class="ps-how__media">${media}</div>` : ""
    }<ol class="ps-how__list" style="--ps-n:${cols};--ps-c4:${Math.ceil(n / Math.ceil(n / 4))}">${steps
      .map(
        (m, i) => `<li class="ps-how__step${n > cols && (i + 1) % cols === 0 ? " is-end" : ""}" style="--ps-i:${i}"${m.num || ["1", "01"].includes(s.numbering) ? ` data-n="${esc(num(m, i))}"` : ""}>${
          m.img && marker !== "image" ? `<img class="ps-how__photo" src="${esc(PS.sized(m.img, 900))}" alt="" width="600" height="450" loading="lazy">` : ""
        }<div class="ps-how__track">${mark(m, i)}</div><div class="ps-how__copy">${label(m, i)}<h3 class="ps-how__title ps-heading">${m.link ? `<a href="${esc(m.link)}">${esc(m.title)}</a>` : esc(m.title)}</h3>${
          m.text ? `<p class="ps-how__text">${esc(m.text)}</p>` : ""
        }</div></li>`,
      )
      .join("")}</ol></div>${btn}</div>${first(acrossAt(s, n))}`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const list = el.querySelector(".ps-how__list");
    if (!list) return;
    // An observer also calls at the start.
    const at = acrossAt(s, list.children.length);
    if (at) new ResizeObserver(() => el.classList.toggle("is-across", el.clientWidth >= at)).observe(el);
    // Steps appear one by one when scrolled to; steps already on screen stay as they are.
    if (s.animate && !PS.reducedMotion() && !PS.preview && !ctx.design) {
      let start = true;
      PS.onScreen(list, (yes) => {
        if (start && !yes) {
          list.classList.add("is-armed");
          PS.inView(list, () => list.classList.add("is-in"), { threshold: 0.2 });
        }
        start = false;
      });
    }
    const use = () => PS.track(data, "interact");
    el.querySelector(".ps-how__play")?.addEventListener("click", (event) => {
      const frame = document.createElement("iframe");
      frame.className = "ps-how__frame";
      frame.src = embedOf(s);
      frame.title = s.media_alt || s.heading || "Video";
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      frame.allowFullscreen = true;
      event.currentTarget.replaceWith(frame);
      use();
    });
    el.querySelector(".ps-how__video")?.addEventListener("play", use, { once: true });
    el.querySelector(".ps-how__btn")?.addEventListener("click", use);
  }

  (window.PSQ = window.PSQ || []).push([
    "how-it-works",
    {
      interact: false, // the video and the button only, see mount()
      cls: ({ s }) =>
        stepsOf(s).length
          ? `ps-how ps-how--${layoutOf(s)} ps-how--m-${s.marker || "number"} ps-how--${s.align === "left" ? "left" : "center"}${
              trim(s.media_video) || s.media_image ? ` has-media ps-how--media-${s.media_position === "left" ? "left" : "right"}` : ""
            }`
          : "",
      attrs: ({ s }) => (stepsOf(s).length ? null : { style: null }),
      html,
      mount,
    },
  ]);
})();
