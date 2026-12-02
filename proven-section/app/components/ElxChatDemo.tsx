import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * The ELX Chatbot demo on the home page: a conversation that plays itself.
 * Questions are typed into the input and sent; ELX shows "typing…" before
 * each answer; then it starts over. The card keeps the full conversation's
 * height, so nothing on the page moves. Reduced motion (or no JS): the whole
 * conversation, still.
 */
type Line =
  | { from: "bot"; text: React.ReactNode; think: number }
  | { from: "me"; text: string }
  | { from: "recs" }
  | { from: "status" };

const SCRIPT: Line[] = [
  { from: "bot", text: "Hello, I'm ELX, how may I help you today?", think: 900 },
  { from: "me", text: "Is the merino hoodie warm enough for winter hikes?" },
  { from: "bot", text: "Yes! Merino keeps you warm even when it's damp. Most customers pair it with these:", think: 1400 },
  { from: "recs" },
  { from: "me", text: "And when would it arrive?" },
  { from: "status" },
];

const TYPE_MS = 38;
const PAUSE_END_MS = 4500;

export function ElxChatDemo() {
  /** How many lines are shown; -1 renders everything (server, reduced motion). */
  const [shown, setShown] = useState(-1);
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState("");
  const [minHeight, setMinHeight] = useState<number>();
  const msgs = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  // Keep the full conversation's height before the replay starts.
  useEffect(() => {
    if (msgs.current) setMinHeight(msgs.current.offsetHeight);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timers: number[] = [];
    let running = false;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timers.push(window.setTimeout(resolve, ms));
      });

    async function play() {
      running = true;
      while (running) {
        setShown(0);
        setDraft("");
        for (let index = 0; index < SCRIPT.length && running; index++) {
          const line = SCRIPT[index];
          if (line.from === "me") {
            await wait(600);
            for (let i = 1; i <= line.text.length && running; i++) {
              setDraft(line.text.slice(0, i));
              await wait(TYPE_MS);
            }
            await wait(350);
            setDraft("");
          } else if (line.from === "bot" || line.from === "status") {
            await wait(300);
            setThinking(true);
            await wait(line.from === "bot" ? line.think : 1100);
            setThinking(false);
          } else {
            await wait(450);
          }
          if (running) setShown(index + 1);
        }
        await wait(PAUSE_END_MS);
      }
    }
    function stop() {
      running = false;
      timers.forEach(window.clearTimeout);
      timers = [];
      setThinking(false);
      setDraft("");
      setShown(-1);
    }

    // Only plays while the card is on screen.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) play();
      else if (!entry.isIntersecting && running) stop();
    });
    if (card.current) observer.observe(card.current);
    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  const visible = (index: number) => shown === -1 || index < shown;

  return (
    <div className="pv-bot__chat" aria-hidden="true" ref={card}>
      <div className="pv-bot__head">
        <img src="/brand/elx-chatbot-mark.svg" alt="" width={27} height={24} />
        <span>
          <strong>ELX</strong>
          <small>
            <i /> {thinking ? "Typing…" : "Online now"}
          </small>
        </span>
      </div>
      <div className="pv-bot__msgs" ref={msgs} style={minHeight ? { minHeight } : undefined}>
        {SCRIPT.map((line, index) =>
          !visible(index) ? null : line.from === "recs" ? (
            <div key={index} className="pv-bot__recs">
              <span>
                <b>Merino Beanie</b>
                <em>€29</em>
              </span>
              <span>
                <b>Wool Socks 3-pack</b>
                <em>€19</em>
              </span>
            </div>
          ) : line.from === "status" ? (
            <p key={index} className="pv-bot__msg pv-bot__status">
              <Icon name="truck" size={14} /> Ships today · arrives <b>Thursday</b>
            </p>
          ) : (
            <p key={index} className={`pv-bot__msg${line.from === "me" ? " pv-bot__msg--me" : ""}`}>
              {line.text}
            </p>
          ),
        )}
        {thinking && (
          <p className="pv-bot__msg pv-bot__typing">
            <i />
            <i />
            <i />
          </p>
        )}
      </div>
      <div className={`pv-bot__input${draft ? " is-typing" : ""}`}>
        <span>
          {draft || "Ask anything…"}
          {draft && <b className="pv-bot__caret" />}
        </span>
        <i>
          <Icon name="arrow" size={14} />
        </i>
      </div>
    </div>
  );
}
