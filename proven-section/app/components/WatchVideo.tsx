/**
 * The how-to videos (list: data/videos.ts). `WatchVideo` is the button, `VideoPlayer` the one modal
 * it opens (in the app layout). A video without a YouTube id shows nothing at all.
 */
import { useEffect, useRef, useState } from "react";
import { videoOf, type Video, type VideoId } from "../data/videos";

const EVENT = "elx:watch";

const watch = (id: VideoId) => window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));

export function WatchVideo({
  id,
  label = "Watch video",
  slot,
}: {
  id: VideoId;
  label?: string;
  /** For a Polaris slot, e.g. a section's "secondary-actions" (slots only take a bare s-button). */
  slot?: Lowercase<string>;
}) {
  const video = videoOf(id);
  if (!video) return null;
  const button = (
    <s-button slot={slot} variant="secondary" icon="play-circle" accessibilityLabel={`${label}: ${video.title}, ${video.length}`} onClick={() => watch(id)}>
      {`${label} · ${video.length}`}
    </s-button>
  );
  return slot ? button : <span className="pv-watch">{button}</span>;
}

/** Right end of an editor's tab row: the open tab's video, as an icon only when the row is narrow. */
export function WatchTab({ id }: { id: VideoId }) {
  const video = videoOf(id);
  if (!video) return null;
  const name = `Watch video: ${video.title}, ${video.length}`;
  return (
    <div className="pve-tabs__end">
      <span className="pve-tabs__watch is-wide">
        <s-button variant="tertiary" icon="play-circle" accessibilityLabel={name} onClick={() => watch(id)}>
          Watch video
        </s-button>
      </span>
      <span className="pve-tabs__watch is-narrow" title={name}>
        <s-button variant="tertiary" icon="play-circle" accessibilityLabel={name} onClick={() => watch(id)} />
      </span>
    </div>
  );
}

const TOUR_KEY = "elx:editor-tour";

/** The section editor's first visit: offers the tour until it is watched or closed. */
export function EditorTour() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem(TOUR_KEY));
    } catch {
      // No storage (private window): don't offer it on every visit.
    }
  }, []);
  if (!show || !videoOf("editor")) return null;
  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {
      // It only shows once more.
    }
  };
  return (
    <div className="pv-watchrow is-tour">
      <p>
        <strong>New to the editor?</strong> See how it works in one minute.
      </p>
      <span className="pv-watchrow__tools">
        <s-button
          variant="secondary"
          icon="play-circle"
          onClick={() => {
            close();
            watch("editor");
          }}
        >
          Editor tour
        </s-button>
        <s-button variant="tertiary" icon="x" accessibilityLabel="Hide the editor tour" onClick={close} />
      </span>
    </div>
  );
}

export function VideoPlayer() {
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [video, setVideo] = useState<Video | null>(null);
  useEffect(() => {
    const element = modal.current;
    const open = (event: Event) => {
      const next = videoOf((event as CustomEvent<VideoId>).detail);
      if (!next) return;
      setVideo(next);
      element?.showOverlay();
    };
    // Closing takes the player away, so the sound stops too.
    const stop = (event: Event) => event.target === element && setVideo(null);
    window.addEventListener(EVENT, open);
    element?.addEventListener("hide", stop);
    return () => {
      window.removeEventListener(EVENT, open);
      element?.removeEventListener("hide", stop);
    };
  }, []);
  return (
    <s-modal id="pv-video" ref={modal} size="large" heading={video?.title ?? "Video"}>
      <div className="pv-video">
        {video && (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${video.youtube}?rel=0&playsinline=1`}
            title={video.title}
            allow="encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        )}
      </div>
    </s-modal>
  );
}
