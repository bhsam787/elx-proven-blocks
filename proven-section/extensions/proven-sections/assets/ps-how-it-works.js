/* How It Works: 3-12 steps as a row joined by a line, a vertical timeline or
   cards; number, icon or photo markers; optional image or video beside and a
   button. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "how-it-works",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const steps = [];
    for (let i = 1; i <= 12; i++) {
      const title = String(s[`title_${i}`] || "").trim();
      if (title) steps.push({ title, text: String(s[`text_${i}`] || "").trim(), icon: s[`icon_${i}`], img: s[`image_${i}`] || "", num: String(s[`marker_${i}`] || "").trim(), link: String(s[`link_${i}`] || "").trim() });
    }
    if (!steps.length) return;
    PS.tokens(el, s);

    const P = {
      bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
      cart: '<path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
      ruler: '<rect x="2.8" y="8" width="18.4" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4.2M13.5 8v3M17 8v4.2"/>',
      sparkle: '<path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z"/>',
      box: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
      gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12"/>',
      truck: '<path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
      home: '<path d="m3.5 11 8.5-7 8.5 7"/><path d="M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
      calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
      refresh: '<path d="M19.5 8.5A8 8 0 0 0 5 7.5M4.5 15.5A8 8 0 0 0 19 16.5"/><path d="M19.5 4v4.5H15M4.5 20v-4.5H9"/>',
      return: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
      heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
      star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      chat: '<path d="M20 12.2c0 4-3.6 7.3-8 7.3-1.2 0-2.3-.2-3.3-.6L4 20l1.2-3.8A7 7 0 0 1 4 12.2C4 8.2 7.6 5 12 5s8 3.2 8 7.2Z"/>',
      check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
      pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    };
    const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

    // Video: a file plays inline with controls; YouTube / Vimeo load only when started.
    const v = String(s.media_video || "").trim();
    const yt = v.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
    const vm = v.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    const embed = yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0` : vm ? `https://player.vimeo.com/video/${vm[1]}?autoplay=1` : "";
    const alt = esc(s.media_alt || s.heading || "");
    const cover = s.media_image ? `<img class="ps-how__img" src="${esc(s.media_image)}" alt="${embed ? "" : alt}" width="900" height="1100" loading="lazy">` : "";
    let media = "";
    if (embed)
      media = `<button type="button" class="ps-how__play" aria-label="Play video${alt ? `: ${alt}` : ""}">${cover}<span class="ps-how__play-icon">${svg(
        '<path d="M8 5.5v13l11-6.5z"/>',
      )}</span></button>`;
    else if (v) media = `<video class="ps-how__video" src="${esc(v)}"${s.media_image ? ` poster="${esc(s.media_image)}"` : ""} controls playsinline preload="metadata"></video>`;
    else media = cover;

    const layout = ["timeline", "cards"].includes(s.layout) ? s.layout : "row";
    const marker = s.marker || "number";
    el.classList.add("ps-how", `ps-how--${layout}`, `ps-how--m-${marker}`, `ps-how--${s.align === "left" ? "left" : "center"}`);
    if (media) el.classList.add("has-media", `ps-how--media-${s.media_position === "left" ? "left" : "right"}`);

    const mark = (m, i) => {
      if (marker === "image" && m.img) return `<span class="ps-how__marker is-photo"><img src="${esc(m.img)}" alt="" width="96" height="96" loading="lazy"></span>`;
      if (marker === "icon") return `<span class="ps-how__marker is-icon">${PS.iconImg(m.icon) || svg(P[m.icon] || P.check)}</span>`;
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

    // Steps per row when across: all of them up to 6, else even rows of up to 6.
    const n = steps.length;
    const cols = n > 6 ? Math.ceil(n / Math.ceil(n / 6)) : n;
    el.innerHTML = `<div class="ps-how__wrap ps-surface">${head}<div class="ps-how__body">${
      media ? `<div class="ps-how__media">${media}</div>` : ""
    }<ol class="ps-how__list" style="--ps-n:${cols};--ps-c4:${Math.ceil(n / Math.ceil(n / 4))}">${steps
      .map(
        (m, i) => `<li class="ps-how__step${n > cols && (i + 1) % cols === 0 ? " is-end" : ""}" style="--ps-i:${i}"${m.num || ["1", "01"].includes(s.numbering) ? ` data-n="${esc(num(m, i))}"` : ""}>${
          m.img && marker !== "image" ? `<img class="ps-how__photo" src="${esc(m.img)}" alt="" width="600" height="450" loading="lazy">` : ""
        }<div class="ps-how__track">${mark(m, i)}</div><div class="ps-how__copy">${label(m, i)}<h3 class="ps-how__title ps-heading">${m.link ? `<a href="${esc(m.link)}">${esc(m.title)}</a>` : esc(m.title)}</h3>${
          m.text ? `<p class="ps-how__text">${esc(m.text)}</p>` : ""
        }</div></li>`,
      )
      .join("")}</ol></div>${btn}</div>`;

    // Row when the column fits the steps, else top to bottom.
    const fit = () => el.classList.toggle("is-across", layout !== "timeline" && s.look !== "zigzag" && !media && el.clientWidth >= Math.max(600, cols * 170));
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(el);

    const list = el.querySelector(".ps-how__list");
    if (s.animate && !PS.reducedMotion() && !PS.preview && !ctx.design) {
      list.classList.add("is-armed");
      PS.inView(list, () => list.classList.add("is-in"), { threshold: 0.2 });
    }

    const live = !PS.preview && !ctx.design;
    el.querySelector(".ps-how__play")?.addEventListener("click", (event) => {
      const frame = document.createElement("iframe");
      frame.className = "ps-how__frame";
      frame.src = embed;
      frame.title = s.media_alt || s.heading || "Video";
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      frame.allowFullscreen = true;
      event.currentTarget.replaceWith(frame);
      if (live) PS.track(data, "interact");
    });
    el.querySelector(".ps-how__video")?.addEventListener("play", () => live && PS.track(data, "interact"), { once: true });
    el.querySelector(".ps-how__btn")?.addEventListener("click", () => live && PS.track(data, "interact"));
  },
]);
