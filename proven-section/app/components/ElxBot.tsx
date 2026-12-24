import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

/*
 * ELX, the helper bot: a sleek AI-assistant robot. A white shell head with a
 * slate glass visor and two glowing orange LED eyes (the two round eyes of
 * the ELX Chatbot logo), orange side modules, a green status light on its
 * antenna, a torso wearing the official ELX Chatbot lockup as a chest badge,
 * segmented arms, and a hover base with a soft orange thruster glow.
 * Styles: elx-bot.css (prefix pv-elxbot).
 */

const INK = "#0F172A";
const ORANGE = "#FC4C02";
const ORANGE_LIGHT = "#FF6F43";
const ORANGE_TINT = "#FFAB91";
const GREEN = "#43A047";
const GOLD = "#FFC23D";
const LINE = "rgba(15, 23, 42, 0.85)";

/** The ELX Chatbot mark (logo.svg, path 1: the bubble with its two eyes). */
const MARK =
  "M16.1485 0.799988C18.8904 0.799988 21.5202 1.88944 23.459 3.82831C25.3978 5.76716 26.4873 8.39693 26.4873 11.1389C26.4892 12.5119 26.2163 13.8696 25.6856 15.1359C25.2192 16.2486 24.5619 17.27 23.7442 18.1535L24.7403 22.1301L24.7383 22.131C24.774 22.275 24.7721 22.4256 24.7325 22.5685C24.6927 22.7117 24.6167 22.8424 24.5117 22.9474C24.4067 23.0525 24.2759 23.1284 24.1328 23.1682C23.9897 23.2079 23.8385 23.2099 23.6944 23.174L16.8174 21.4553C16.5965 21.4694 16.3731 21.4767 16.1485 21.4767H10.9795C8.23768 21.4767 5.60781 20.3881 3.66898 18.4494C1.73017 16.5106 0.640724 13.8807 0.640656 11.1389C0.640656 8.39689 1.73011 5.76717 3.66898 3.82831C5.60784 1.88944 8.23756 0.799988 10.9795 0.799988H16.1485ZM9.51468 8.61444C7.83453 8.61444 6.47171 9.97726 6.47171 11.6574C6.47193 13.3374 7.83466 14.6994 9.51468 14.6994C11.1945 14.6991 12.5565 13.3372 12.5567 11.6574C12.5567 9.97742 11.1946 8.6147 9.51468 8.61444ZM17.626 8.61444C15.946 8.61465 14.584 9.97739 14.584 11.6574C14.5842 13.3372 15.9462 14.6992 17.626 14.6994C19.306 14.6994 20.6688 13.3374 20.669 11.6574C20.669 9.97726 19.3062 8.61444 17.626 8.61444Z";
/** The "ELX" wordmark (logo.svg, paths 2–4). */
const WORDMARK = [
  "M37.4596 13.3661H51.2292V10.6876H37.4596V7.24931H51.5786V4.41553H34.4872V19.5826H51.756V16.7488H37.4596V13.3661Z",
  "M57.019 4.41544H53.9745V19.5825H69.685V16.7488H57.019V4.41544Z",
  "M83.5977 11.7189L91.5223 4.41544H87.463L81.7122 9.98872L75.8672 4.41544H71.4973L79.4995 12.0073L71.281 19.5825H75.3626L81.3462 13.7153L87.6182 19.5825H92.088L83.5977 11.7189Z",
];

export type ElxBotPose =
  | "idle"
  | "wave"
  | "point"
  | "celebrate"
  | "think"
  | "dance"
  | "jump"
  | "spin"
  | "peek"
  | "cheer"
  | "moonwalk"
  | "flip"
  | "love"
  | "radar"
  | "wink"
  | "rocket"
  | "salute"
  | "music"
  | "laugh";

/** Lively moves the hero stage cycles through on its own. */
const LIVELY: ElxBotPose[] = [
  "wave",
  "dance",
  "rocket",
  "jump",
  "wink",
  "cheer",
  "moonwalk",
  "spin",
  "love",
  "peek",
  "music",
  "celebrate",
  "flip",
  "point",
  "radar",
  "laugh",
  "salute",
  "think",
];
/** Calm poses only, for when the merchant stopped the dancing. */
const CALM: ElxBotPose[] = ["wave", "idle", "point", "wink", "think", "salute", "radar"];

/** The merchant's choices about the helper (this browser only). */
export interface ElxBotPrefs {
  /** Shown at all (helpers beside previews; the hero always shows it). */
  shown: boolean;
  /** Dances, jumps and spins (else it keeps to calm poses). */
  dancing: boolean;
}

const PREF_KEYS: Record<keyof ElxBotPrefs, string> = {
  shown: "elx:bot",
  dancing: "elx:bot-dance",
};
/** Before the browser's choice is read (server render, hydration). */
const SERVER_PREFS: ElxBotPrefs = { shown: false, dancing: true };

// A browser preference, not shop data: one copy per tab, shared by every
// bot on the page so a change shows everywhere at once.
let prefs: ElxBotPrefs | null = null;
const prefListeners = new Set<() => void>();

function readPrefs(): ElxBotPrefs {
  if (!prefs) {
    try {
      prefs = {
        shown: localStorage.getItem(PREF_KEYS.shown) !== "off",
        dancing: localStorage.getItem(PREF_KEYS.dancing) !== "off",
      };
    } catch {
      prefs = { shown: true, dancing: true };
    }
  }
  return prefs;
}

function subscribePrefs(listener: () => void) {
  prefListeners.add(listener);
  return () => {
    prefListeners.delete(listener);
  };
}

/** Changes one of the helper's settings and remembers it. */
export function setElxBotPref(key: keyof ElxBotPrefs, on: boolean) {
  prefs = { ...readPrefs(), [key]: on };
  try {
    if (on) localStorage.removeItem(PREF_KEYS[key]);
    else localStorage.setItem(PREF_KEYS[key], "off");
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
  prefListeners.forEach((listener) => listener());
}

/** The helper's settings, kept in sync across every bot on the page. */
export function useElxBotPrefs(): ElxBotPrefs {
  return useSyncExternalStore(subscribePrefs, readPrefs, () => SERVER_PREFS);
}

const prefersStill = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/** Reduced motion, read after mount (false on the server). */
function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const update = () => setStill(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return still;
}

/** The parts the poses move (see elx-bot.css). */
const MOVING_PARTS =
  ".pv-elxbot__float, .pv-elxbot__spin, .pv-elxbot__head, .pv-elxbot__arm, .pv-elxbot__fore, .pv-elxbot__look";
const BLEND_MS = 450;

/**
 * Applies a pose change with a glide instead of a jump: each part eases from
 * where it is now to where its new pose starts, then that pose's animation
 * carries on.
 */
function glideTo(bot: HTMLElement, change: () => void) {
  const parts = [...bot.querySelectorAll<SVGElement>(MOVING_PARTS)];
  const read = (part: Element) => {
    const style = getComputedStyle(part);
    return { transform: style.transform, translate: style.translate };
  };
  const before = parts.map(read);
  change();
  parts.forEach((part, index) => {
    const after = read(part);
    if (
      after.transform === before[index].transform &&
      after.translate === before[index].translate
    )
      return;
    const animations = part
      .getAnimations()
      .filter(
        (animation) =>
          typeof CSSAnimation !== "undefined" &&
          animation instanceof CSSAnimation,
      );
    animations.forEach((animation) => animation.pause());
    const glide = part.animate([before[index], after], {
      duration: BLEND_MS,
      easing: "cubic-bezier(0.45, 0, 0.25, 1)",
    });
    const resume = () => animations.forEach((animation) => animation.play());
    glide.addEventListener("finish", resume);
    glide.addEventListener("cancel", resume);
  });
}

/**
 * One segmented arm, drawn pointing straight out from the shoulder: upper
 * arm, elbow, forearm and a slate gripper. The pose rotates the arm at the
 * shoulder and the forearm at the elbow.
 */
function Arm({ side, shell }: { side: "l" | "r"; shell: string }) {
  const d = side === "r" ? 1 : -1;
  const sx = side === "r" ? 71 : 29;
  const ex = sx + d * 9;
  const hx = ex + d * 12;
  return (
    <g className={`pv-elxbot__arm pv-elxbot__arm--${side}`}>
      <rect
        x={Math.min(sx, ex) - 0.5}
        y="57.6"
        width="10"
        height="4.8"
        rx="2.4"
        fill={shell}
        stroke={LINE}
        strokeWidth="1.3"
      />
      <g className={`pv-elxbot__fore pv-elxbot__fore--${side}`}>
        <rect
          x={Math.min(ex, ex + d * 9.5)}
          y="57.9"
          width="9.5"
          height="4.2"
          rx="2.1"
          fill={shell}
          stroke={LINE}
          strokeWidth="1.3"
        />
        {side === "r" && (
          <rect
            className="pv-elxbot__finger"
            x={hx + 2}
            y="58.9"
            width="6"
            height="2.2"
            rx="1.1"
            fill={INK}
          />
        )}
        {/* The gripper: a slate pod with a light slit. */}
        <circle cx={hx} cy="60" r="3.9" fill={INK} />
        <path
          d={`M${hx + d * 1.2} 58.2 V61.8`}
          stroke="#E2E8F0"
          strokeOpacity="0.55"
          strokeWidth="0.9"
          strokeLinecap="round"
        />
        <circle cx={ex} cy="60" r="2.5" fill={ORANGE} stroke={LINE} strokeWidth="1" />
      </g>
      <circle cx={sx} cy="60" r="3.2" fill={ORANGE} stroke={LINE} strokeWidth="1.1" />
    </g>
  );
}

/**
 * ELX, the helper bot (inline SVG, decorative). `pose` picks what it does;
 * "dance" falls back to a calm hover when the merchant stopped the dancing.
 */
export function ElxBot({
  pose = "idle",
  size = 120,
  className,
}: {
  pose?: ElxBotPose;
  size?: number;
  className?: string;
}) {
  const { dancing } = useElxBotPrefs();
  const shownPose: ElxBotPose = pose === "dance" && !dancing ? "idle" : pose;
  const own = useRef<HTMLSpanElement | null>(null);
  // React writes the first pose; later ones are glided into (see glideTo).
  const firstPose = useRef(shownPose);
  useEffect(() => {
    const bot = own.current;
    if (!bot || bot.dataset.pose === shownPose) return;
    if (prefersStill()) bot.dataset.pose = shownPose;
    else glideTo(bot, () => (bot.dataset.pose = shownPose));
  }, [shownPose]);

  // Unique ids per drawing (gradients, clips, glow), safe in url(#…).
  const uid = `pv-elxbot-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const shell = `url(#${uid}-shell)`;
  const glow = `url(#${uid}-glow)`;

  return (
    <span
      ref={own}
      className={`pv-elxbot${className ? ` ${className}` : ""}`}
      data-pose={firstPose.current}
      style={{ width: size, height: Math.round((size * 108) / 100) }}
    >
      <svg viewBox="0 0 100 108" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${uid}-shell`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="0.45" stopColor="#F8FAFC" />
            <stop offset="1" stopColor="#E2E8F0" />
          </linearGradient>
          <linearGradient id={`${uid}-visor`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1E293B" />
            <stop offset="1" stopColor={INK} />
          </linearGradient>
          <radialGradient id={`${uid}-thrust`} cx="0.5" cy="0.3" r="0.7">
            <stop offset="0" stopColor={ORANGE_LIGHT} stopOpacity="0.9" />
            <stop offset="0.5" stopColor={ORANGE} stopOpacity="0.35" />
            <stop offset="1" stopColor={ORANGE} stopOpacity="0" />
          </radialGradient>
          <filter id={`${uid}-glow`} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="1.5" />
          </filter>
          <clipPath id={`${uid}-visor-clip`}>
            <rect x="28" y="21" width="44" height="22" rx="9" />
          </clipPath>
          <clipPath id={`${uid}-torso-clip`}>
            <rect x="29" y="53" width="42" height="31" rx="10" />
          </clipPath>
        </defs>

        <ellipse
          className="pv-elxbot__shadow"
          cx="50"
          cy="103"
          rx="17"
          ry="2.6"
          fill={INK}
          opacity="0.14"
        />
        <g className="pv-elxbot__float">
          <g className="pv-elxbot__spin">
            {/* Hover base: a slate pod with an orange thruster glow. */}
            <g className="pv-elxbot__thrust">
              <ellipse cx="50" cy="95" rx="11" ry="6" fill={`url(#${uid}-thrust)`} />
              <path
                className="pv-elxbot__flame"
                d="M45 90 Q50 104 55 90 Z"
                fill={ORANGE_LIGHT}
                opacity="0.85"
              />
              <path
                className="pv-elxbot__flame"
                d="M47.6 90 Q50 98 52.4 90 Z"
                fill={ORANGE_TINT}
              />
            </g>
            <rect x="40.5" y="82" width="19" height="7.5" rx="3.2" fill={INK} />
            <rect x="44" y="88.4" width="12" height="2.2" rx="1.1" fill={ORANGE} />
            <rect
              x="44"
              y="88.4"
              width="12"
              height="2.2"
              rx="1.1"
              fill={ORANGE_LIGHT}
              filter={glow}
              className="pv-elxbot__emit"
            />

            {/* Torso: white shell, orange accent band, the ELX badge. */}
            <rect x="29" y="53" width="42" height="31" rx="10" fill={shell} />
            <g clipPath={`url(#${uid}-torso-clip)`}>
              <rect x="29" y="78.5" width="42" height="6" fill={ORANGE} />
              <rect x="29" y="78.5" width="42" height="1.2" fill={ORANGE_LIGHT} />
            </g>
            <rect
              x="29"
              y="53"
              width="42"
              height="31"
              rx="10"
              fill="none"
              stroke={LINE}
              strokeWidth="1.5"
            />
            <rect
              x="32.6"
              y="59.4"
              width="34.8"
              height="13.4"
              rx="3.6"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="0.8"
            />
            <path d={MARK} transform="translate(34.35 62.62) scale(0.31)" fill={ORANGE} />
            <g transform="translate(32.04 62.01) scale(0.363)" fill={INK}>
              {WORDMARK.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>

            {/* Neck. */}
            <rect x="44" y="48" width="12" height="7" rx="2" fill="#334155" />

            {/* Head: tilts at the neck; antenna, side modules, visor, LEDs. */}
            <g className="pv-elxbot__head">
              <g className="pv-elxbot__antenna">
                <rect x="46.5" y="11" width="7" height="4" rx="1.5" fill="#334155" />
                <path d="M50 11 V6.8" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
                <g className="pv-elxbot__radar">
                  <circle cx="50" cy="4.4" r="3" fill="none" stroke={ORANGE} strokeWidth="0.9" />
                  <circle cx="50" cy="4.4" r="3" fill="none" stroke={ORANGE} strokeWidth="0.9" />
                  <circle cx="50" cy="4.4" r="3" fill="none" stroke={ORANGE} strokeWidth="0.9" />
                </g>
                <circle
                  className="pv-elxbot__status-ring"
                  cx="50"
                  cy="4.4"
                  r="3"
                  fill="none"
                  stroke={GREEN}
                  strokeWidth="1"
                />
                <circle cx="50" cy="4.4" r="3" fill={GREEN} filter={glow} opacity="0.7" />
                <circle
                  className="pv-elxbot__status"
                  cx="50"
                  cy="4.4"
                  r="2.6"
                  fill={GREEN}
                  stroke={LINE}
                  strokeWidth="0.8"
                />
                <path
                  d="M48.9 4.5 L49.7 5.3 L51.2 3.6"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="0.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
              <rect
                x="23"
                y="14"
                width="54"
                height="36"
                rx="13"
                fill={shell}
                stroke={LINE}
                strokeWidth="1.5"
              />
              {/* A crisp bevel along the top edge. */}
              <path
                d="M31 17.6 H69"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              {[23, 77].map((x) => (
                <g key={x}>
                  <circle cx={x} cy="32" r="4.6" fill={ORANGE} stroke={LINE} strokeWidth="1.2" />
                  <circle cx={x} cy="32" r="1.9" fill="#F8FAFC" />
                </g>
              ))}
              <rect x="28" y="21" width="44" height="22" rx="9" fill={`url(#${uid}-visor)`} />
              <g clipPath={`url(#${uid}-visor-clip)`}>
                <path
                  d="M28 21 H52 L40 43 H28 Z"
                  fill="#FFFFFF"
                  opacity="0.06"
                />
                <rect
                  className="pv-elxbot__scan"
                  x="22"
                  y="19"
                  width="4"
                  height="26"
                  fill={ORANGE_TINT}
                  opacity="0.22"
                  transform="skewX(-18)"
                />
              </g>
              <g className="pv-elxbot__eyes">
                <g className="pv-elxbot__look">
                  <g className="pv-elxbot__leds">
                    <g filter={glow} opacity="0.95">
                      <rect className="pv-elxbot__led-l" x="36.6" y="27.2" width="6.8" height="9.6" rx="3.4" fill={ORANGE} />
                      <rect x="56.6" y="27.2" width="6.8" height="9.6" rx="3.4" fill={ORANGE} />
                    </g>
                    <rect className="pv-elxbot__led-l" x="37" y="27.6" width="6" height="8.8" rx="3" fill={ORANGE} />
                    <rect x="57" y="27.6" width="6" height="8.8" rx="3" fill={ORANGE} />
                    <rect className="pv-elxbot__led-l" x="38.4" y="29" width="1.8" height="3" rx="0.9" fill={ORANGE_TINT} />
                    <rect x="58.4" y="29" width="1.8" height="3" rx="0.9" fill={ORANGE_TINT} />
                  </g>
                  <g className="pv-elxbot__happy">
                    <g filter={glow}>
                      <path d="M36.4 34 Q40 27.6 43.6 34" fill="none" stroke={ORANGE} strokeWidth="2.6" strokeLinecap="round" />
                      <path d="M56.4 34 Q60 27.6 63.6 34" fill="none" stroke={ORANGE} strokeWidth="2.6" strokeLinecap="round" />
                    </g>
                    <path d="M36.4 34 Q40 27.6 43.6 34" fill="none" stroke={ORANGE} strokeWidth="2.4" strokeLinecap="round" />
                    <path d="M56.4 34 Q60 27.6 63.6 34" fill="none" stroke={ORANGE} strokeWidth="2.4" strokeLinecap="round" />
                  </g>
                  <g className="pv-elxbot__hearts">
                    <g filter={glow}>
                      <path d="M40 35.8 C34.6 32.0 36.8 27.0 40 30.2 C43.2 27.0 45.4 32.0 40 35.8 Z" fill="#FF6B8A" />
                      <path d="M60 35.8 C54.6 32.0 56.8 27.0 60 30.2 C63.2 27.0 65.4 32.0 60 35.8 Z" fill="#FF6B8A" />
                    </g>
                    <path d="M40 35.8 C34.6 32.0 36.8 27.0 40 30.2 C43.2 27.0 45.4 32.0 40 35.8 Z" fill="#FF4D73" />
                    <path d="M60 35.8 C54.6 32.0 56.8 27.0 60 30.2 C63.2 27.0 65.4 32.0 60 35.8 Z" fill="#FF4D73" />
                  </g>
                </g>
              </g>
              {/* A small voice line under the eyes. */}
              <rect
                className="pv-elxbot__voice"
                x="46"
                y="38.6"
                width="8"
                height="1.4"
                rx="0.7"
                fill={ORANGE}
                opacity="0.55"
              />
            </g>

            {/* Arms in front of the body. */}
            <g className="pv-elxbot__pose-arm pv-elxbot__pose-arm--l">
              <Arm side="l" shell={shell} />
            </g>
            <g className="pv-elxbot__pose-arm pv-elxbot__pose-arm--r">
              <Arm side="r" shell={shell} />
            </g>

            {/* think: a "processing" chip. */}
            <g className="pv-elxbot__thought">
              <circle cx="80.5" cy="15.5" r="1.1" fill={INK} />
              <circle cx="83.5" cy="12" r="1.5" fill={INK} />
              <rect x="82" y="1" width="18" height="9" rx="4.5" fill={INK} />
              <circle className="pv-elxbot__dot" cx="86.2" cy="5.5" r="1.25" fill={ORANGE} />
              <circle className="pv-elxbot__dot" cx="91" cy="5.5" r="1.25" fill={ORANGE} />
              <circle className="pv-elxbot__dot" cx="95.8" cy="5.5" r="1.25" fill={ORANGE} />
            </g>

            {/* celebrate: a trophy held high. */}
            <g className="pv-elxbot__trophy">
              <g transform="translate(86 46.5) scale(0.8) translate(-83 -44)">
                <path
                  d="M76.5 33 Q70 33 70.5 27 Q71 23.5 75.5 24.2 M89.5 33 Q96 33 95.5 27 Q95 23.5 90.5 24.2"
                  fill="none"
                  stroke={INK}
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
                <path
                  d="M75 21.5 H91 V27 Q91 36 83 36 Q75 36 75 27 Z"
                  fill={GOLD}
                  stroke={INK}
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M78 24.5 V28 Q78 31 80 32"
                  fill="none"
                  stroke="#fff"
                  strokeOpacity="0.8"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path d="M83 36 V40" stroke={INK} strokeWidth="2.4" />
                <rect
                  x="78"
                  y="40"
                  width="10"
                  height="4"
                  rx="1.4"
                  fill={GOLD}
                  stroke={INK}
                  strokeWidth="1.7"
                />
              </g>
            </g>
          </g>
          <g className="pv-elxbot__love">
            <path className="pv-elxbot__fly pv-elxbot__fly--a" d="M80 19.91 C73.79 15.54 76.32 9.79 80 13.47 C83.68 9.79 86.21 15.54 80 19.91 Z" fill="#FF4D73" />
            <path className="pv-elxbot__fly pv-elxbot__fly--b" d="M90 27.06 C85.14 23.64 87.12 19.14 90 22.02 C92.88 19.14 94.86 23.64 90 27.06 Z" fill="#FF8FA6" />
            <path className="pv-elxbot__fly pv-elxbot__fly--c" d="M16 21.4 C10.6 17.6 12.8 12.6 16 15.8 C19.2 12.6 21.4 17.6 16 21.4 Z" fill="#FF4D73" />
          </g>
          <g className="pv-elxbot__notes" fill={ORANGE}>
            <text className="pv-elxbot__fly pv-elxbot__fly--a" x="78" y="18" fontSize="14" fontWeight="700">♪</text>
            <text className="pv-elxbot__fly pv-elxbot__fly--b" x="88" y="28" fontSize="12" fontWeight="700" fill={INK}>♫</text>
            <text className="pv-elxbot__fly pv-elxbot__fly--c" x="12" y="20" fontSize="13" fontWeight="700">♪</text>
          </g>
          <g className="pv-elxbot__confetti">
            <rect className="pv-elxbot__bit pv-elxbot__bit--a" x="70" y="14" width="2.4" height="4.4" rx="0.8" fill={GREEN} />
            <rect className="pv-elxbot__bit pv-elxbot__bit--b" x="99" y="20" width="2.4" height="4.4" rx="0.8" fill={ORANGE} />
            <circle className="pv-elxbot__bit pv-elxbot__bit--c" cx="93" cy="12" r="1.5" fill={ORANGE_LIGHT} />
            <rect className="pv-elxbot__bit pv-elxbot__bit--d" x="80" y="10" width="2.4" height="4.4" rx="0.8" fill={GOLD} />
            <circle className="pv-elxbot__bit pv-elxbot__bit--e" cx="101" cy="34" r="1.4" fill={GREEN} />
            <circle className="pv-elxbot__bit pv-elxbot__bit--f" cx="16" cy="22" r="1.4" fill={ORANGE_TINT} />
          </g>
        </g>
      </svg>
    </span>
  );
}

/** Little four-point stars twinkling around ELX. */
function Sparkle({ className }: { className: string }) {
  return (
    <svg
      className={`pv-elxbot-stage__sparkle ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        d="M12 1.5c.6 4.9 2.7 7.1 7.5 7.6v.1c-4.8.5-6.9 2.7-7.5 7.6h-.1c-.5-4.9-2.7-7.1-7.5-7.6v-.1C9.3 8.6 11.4 6.4 12 1.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** One thing ELX says on the stage, and what it does meanwhile. */
export interface ElxBotLine {
  text: ReactNode;
  /** Its move while saying it (else the next one of a lively rotation). */
  pose?: ElxBotPose;
}

/** How long each line (or move) lasts. */
const STEP_MS = 5000;
const STILL_STEP_MS = 8000;

/**
 * Counts steps every `ms` while `running`; a pause restarts the wait.
 */
function useStepper(running: boolean, ms: number): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setStep((n) => n + 1), ms);
    return () => window.clearInterval(timer);
  }, [running, ms]);
  return step;
}

/** True while the element is on screen and the tab is visible. */
function useOnScreen(target: { current: Element | null }): boolean {
  const [inView, setInView] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  useEffect(() => {
    const update = () => setTabShown(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    const element = target.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return inView && tabShown;
}

/**
 * ELX on its glowing stage (home hero), with its speech bubble.
 * - `lines`: it says them in turn (about every 5 s, looping), doing each
 *   line's move; "Hi, I'm ELX!" leads the first one. The bubble keeps the
 *   height of the longest line, so the page never jumps.
 * - else `children`: one line, while it cycles through its moves.
 * - `pose`: holds that one move instead of cycling.
 * It pauses while hovered or focused, off screen or in a hidden tab. Under
 * its feet, on hover: stop / start dancing (then calm poses only).
 */
export function ElxBotStage({
  children,
  pose,
  lines,
}: {
  children?: ReactNode;
  pose?: ElxBotPose;
  lines?: ElxBotLine[];
}) {
  const { dancing } = useElxBotPrefs();
  const still = useStill();
  const stage = useRef<HTMLDivElement | null>(null);
  const onScreen = useOnScreen(stage);
  const [held, setHeld] = useState(false);
  const [focused, setFocused] = useState(false);
  const hasLines = !!lines && lines.length > 0;
  // Still: lines keep turning (slowly); the moves stay put.
  const cycles = hasLines ? lines.length > 1 : !pose && !still;
  const step = useStepper(
    cycles && onScreen && !held && !focused,
    still ? STILL_STEP_MS : STEP_MS,
  );

  const lineIndex = hasLines ? step % lines.length : 0;
  let current: ElxBotPose =
    pose ??
    (hasLines ? lines[lineIndex].pose : undefined) ??
    LIVELY[step % LIVELY.length];
  if (!dancing && !CALM.includes(current))
    current = CALM[step % CALM.length];

  const shown: { text: ReactNode }[] = hasLines ? lines : [{ text: children }];

  return (
    <div
      ref={stage}
      className="pv-elxbot-stage"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <p className="pv-elxbot-stage__say">
        {shown.map((line, index) => (
          <span
            key={index}
            className={`pv-elxbot-stage__line${index === lineIndex ? " is-active" : ""}`}
            aria-hidden={index === lineIndex ? undefined : true}
          >
            {index === 0 && <strong>Hi, I&apos;m ELX!</strong>}
            {index === 0 && " "}
            {line.text}
          </span>
        ))}
      </p>
      <div className="pv-elxbot-stage__spot">
        <Sparkle className="pv-elxbot-stage__sparkle--a" />
        <Sparkle className="pv-elxbot-stage__sparkle--b" />
        <Sparkle className="pv-elxbot-stage__sparkle--c" />
        <div className="pv-elxbot-stage__bot">
          <ElxBot pose={current} size={128} className="pv-elxbot--hero" />
          <span className="pv-elxbot-stage__tools">
            <button
              type="button"
              className="pv-elxbot-stage__tool"
              data-tip={dancing ? "Stop dancing" : "Dance"}
              aria-label={dancing ? "Stop ELX dancing" : "Let ELX dance"}
              aria-pressed={!dancing}
              data-repress
              onClick={() => setElxBotPref("dancing", !dancing)}
            >
              {dancing ? (
                <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
                  <rect x="3.5" y="3" width="3" height="10" rx="1" fill="currentColor" />
                  <rect x="9.5" y="3" width="3" height="10" rx="1" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
                  <path
                    d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.4-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z"
                    fill="currentColor"
                  />
                </svg>
              )}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
