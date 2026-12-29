/* Video spotlight: a video (file, YouTube or Vimeo) or photo next to a heading, points and a button. */
(() => {
  /** Nothing to show: the store leaves the media out, the theme editor keeps its place. */
  const noMedia = ({ s, ctx }, PS) => !PS.has(s.video) && !PS.has(s.video_url) && !PS.has(s.poster) && ctx.design !== true;

  /** The player for a pasted YouTube / Vimeo link, "" for anything else. */
  function embedUrl(url) {
    const youtube = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/);
    if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1&rel=0&playsinline=1`;
    const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1` : "";
  }

  (window.PSQ = window.PSQ || []).push([
    "video-spotlight",
    {
      cls: (data, PS) => {
        const { s } = data;
        return `ps-video ps-video--${s.layout} ps-video--${s.aspect} ps-video--${s.look || "classic"}${s.numbering === "icon" ? " ps-video--n-icon" : ""}${noMedia(data, PS) ? " ps-video--nomedia" : ""}`;
      },
      attrs: () => ({ "data-ps-video": true }),
      html(data, PS) {
        const { s } = data;
        const text = (tag, cls, value) => (PS.has(value) ? `<${tag} class="${cls}">${value}</${tag}>` : "");
        const icon = (name) => (name === "none" ? "" : PS.icon(name));
        const poster = PS.has(s.poster) && PS.esc(PS.sized(s.poster, 1600));
        const play = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
        const media = () => {
          if (PS.has(s.video))
            return `<video class="ps-video__player" src="${PS.esc(s.video)}" playsinline${s.autoplay ? " autoplay muted loop" : " controls"}${poster ? ` poster="${poster}"` : ""}></video>`;
          return (
            (poster
              ? `<img class="ps-video__poster" src="${poster}" width="1280" height="720" alt="${PS.esc(s.heading)}" loading="lazy">`
              : '<span class="ps-video__poster ps-video__poster--blank" aria-hidden="true"></span>') +
            (PS.has(s.video_url)
              ? `<button type="button" class="ps-video__play" data-ps-video-play data-url="${PS.esc(s.video_url)}" aria-label="Play video">${play}</button>`
              : `<span class="ps-video__play" aria-hidden="true">${play.replace(' aria-hidden="true"', "")}</span>`)
          );
        };
        // Merchants may type HTML in the texts: printed as it is.
        const bullet = (own) => icon(PS.or(own === "auto" ? "" : own, PS.or(s.bullet_icon, "check")));
        let points = "";
        for (let i = 1; i <= 12; i++) if (PS.has(s[`bullet_${i}`])) points += `<li><span class="ps-icon-badge">${bullet(s[`icon_${i}`])}</span>${PS.linked(s[`bullet_${i}`], s[`link_${i}`])}</li>`;
        return `<div class="ps-video__inner${PS.has(s.background_color) ? " ps-video__inner--filled" : ""} ps-surface">
          ${noMedia(data, PS) ? "" : `<div class="ps-video__media">${media()}</div>`}
          <div class="ps-video__copy">
            ${text("p", "ps-video__eyebrow", s.eyebrow)}
            ${text("h2", "ps-video__heading ps-heading", s.heading)}
            ${text("div", "ps-video__text ps-muted", s.text)}
            <ul class="ps-video__points" role="list">${points}</ul>
            ${PS.has(s.button_label) ? `<a class="ps-video__button" href="${PS.esc(PS.or(s.button_link, "#"))}">${s.button_label} ${icon(PS.or(s.button_icon, "arrow-right"))}</a>` : ""}
          </div>
        </div>`;
      },
      mount(el) {
        const button = el.querySelector("[data-ps-video-play]");
        button?.addEventListener("click", () => {
          const src = embedUrl(button.dataset.url);
          if (!src) return;
          const frame = document.createElement("iframe");
          frame.src = src;
          frame.title = "Video";
          frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
          frame.allowFullscreen = true;
          el.querySelector(".ps-video__poster")?.remove();
          button.replaceWith(frame);
          frame.focus({ preventScroll: true }); // the button had the focus
        });
      },
    },
  ]);
})();
