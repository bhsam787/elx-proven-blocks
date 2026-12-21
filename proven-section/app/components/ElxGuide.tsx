import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ElxBot, setElxBotPref, useElxBotPrefs, type ElxBotPose } from "./ElxBot";

/** useLayoutEffect in the browser, useEffect on the server (no SSR warning). */
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A value in the guide's bubble, e.g. "28 px" or a color. */
export interface GuideValue {
  text: string;
  /** A color value: shown as a dot before the text. */
  color?: string;
}

/** What ELX says beside the preview. */
export interface GuideLine {
  /** A new id pops a new bubble; the same id updates it in place (a slider moving). */
  id: number;
  /** Small words on top, e.g. "Changing style". */
  caption?: string;
  /** The main words, e.g. "Heading color". */
  text: string;
  /** The change, shown as "from → to" (`to` alone: just the new value). */
  from?: GuideValue;
  to?: GuideValue;
  pose?: ElxBotPose;
}

/**
 * Where ELX flies to, in the preview wrapper's pixels: beside the section,
 * never on it. `side` says where the section is from ELX.
 */
export interface GuideSpot {
  x: number;
  y: number;
  side: "right" | "left" | "up";
  /** The bubble opens to this side of ELX (away from the section). */
  bubble: "left" | "right";
}

const GUIDE_BOT = { size: 64, width: 64, height: 76 };
const SHOW_MS = 3800;
const FLIGHT_MS = 900;

function Value({ value }: { value: GuideValue }) {
  return (
    <span className="pv-eguide__val">
      {value.color && <span className="pv-eguide__dot" style={{ background: value.color }} />}
      {value.text}
    </span>
  );
}

/**
 * ELX flying around the preview: it rockets next to the section that changed
 * (keeping clear of it, so the change stays visible), points at it and says
 * what just changed (Chopi's guide, ELX style). Hidden when the merchant
 * turned the helper off; `GuideRestore` brings it back.
 */
export function ElxGuide({
  line,
  spot = null,
  idle = "Change any setting and I'll show you what it does.",
}: {
  line: GuideLine | null;
  spot?: GuideSpot | null;
  idle?: string;
}) {
  const { shown } = useElxBotPrefs();
  const [visible, setVisible] = useState<GuideLine | null>(null);
  const [greet, setGreet] = useState(true);
  const [flying, setFlying] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const last = useRef<GuideSpot | null>(null);
  // The bubble never pokes out of the preview: it slides back in.
  const bubble = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState(0);
  useIsoLayoutEffect(() => {
    const element = bubble.current;
    const area = element?.closest(".pv-eguide-wrap")?.parentElement ?? element?.closest(".pv-eguide-wrap");
    if (!element || !area) return;
    const measure = () => {
      element.style.translate = "0px 0px";
      const box = element.getBoundingClientRect();
      const bounds = area.getBoundingClientRect();
      const gap = 8;
      let shift = 0;
      if (box.left < bounds.left + gap) shift = bounds.left + gap - box.left;
      else if (box.right > bounds.right - gap) shift = bounds.right - gap - box.right;
      element.style.translate = `${Math.round(shift)}px 0px`;
      setNudge(Math.round(shift));
    };
    measure();
    // After the flight (the bot moves with a transition).
    const id = window.setTimeout(measure, 950);
    return () => window.clearTimeout(id);
  }, [visible, greet, spot?.x, spot?.y, spot?.bubble]);

  useEffect(() => {
    if (!line) return;
    setGreet(false);
    setVisible(line);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setVisible(null), SHOW_MS);
    return () => window.clearTimeout(timer.current);
  }, [line]);

  // The hello fades after a while.
  useEffect(() => {
    const id = window.setTimeout(() => setGreet(false), 6000);
    return () => window.clearTimeout(id);
  }, []);

  // Thrusters on while it travels to a new spot (small nudges don't count).
  useEffect(() => {
    const before = last.current;
    last.current = spot;
    if (!spot || !before) return;
    if (Math.hypot(spot.x - before.x, spot.y - before.y) < 24) return;
    setFlying(true);
    const id = window.setTimeout(() => setFlying(false), FLIGHT_MS);
    return () => window.clearTimeout(id);
  }, [spot?.x, spot?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown) return null;
  // ELX points with its right arm: from the right of a section it waves instead.
  const said = visible?.pose ?? "point";
  const pose: ElxBotPose = flying
    ? "rocket"
    : visible
      ? spot?.side === "left" && said === "point"
        ? "wave"
        : said
      : greet
        ? "wave"
        : "idle";
  const placed = spot
    ? { transform: `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)` }
    : undefined;
  const bubbleSide = spot?.bubble ?? "left";

  return (
    <div
      className={`pv-eguide${spot ? " is-placed" : ""}${flying ? " is-flying" : ""} is-bubble-${bubbleSide}${spot && spot.y < 110 ? " is-bubble-below" : ""}`}
      style={placed}
      data-side={spot?.side}
      aria-live="polite"
    >
      {(visible || greet) && (
        <div className="pv-eguide__bubble" key={visible?.id ?? "hello"} ref={bubble} style={nudge ? { translate: `${nudge}px 0px` } : undefined}>
          {visible ? (
            <>
              {visible.caption && <span className="pv-eguide__cap">{visible.caption}</span>}
              <strong className="pv-eguide__text">{visible.text}</strong>
              {(visible.from || visible.to) && (
                <span className="pv-eguide__change">
                  {visible.from && <Value value={visible.from} />}
                  {visible.from && visible.to && <span className="pv-eguide__arrow">→</span>}
                  {visible.to && <Value value={visible.to} />}
                </span>
              )}
            </>
          ) : (
            <span className="pv-eguide__text">{idle}</span>
          )}
        </div>
      )}
      <div className="pv-eguide__bot">
        <ElxBot pose={pose} size={GUIDE_BOT.size} />
        <button
          type="button"
          className="pv-eguide__hide"
          aria-label="Hide ELX"
          title="Hide ELX"
          onClick={() => setElxBotPref("shown", false)}
        >
          ×
        </button>
      </div>
    </div>
  );
}

/** A small button that brings ELX back after it was hidden. */
export function GuideRestore() {
  const { shown } = useElxBotPrefs();
  if (shown) return null;
  return (
    <button type="button" className="pv-eguide-restore" onClick={() => setElxBotPref("shown", true)}>
      <ElxBot pose="wave" size={22} /> Show ELX
    </button>
  );
}

/**
 * Finds a spot for ELX beside `section` (a rectangle in the wrapper's pixels)
 * inside a `width` × `height` wrapper: to its left first (ELX points right),
 * then to its right, else just under (or over) it.
 */
export function spotBeside(
  section: { left: number; top: number; right: number; bottom: number },
  width: number,
  height: number,
): GuideSpot {
  const gap = 14;
  const { width: w, height: h } = GUIDE_BOT;
  const clampY = (y: number) => Math.max(4, Math.min(height - h - 4, y));
  const midY = clampY((section.top + section.bottom) / 2 - h / 2);
  if (section.left - gap - w >= 4) return { x: section.left - gap - w, y: midY, side: "right", bubble: "left" };
  if (section.right + gap + w <= width - 4) return { x: section.right + gap, y: midY, side: "left", bubble: "right" };
  // Full-width section: under it near its left edge (or over it if there's no room below).
  const below = section.bottom + gap;
  const y = below + h <= height - 4 ? below : clampY(section.top - gap - h);
  return { x: Math.max(4, Math.min(width - w - 4, section.left + 12)), y, side: "up", bubble: "right" };
}
