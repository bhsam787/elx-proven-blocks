import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";

/* Segmented filter bar (design V2, user 2026-12-19), shared by the Section library and Popular sections.
   Styles: .pv-gbar* in styles/p-library.css. */

/** Goal look in the segmented bar: icon colour and a stroke icon path (24×24). Unknown goals use "all". */
export const GOAL_LOOK: Record<string, { color: string; icon: string }> = {
  all: { color: "#303030", icon: "M4 6h16M4 12h16M4 18h16" },
  "Build trust": {
    color: "#1f5fbf",
    icon: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z",
  },
  "Remove doubt": {
    color: "#0b7366",
    icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16v-4M12 8h.01",
  },
  "Create urgency": {
    color: "#ad4507",
    icon: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  },
  "Raise order value": {
    color: "#6a32b3",
    icon: "M3 17l6-6 4 4 8-8M14 7h7v7",
  },
  "Help shoppers find": {
    color: "#a01c6f",
    icon: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  },
};
export type BarItem = {
  key: string;
  label: string;
  count: number;
  color: string;
  path: string;
  active: boolean;
  onPick: () => void;
};

/** Segmented bar (design V2, user 2026-12-19): one soft grey track, the picked item lifts out in white.
 * One item is active at a time. Scrolls sideways with arrows and edge fades when the card is narrow. */
export function SegmentBar({ items }: { items: BarItem[] }) {
  const track = useRef<HTMLDivElement | null>(null);
  // Mouse drag scrolls the whole bar (touch already swipes natively). A drag never counts as a click.
  const drag = useRef({ id: -1, x: 0, left: 0, moved: false });
  const [dragging, setDragging] = useState(false);
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = track.current;
    if (!el || event.pointerType !== "mouse" || event.button !== 0) return;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      left: el.scrollLeft,
      moved: false,
    };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = track.current;
    const state = drag.current;
    if (!el || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    if (!state.moved && Math.abs(dx) < 5) return;
    if (!state.moved) {
      state.moved = true;
      setDragging(true);
      el.setPointerCapture(event.pointerId);
    }
    el.scrollLeft = state.left - dx;
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = track.current;
    if (drag.current.id !== event.pointerId) return;
    if (el?.hasPointerCapture(event.pointerId))
      el.releasePointerCapture(event.pointerId);
    drag.current.id = -1;
    setDragging(false);
  };
  const [edges, setEdges] = useState({ start: false, end: false });
  const measure = () => {
    const el = track.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft > 4,
      end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  };
  // Re-measure when the bar OR any chip changes size (counts arriving, fonts loading): measuring the
  // bar alone missed chips that grew later, so the right fade/arrow never showed until a scroll.
  const itemsKey = items.map((item) => `${item.key}:${item.label}:${item.count}`).join("|");
  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return;
    document.fonts?.ready.then(measure).catch(() => {});
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [itemsKey]);
  /** A clicked chip that is cut off (or under a fade/arrow) slides fully into view, with room to
   * show the next chip on that side when there is one (user: "the slider should move"). */
  const reveal = (chip: HTMLElement) => {
    const el = track.current;
    if (!el) return;
    const room = 80; // fade + arrow width, plus a peek at the neighbour
    // position inside the scrolled track, whatever the current scroll
    const left = chip.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const right = left + chip.offsetWidth;
    let target = el.scrollLeft;
    if (left - room < el.scrollLeft) target = left - room;
    else if (right + room > el.scrollLeft + el.clientWidth) target = right + room - el.clientWidth;
    target = Math.max(0, Math.min(target, el.scrollWidth - el.clientWidth));
    if (Math.abs(target - el.scrollLeft) > 1) el.scrollTo({ left: target, behavior: "smooth" });
  };
  const scroll = (dir: 1 | -1) => {
    const el = track.current;
    if (el)
      el.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: "smooth" });
  };
  return (
    <div
      className={`pv-gbar${edges.start ? " has-start" : ""}${edges.end ? " has-end" : ""}`}
    >
      {edges.start && (
        <button
          type="button"
          className="pv-gbar__arrow is-prev"
          aria-label="Scroll filters left"
          onClick={() => scroll(-1)}
        >
          <s-icon type="chevron-left" />
        </button>
      )}
      <div
        className={`pv-gbar__track${dragging ? " is-dragging" : ""}`}
        ref={track}
        onScroll={measure}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(event) => {
          // the click that ends a drag doesn't pick a filter
          if (drag.current.moved) {
            event.preventDefault();
            event.stopPropagation();
            drag.current.moved = false;
          }
        }}
        onDragStart={(event) => event.preventDefault()}
        role="group"
        aria-label="Browse sections"
      >
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`pv-gbar__item${item.active ? " is-on" : ""}`}
            aria-pressed={item.active}
            onClick={(event) => {
              reveal(event.currentTarget);
              item.onPick();
            }}
            style={{ "--pv-gc": item.color } as CSSProperties}
          >
            <svg
              className="pv-gbar__icon"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={item.path} />
            </svg>
            <span className="pv-gbar__label">{item.label}</span>
            <span className="pv-gbar__count">{item.count}</span>
          </button>
        ))}
      </div>
      {edges.end && (
        <button
          type="button"
          className="pv-gbar__arrow is-next"
          aria-label="Scroll filters right"
          onClick={() => scroll(1)}
        >
          <s-icon type="chevron-right" />
        </button>
      )}
    </div>
  );
}

/** Stroke icon paths (24×24) for the bar's quick lists. */
export const BAR_ICONS = {
  trending: "M3 17l6-6 4 4 8-8M14 7h7v7",
  saved: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
};
