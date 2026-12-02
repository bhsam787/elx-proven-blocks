(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["video-spotlight"]) return;
  loaded["video-spotlight"] = 1;
  function embedUrl(type, id) {
    if (type === "youtube") return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1`;
    if (type === "vimeo") return `https://player.vimeo.com/video/${encodeURIComponent(id)}?autoplay=1`;
    return "";
  }

  /** A pasted YouTube / Vimeo link, when the setting is a plain URL. */
  function parseUrl(url) {
    const youtube = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/);
    if (youtube) return ["youtube", youtube[1]];
    const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    return vimeo ? ["vimeo", vimeo[1]] : ["", ""];
  }

  function init() {
    document.querySelectorAll("[data-ps-video-play]").forEach((button) => {
      if (button.dataset.psReady) return;
      button.dataset.psReady = "1";
      button.addEventListener("click", () => {
        const [type, id] = button.dataset.url ? parseUrl(button.dataset.url) : [button.dataset.type, button.dataset.id];
        const src = embedUrl(type, id);
        if (!src) return;
        const frame = document.createElement("iframe");
        frame.src = src;
        frame.title = "Video";
        frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        frame.allowFullscreen = true;
        const media = button.closest(".ps-video__media");
        media.querySelectorAll(".ps-video__poster").forEach((poster) => poster.remove());
        button.replaceWith(frame);
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
